import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@quickpick/shared-types';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const otpTxMock = {
    otpVerification: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const mockPrisma = {
    $transaction: jest.fn(async (cb: (tx: typeof otpTxMock) => unknown) => cb(otpTxMock)),
    city: { findUnique: jest.fn() },
    shop: { findFirst: jest.fn() },
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    otpVerification: {
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const mockJwtService = {
    signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
  } as unknown as JwtService;

  let authService: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    authService = new AuthService(mockPrisma as never, mockJwtService);
  });

  it('registers a customer with hashed password and returns JWT', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'user-1',
      email: data.email,
      fullName: data.fullName,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: new Date('2026-12-08T10:00:00Z'),
    }));

    const result = await authService.registerCustomer({
      email: 'NewUser@Example.com',
      password: 'Password123',
      fullName: 'New User',
    });

    expect(result.accessToken).toBe('signed-jwt-token');
    expect(result.user.email).toBe('newuser@example.com');
    expect(result.user.role).toBe(UserRole.CUSTOMER);
    const savedHash = mockPrisma.user.create.mock.calls[0][0].data.passwordHash;
    expect(savedHash).not.toBe('Password123');
    expect(await bcrypt.compare('Password123', savedHash)).toBe(true);
  });

  it('throws ConflictException when registering an existing email', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing-1' });

    await expect(
      authService.registerMerchant({
        email: 'dup@example.com',
        phone: '+919848012345',
        password: 'Password123',
        fullName: 'Dup Merchant',
        shopName: 'Dup Store',
        shopCategory: 'Grocery',
        shopAddress: '12 Main Road, Vizianagaram',
        cityId: 'vizianagaram',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws UnauthorizedException when login password does not match', async () => {
    const hash = await bcrypt.hash('CorrectPass', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'User',
      passwordHash: hash,
      role: UserRole.CUSTOMER,
      createdAt: new Date(),
    });

    await expect(
      authService.login({ email: 'user@example.com', password: 'WrongPass' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('revokes prior unconsumed OTPs in transaction and enforces atomic single-use OTP consumption', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cust-1',
      email: 'cust@quickpick.local',
      phone: '+919876543210',
      fullName: 'Aarav',
      role: UserRole.CUSTOMER,
      isActive: true,
      createdAt: new Date(),
    });
    otpTxMock.otpVerification.updateMany.mockResolvedValue({ count: 1 });
    otpTxMock.otpVerification.create.mockResolvedValue({ id: 'otp-2' });

    const reqRes = await authService.requestCustomerOtp({
      identifier: '+919876543210',
    });
    expect(reqRes.demoOtp).toMatch(/^\d{6}$/);
    expect(otpTxMock.otpVerification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ identifier: '+919876543210', consumedAt: null }),
      }),
    );

    const bcryptHash = await bcrypt.hash(reqRes.demoOtp as string, 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-2',
      identifier: '+919876543210',
      codeHash: bcryptHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    // Simulate concurrent request already consuming the OTP
    mockPrisma.otpVerification.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      authService.verifyCustomerOtp({
        identifier: '+919876543210',
        otp: reqRes.demoOtp as string,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('prevents duplicate shop registration in the same city', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.city.findUnique.mockResolvedValue({
      id: 'vizianagaram',
      name: 'Vizianagaram',
      latitude: 18.1,
      longitude: 83.39,
      neighborhoods: ['Clock Tower'],
    });
    mockPrisma.shop.findFirst.mockResolvedValue({ id: 'existing-shop-1' });

    await expect(
      authService.registerMerchant({
        email: 'newowner@example.com',
        phone: '+919848099999',
        password: 'Password123',
        fullName: 'New Merchant',
        shopName: 'Balaji Kirana',
        shopCategory: 'Grocery',
        shopAddress: '10 MG Road, Vizianagaram',
        cityId: 'vizianagaram',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
