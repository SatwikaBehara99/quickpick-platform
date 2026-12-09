import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthResponse, UserRole, UserSummary } from '@quickpick/shared-types';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../database/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async registerCustomer(dto: RegisterDto): Promise<AuthResponse> {
    return this.registerWithRole(dto, UserRole.CUSTOMER);
  }

  async registerMerchant(dto: RegisterDto): Promise<AuthResponse> {
    return this.registerWithRole(dto, UserRole.MERCHANT);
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

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        email,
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
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (!existing) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      existing.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password.');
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
    fullName: string;
    role: string;
    isActive?: boolean;
    createdAt: Date;
  }): UserSummary {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as UserRole,
      isActive: user.isActive ?? true,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
