import { spawn } from 'child_process';
import path from 'path';

const DEFAULT_PORTS = {
  customer: '3000',
  merchant: '3001',
  admin: '3002',
};

const ACTIONS = new Set(['dev', 'build', 'start']);
const PORTALS = new Set(['customer', 'merchant', 'admin']);

const rawArgs = process.argv.slice(2);
let action = 'dev';
let portal = 'customer';
let port = null;

if (rawArgs.length > 0) {
  const first = rawArgs[0].toLowerCase();
  if (PORTALS.has(first)) {
    // Allow shorthand: node scripts/dev-portal.mjs customer|merchant|admin [port]
    portal = first;
    port = rawArgs[1] ?? DEFAULT_PORTS[portal];
  } else if (ACTIONS.has(first)) {
    action = first;
    portal = (rawArgs[1] ?? 'customer').toLowerCase();
    port = rawArgs[2] ?? DEFAULT_PORTS[portal];
  } else {
    console.error(
      `Unsupported argument "${rawArgs[0]}". Use "node scripts/dev-portal.mjs [dev|build|start] <customer|merchant|admin> [port]".`,
    );
    process.exit(1);
  }
}

if (!PORTALS.has(portal)) {
  console.error(`Unsupported portal "${portal}". Expected customer, merchant, or admin.`);
  process.exit(1);
}

const resolvedPort = String(port ?? DEFAULT_PORTS[portal]);
const webDir = path.resolve(process.cwd(), 'apps/web');
const nextArgs =
  action === 'dev'
    ? ['next', 'dev', '-p', resolvedPort]
    : action === 'start'
      ? ['next', 'start', '-p', resolvedPort]
      : ['next', 'build'];

const child = spawn('npx.cmd', nextArgs, {
  cwd: webDir,
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    PORTAL_MODE: portal,
    NEXT_PUBLIC_PORTAL_MODE: portal,
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
