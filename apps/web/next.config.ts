import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@quickpick/shared-types', '@quickpick/validation'],
};

export default nextConfig;
