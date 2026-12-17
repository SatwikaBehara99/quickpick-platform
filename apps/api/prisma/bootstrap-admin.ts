import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as readline from 'readline';
import {
  assertNoSecretCliArgs,
  bootstrapAdminUser,
} from './bootstrap-admin.lib';

async function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function readPasswordFromStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      const firstLine = data.split(/\r?\n/)[0] ?? '';
      resolve(firstLine);
    });
    process.stdin.on('error', reject);
  });
}

async function promptHiddenPassword(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      'Provide password via interactive TTY, --password-stdin, or BOOTSTRAP_ADMIN_PASSWORD_FILE.',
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
        resolve(password);
        return;
      }
      if (char === '\u0003') {
        cleanup();
        stdout.write('\n');
        reject(new Error('Admin bootstrap cancelled by user.'));
        return;
      }
      if (char === '\u007f' || char === '\b') {
        if (password.length > 0) {
          password = password.slice(0, -1);
        }
        return;
      }
      password += char;
    };

    stdin.on('data', onData);
  });
}

async function resolveAdminPassword(): Promise<string> {
  if (process.argv.includes('--password-stdin')) {
    return readPasswordFromStdin();
  }

  const secretFile = (process.env.BOOTSTRAP_ADMIN_PASSWORD_FILE || '').trim();
  if (secretFile) {
    return fs.readFileSync(secretFile, 'utf8').replace(/\r?\n$/, '');
  }

  const envPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (envPassword) {
    delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    return envPassword;
  }

  return promptHiddenPassword('Admin Password (hidden): ');
}

async function main() {
  assertNoSecretCliArgs(process.argv.slice(2));

  const email =
    process.env.BOOTSTRAP_ADMIN_EMAIL ||
    (process.stdin.isTTY ? await promptLine('Admin Email: ') : '');
  const fullName =
    process.env.BOOTSTRAP_ADMIN_NAME ||
    (process.stdin.isTTY ? await promptLine('Admin Full Name: ') : '');
  const password = await resolveAdminPassword();

  const prisma = new PrismaClient();
  try {
    const admin = await bootstrapAdminUser(prisma, {
      email,
      fullName,
      password,
    });
    // Never log passwords, hashes, or connection strings
    console.log(
      JSON.stringify({
        status: 'created',
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
      }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Admin bootstrap failed.';
  console.error(`Admin bootstrap error: ${message}`);
  process.exit(1);
});
