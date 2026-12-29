import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import { assertNoSecretCliArgs } from './bootstrap-admin.lib';
import { initSandboxDemoData } from './sandbox-demo';

async function readHiddenPrompt(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      'Provide sandbox passwords via interactive TTY, SANDBOX_PASSWORD_FILE, or SANDBOX_CUSTOMER_PASSWORD / SANDBOX_MERCHANT_PASSWORD environment variables.',
    );
  }
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    let password = '';

    stdout.write(question);
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.setRawMode?.(false);
      stdin.pause();
      stdin.removeListener('data', onData);
    };

    const onData = (char: string) => {
      if (char === '\r' || char === '\n' || char === '\u0004') {
        cleanup();
        stdout.write('\n');
        resolve(password.trim());
        return;
      }
      if (char === '\u0003') {
        cleanup();
        stdout.write('\n');
        reject(new Error('Sandbox initialization cancelled by user.'));
        return;
      }
      if (char === '\u007f' || char === '\b') {
        if (password.length > 0) password = password.slice(0, -1);
        return;
      }
      password += char;
    };

    stdin.on('data', onData);
  });
}

async function resolvePasswords(): Promise<{
  customerPassword: string;
  merchantPassword: string;
}> {
  const pwFile = (process.env.SANDBOX_PASSWORD_FILE ?? '').trim();
  if (pwFile) {
    const raw = JSON.parse(fs.readFileSync(pwFile, 'utf8')) as {
      customerPassword?: string;
      merchantPassword?: string;
    };
    return {
      customerPassword: raw.customerPassword ?? '',
      merchantPassword: raw.merchantPassword ?? '',
    };
  }

  const envCustomer = process.env.SANDBOX_CUSTOMER_PASSWORD;
  const envMerchant = process.env.SANDBOX_MERCHANT_PASSWORD;
  if (envCustomer && envMerchant) {
    delete process.env.SANDBOX_CUSTOMER_PASSWORD;
    delete process.env.SANDBOX_MERCHANT_PASSWORD;
    return { customerPassword: envCustomer, merchantPassword: envMerchant };
  }

  const customerPassword = await readHiddenPrompt('Sandbox Customer Password: ');
  const merchantPassword = await readHiddenPrompt('Sandbox Merchant Password: ');
  return { customerPassword, merchantPassword };
}

async function main() {
  const argv = process.argv.slice(2);
  assertNoSecretCliArgs(argv);

  if (!(process.env.DATABASE_URL ?? '').trim()) {
    throw new Error('DATABASE_URL must be configured before running prisma:init-sandbox.');
  }

  const dryRun = argv.includes('--dry-run');
  const { customerPassword, merchantPassword } = await resolvePasswords();

  const prisma = new PrismaClient();
  try {
    const report = await initSandboxDemoData(prisma, {
      customerPassword,
      merchantPassword,
      dryRun,
    });
    // Never log passwords, hashes, or DB connection strings
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : 'Sandbox initialization failed.';
  console.error(`Sandbox init error: ${msg}`);
  process.exit(1);
});
