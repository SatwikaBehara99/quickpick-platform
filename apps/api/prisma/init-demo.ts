import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { assertNoSecretCliArgs } from './bootstrap-admin.lib';
import {
  initProductionDemoData,
  validateCredentialsOutPath,
} from './init-demo.lib';

function parseArgs(argv: string[]): {
  dryRun: boolean;
  credentialsOut: string | null;
} {
  let dryRun = false;
  let credentialsOut: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg === '--credentials-out') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('--credentials-out requires a file path ending in .local.json.');
      }
      credentialsOut = next;
      i += 1;
      continue;
    }
    if (arg.startsWith('--credentials-out=')) {
      credentialsOut = arg.slice('--credentials-out='.length);
      continue;
    }
    throw new Error(
      `Unsupported argument "${arg}". Supported flags: --dry-run, --credentials-out <path>.`,
    );
  }

  return { dryRun, credentialsOut };
}

async function main() {
  const argv = process.argv.slice(2);
  assertNoSecretCliArgs(argv);

  if (!(process.env.DATABASE_URL ?? '').trim()) {
    throw new Error('DATABASE_URL environment variable must be set before running prisma:init-demo.');
  }

  const { dryRun, credentialsOut } = parseArgs(argv);
  const repoRoot = path.resolve(__dirname, '../../..');
  const validatedCredsPath = credentialsOut
    ? validateCredentialsOutPath(credentialsOut, repoRoot)
    : null;

  const prisma = new PrismaClient();
  try {
    const report = await initProductionDemoData(prisma, { dryRun });

    let credentialsSavedTo: string | null = null;
    if (!dryRun && validatedCredsPath && report.createdCredentials.length > 0) {
      fs.writeFileSync(
        validatedCredsPath,
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            note: 'Generated production demo credentials (local gitignored file). Store securely and delete after saving.',
            accounts: report.createdCredentials,
          },
          null,
          2,
        ),
        { encoding: 'utf8', mode: 0o600 },
      );
      credentialsSavedTo = path.relative(repoRoot, validatedCredsPath) || validatedCredsPath;
    }

    // Never log passwords, password hashes, or database connection strings
    console.log(
      JSON.stringify(
        {
          status: dryRun ? 'dry-run' : 'completed',
          cities: report.cities,
          customers: report.customers,
          merchants: report.merchants,
          shops: report.shops,
          products: report.products,
          warnings: report.warnings,
          ...(credentialsSavedTo ? { credentialsSavedTo } : {}),
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'Production demo initialization failed.';
  console.error(`Demo initialization error: ${message}`);
  process.exit(1);
});
