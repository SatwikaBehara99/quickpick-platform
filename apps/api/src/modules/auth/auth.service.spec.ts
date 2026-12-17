import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@quickpick/shared-types';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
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
});
