import { UserRole } from '@quickpick/shared-types';
import * as bcrypt from 'bcryptjs';

const DISALLOWED_PASSWORDS = new Set([
  'quickpick@2026',
  'password',
  'password123',
  'admin123',
  'admin@123',
  'changeme',
  '123456789012',
]);

export interface BootstrapAdminInput {
  email: string;
  fullName: string;
  password: string;
}

export interface BootstrapAdminPrismaLike {
  user: {
    findUnique(args: {
      where: { email: string };
      select?: { id?: boolean; email?: boolean; role?: boolean };
    }): Promise<{ id: string; email?: string; role?: string } | null>;
    create(args: {
      data: {
        email: string;
        fullName: string;
        passwordHash: string;
        role: 'ADMIN';
        isActive: boolean;
      };
      select?: {
        id?: boolean;
        email?: boolean;
        fullName?: boolean;
        role?: boolean;
        createdAt?: boolean;
      };
    }): Promise<{
      id: string;
      email: string;
      fullName: string;
      role: string;
      createdAt?: Date;
    }>;
  };
}

/** Rejects CLI password flags so secrets never appear in OS process arguments (`ps` / logs). */
export function assertNoSecretCliArgs(argv: string[]): void {
  const suspicious = argv.find((arg) =>
    /^--(password|pass|secret|token)(=|$)|^-p$/i.test(arg.trim()),
  );
  if (suspicious) {
    throw new Error(
      'Passing secrets or passwords as CLI arguments is forbidden. Use interactive prompt, --password-stdin, or BOOTSTRAP_ADMIN_PASSWORD_FILE.',
    );
  }
}

/** Blocks development seed.ts unless NODE_ENV is explicitly "development" or "test". */
export function assertSeedAllowed(nodeEnv?: string | null): void {
  const normalized = (nodeEnv ?? '').trim().toLowerCase();
  if (normalized !== 'development' && normalized !== 'test') {
    throw new Error(
      `Refusing to run development seed.ts unless NODE_ENV is explicitly "development" or "test" (received "${normalized || 'unset'}"). Use prisma:bootstrap-admin instead.`,
    );
  }
}

/** Validates admin bootstrap inputs and rejects weak, dev-demo, or blank credentials. */
export function validateAdminBootstrapInput(input: BootstrapAdminInput): {
  email: string;
  fullName: string;
  password: string;
} {
  const email = (input.email ?? '').trim().toLowerCase();
  const fullName = (input.fullName ?? '').trim();
  const password = input.password ?? '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid administrator email address is required.');
  }
  if (email.endsWith('@quickpick.local')) {
    throw new Error('Production admin accounts cannot use @quickpick.local demo emails.');
  }
  if (fullName.length < 2 || fullName.length > 80) {
    throw new Error('Administrator fullName must be between 2 and 80 characters.');
  }
  if (password.length < 12) {
    throw new Error('Administrator password must be at least 12 characters long.');
  }
  if (DISALLOWED_PASSWORDS.has(password.trim().toLowerCase())) {
    throw new Error('Refusing insecure or development-seed administrator password.');
  }
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
  if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
    throw new Error(
      'Administrator password must include uppercase, lowercase, numeric, and special characters.',
    );
  }

  return { email, fullName, password };
}

/**
 * Safely creates a single production ADMIN user using bcrypt hashing without printing secrets.
 * Aborts if an account with the email already exists.
 */
export async function bootstrapAdminUser(
  prisma: BootstrapAdminPrismaLike,
  input: BootstrapAdminInput,
): Promise<{ id: string; email: string; fullName: string; role: string }> {
  const validated = validateAdminBootstrapInput(input);

  const existing = await prisma.user.findUnique({
    where: { email: validated.email },
    select: { id: true, email: true, role: true },
  });

  if (existing) {
    throw new Error(
      `An account already exists for ${validated.email}. Refusing to overwrite or create a duplicate admin.`,
    );
  }

  const passwordHash = await bcrypt.hash(validated.password, 12);

  const created = await prisma.user.create({
    data: {
      email: validated.email,
      fullName: validated.fullName,
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
    },
  });

  return created;
}
