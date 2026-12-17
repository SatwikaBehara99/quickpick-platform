import type { NextConfig } from 'next';

const portalMode = process.env.PORTAL_MODE?.trim();

const nextConfig: NextConfig = {
  distDir: portalMode ? `.next-${portalMode}` : '.next',
  transpilePackages: ['@quickpick/shared-types', '@quickpick/validation'],
};

export default nextConfig;
