import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  AuthResponse,
  RequestOtpResponse,
  ShopStatus,
  UserRole,
  UserSummary,
} from '@quickpick/shared-types';
import {
  classifyLoginIdentifier,
  normalizePhoneNumber,
} from '@quickpick/validation';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'crypto';
import { isSandboxAccountEmail } from '../../config/demo-sandbox.config';
import { isDevOrTestEnv } from '../../config/security.config';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LoginDto } from './dto/login.dto';
import { RequestOtpDto, VerifyOtpDto } from './dto/otp.dto';
import {
  RegisterDto,
  RegisterMerchantDto,
  UpdateProfileDto,
} from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly configService?: ConfigService,
  ) { }

  async registerCustomer(dto: RegisterDto): Promise<AuthResponse> {
    return this.registerWithRole(dto, UserRole.CUSTOMER);
  }

  async registerMerchant(dto: RegisterMerchantDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const normalizedPhone = normalizePhoneNumber(dto.phone);
    if (!normalizedPhone) {
      throw new BadRequestException(
        'Enter a valid 10-digit Indian mobile number or E.164 phone number.',
      );
    }
    const existingPhone = await this.prisma.user.findUnique({
      where: { phone: normalizedPhone },
    });
    if (existingPhone) {
      throw new ConflictException(
        'An account with this phone number already exists.',
      );
    }

    const city = await this.prisma.city.findUnique({
      where: { id: dto.cityId.trim() },
    });
    if (!city) {
      throw new BadRequestException('Selected city does not exist.');
    }

    const trimmedShopName = dto.shopName.trim();
    const existingShop = await this.prisma.shop.findFirst({
      where: {
        cityId: city.id,
        name: { equals: trimmedShopName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existingShop) {
      throw new ConflictException(
        `A shop named "${trimmedShopName}" is already registered in ${city.name}.`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone: normalizedPhone,
          fullName: dto.fullName.trim(),
          passwordHash,
          role: UserRole.MERCHANT,
        },
      });
      await tx.shop.create({
        data: {
          ownerId: user.id,
          cityId: city.id,
          name: trimmedShopName,
          neighborhood:
            dto.neighborhood?.trim() || city.neighborhoods[0] || city.name,
          category: dto.shopCategory.trim(),
          tagline: `${dto.shopCategory.trim()} in ${city.name}`,
          address: dto.shopAddress.trim(),
          latitude: city.latitude,
          longitude: city.longitude,
          status: ShopStatus.PENDING_APPROVAL,
          isOpen: false,
        },
      });
      return user;
    });

    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { id: true },
    });
    for (const admin of admins) {
      await this.notifications?.createNotification({
        userId: admin.id,
        type: 'NEW_MERCHANT_PENDING',
        title: `New Shop Pending Approval: ${dto.shopName.trim()}`,
        message: `${dto.fullName.trim()} submitted "${dto.shopName.trim()}" (${city.name}) for review.`,
      });
    }
    await this.notifications?.recordActivity({
      actorId: createdUser.id,
      actorEmail: createdUser.email,
      actorRole: UserRole.MERCHANT,
      action: 'MERCHANT_REGISTERED',
      targetType: 'USER',
      targetId: createdUser.id,
      summary: `Merchant registered shop "${dto.shopName.trim()}" (${city.name}, pending approval)`,
    });

    const user = this.toUserSummary(createdUser);
    const accessToken = await this.signToken(user);
    return { accessToken, user };
  }

  private async registerWithRole(
    dto: RegisterDto,
    role: UserRole.CUSTOMER | UserRole.MERCHANT,
  ): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    let normalizedPhone: string | null = null;
    if (dto.phone && dto.phone.trim().length > 0) {
      normalizedPhone = normalizePhoneNumber(dto.phone);
      if (!normalizedPhone) {
        throw new BadRequestException(
          'Enter a valid 10-digit Indian mobile number or E.164 phone number.',
        );
      }
      const existingPhone = await this.prisma.user.findUnique({
        where: { phone: normalizedPhone },
      });
      if (existingPhone) {
        throw new ConflictException(
          'An account with this phone number already exists.',
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        email,
        phone: normalizedPhone,
        fullName: dto.fullName.trim(),
        passwordHash,
        role,
      },
    });

    const user = this.toUserSummary(created);
    const accessToken = await this.signToken(user);
    return { accessToken, user };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const rawIdentifier = (dto.identifier || dto.email || '').trim();
    if (!rawIdentifier) {
      throw new BadRequestException('Email or phone number is required.');
    }

    const classified = classifyLoginIdentifier(rawIdentifier);
    if (!classified) {
      throw new BadRequestException(
        'Enter a valid email address or mobile phone number.',
      );
    }

    const existing =
      classified.channel === 'EMAIL'
        ? await this.prisma.user.findUnique({
          where: { email: classified.normalized },
        })
        : await this.prisma.user.findUnique({
          where: { phone: classified.normalized },
        });

    if (!existing) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      existing.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials.');
    }
    if (existing.isActive === false) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact a Quick Pick administrator.',
      );
    }

    const user = this.toUserSummary(existing);
    const accessToken = await this.signToken(user);
    return { accessToken, user };
  }

  /**
   * Requests a customer-only OTP.
   * In local development/test mode returns a visible demoOtp without external SMS/email costs.
   * In production, refuses to expose any OTP code cleanly until a delivery provider is wired.
   */
  async requestCustomerOtp(dto: RequestOtpDto): Promise<RequestOtpResponse> {
    if (!isDevOrTestEnv(process.env.NODE_ENV)) {
      throw new ServiceUnavailableException(
        'SMS/Email OTP delivery is not configured in production. Please sign in with email and password.',
      );
    }

    const classified = classifyLoginIdentifier(dto.identifier);
    if (!classified) {
      throw new BadRequestException(
        'Enter a valid email address or 10-digit mobile number.',
      );
    }

    const existing =
      classified.channel === 'EMAIL'
        ? await this.prisma.user.findUnique({
          where: { email: classified.normalized },
        })
        : await this.prisma.user.findUnique({
          where: { phone: classified.normalized },
        });

    if (existing && existing.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException(
        'Demo OTP login is reserved for customer accounts. Merchants and Admins must sign in with password.',
      );
    }
    if (existing && existing.isActive === false) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact a Quick Pick administrator.',
      );
    }

    const otpCode = String(randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(otpCode, 10);
    const expiresInSeconds = 600;
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.otpVerification.updateMany({
        where: {
          identifier: classified.normalized,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      await tx.otpVerification.create({
        data: {
          identifier: classified.normalized,
          channel: classified.channel,
          codeHash,
          fullName: dto.fullName?.trim() || null,
          expiresAt,
        },
      });
    });

    return {
      message: `DEMO OTP generated locally for ${classified.channel.toLowerCase()} login (no SMS/email sent).`,
      identifier: classified.normalized,
      channel: classified.channel,
      mode: 'DEMO_LOCAL',
      expiresInSeconds,
      demoOtp: otpCode,
    };
  }

  /** Verifies a 6-digit Demo OTP and signs in (or provisions) a CUSTOMER account safely. */
  async verifyCustomerOtp(dto: VerifyOtpDto): Promise<AuthResponse> {
    if (!isDevOrTestEnv(process.env.NODE_ENV)) {
      throw new ServiceUnavailableException(
        'SMS/Email OTP delivery is not configured in production.',
      );
    }

    const classified = classifyLoginIdentifier(dto.identifier);
    if (!classified) {
      throw new BadRequestException(
        'Enter a valid email address or 10-digit mobile number.',
      );
    }

    const otpRecord = await this.prisma.otpVerification.findFirst({
      where: {
        identifier: classified.normalized,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new UnauthorizedException(
        'No active OTP request found. Please request a fresh OTP.',
      );
    }
    if (otpRecord.expiresAt < new Date()) {
      throw new UnauthorizedException(
        'This OTP has expired. Please request a new OTP.',
      );
    }
    if (otpRecord.attempts >= 5) {
      throw new UnauthorizedException(
        'Too many invalid OTP attempts. Please request a new OTP.',
      );
    }

    const matches = await bcrypt.compare(dto.otp.trim(), otpRecord.codeHash);
    if (!matches) {
      await this.prisma.otpVerification.updateMany({
        where: {
          id: otpRecord.id,
          consumedAt: null,
          attempts: { lt: 5 },
        },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid 6-digit OTP code.');
    }

    const claimed = await this.prisma.otpVerification.updateMany({
      where: {
        id: otpRecord.id,
        consumedAt: null,
        attempts: { lt: 5 },
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new UnauthorizedException(
        'This OTP has already been used or expired. Please request a fresh OTP.',
      );
    }

    let customer =
      classified.channel === 'EMAIL'
        ? await this.prisma.user.findUnique({
          where: { email: classified.normalized },
        })
        : await this.prisma.user.findUnique({
          where: { phone: classified.normalized },
        });

    if (customer && customer.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException(
        'OTP login cannot elevate or access non-customer accounts.',
      );
    }
    if (customer && customer.isActive === false) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact a Quick Pick administrator.',
      );
    }

    if (!customer) {
      const displayName =
        dto.fullName?.trim() ||
        otpRecord.fullName?.trim() ||
        (classified.channel === 'PHONE'
          ? `Customer ${classified.normalized.slice(-4)}`
          : classified.normalized.split('@')[0]);
      const fallbackPasswordHash = await bcrypt.hash(
        randomBytes(24).toString('hex'),
        10,
      );
      const safeEmail =
        classified.channel === 'EMAIL'
          ? classified.normalized
          : `phone_${classified.normalized.replace(/[^\d]/g, '')}@otp.quickpick.local`;

      customer = await this.prisma.user.create({
        data: {
          email: safeEmail,
          phone: classified.channel === 'PHONE' ? classified.normalized : null,
          fullName: displayName,
          passwordHash: fallbackPasswordHash,
          role: UserRole.CUSTOMER,
        },
      });
    }

    const user = this.toUserSummary(customer);
    const accessToken = await this.signToken(user);
    return { accessToken, user };
  }

  async getMe(userId: string): Promise<UserSummary> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    if (user.isActive === false) {
      throw new ForbiddenException('Your account has been suspended.');
    }
    return this.toUserSummary(user);
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<UserSummary> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }
    if (existing.isActive === false) {
      throw new ForbiddenException('Your account has been suspended.');
    }
    if (isSandboxAccountEmail(existing.email, this.configService)) {
      throw new ForbiddenException(
        'Profile edits are locked on shared public sandbox accounts.',
      );
    }

    const updateData: {
      fullName?: string;
      phone?: string | null;
      addressLine?: string | null;
      city?: string | null;
      state?: string | null;
      pincode?: string | null;
      profileNote?: string | null;
    } = {};
    if (dto.fullName !== undefined) {
      const cleanName = dto.fullName.trim();
      if (cleanName.length < 2) {
        throw new BadRequestException('Full name must be at least 2 characters.');
      }
      updateData.fullName = cleanName;
    }

    if (dto.phone !== undefined) {
      const trimmedPhone = dto.phone.trim();
      if (!trimmedPhone) {
        updateData.phone = null;
      } else {
        const normalizedPhone = normalizePhoneNumber(trimmedPhone);
        if (!normalizedPhone) {
          throw new BadRequestException(
            'Enter a valid 10-digit Indian mobile number or E.164 phone number.',
          );
        }
        const conflict = await this.prisma.user.findUnique({
          where: { phone: normalizedPhone },
        });
        if (conflict && conflict.id !== userId) {
          throw new ConflictException(
            'This phone number is already linked to another Quick Pick account.',
          );
        }
        updateData.phone = normalizedPhone;
      }
    }

    if (dto.addressLine !== undefined) {
      updateData.addressLine = dto.addressLine.trim() || null;
    }
    if (dto.city !== undefined) {
      updateData.city = dto.city.trim() || null;
    }
    if (dto.state !== undefined) {
      updateData.state = dto.state.trim() || null;
    }
    if (dto.pincode !== undefined) {
      const trimmedPin = dto.pincode.trim();
      if (trimmedPin && !/^\d{6}$/.test(trimmedPin)) {
        throw new BadRequestException('Pincode must be a valid 6-digit number.');
      }
      updateData.pincode = trimmedPin || null;
    }
    if (dto.profileNote !== undefined) {
      updateData.profileNote = dto.profileNote.trim() || null;
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
    });
    return this.toUserSummary(updated);
  }

  private async signToken(user: UserSummary): Promise<string> {
    return this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }

  private toUserSummary(user: {
    id: string;
    email: string;
    phone?: string | null;
    fullName: string;
    addressLine?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    profileNote?: string | null;
    role: string;
    isActive?: boolean;
    createdAt: Date;
  }): UserSummary {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone ?? null,
      fullName: user.fullName,
      addressLine: user.addressLine ?? null,
      city: user.city ?? null,
      state: user.state ?? null,
      pincode: user.pincode ?? null,
      profileNote: user.profileNote ?? null,
      role: user.role as UserRole,
      isActive: user.isActive ?? true,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
