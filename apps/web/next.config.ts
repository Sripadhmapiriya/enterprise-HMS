import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import type { NextConfig } from "next";

const rootEnv = path.resolve(__dirname, '../../.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
}

const nextConfig: NextConfig = {
  transpilePackages: ['motion', 'motion-dom', 'framer-motion', '@enterprise-hms/ui'],
  devIndicators: {
    position: 'bottom-right',
  },
  async rewrites() {
    const apiOrigin = (
      process.env.API_INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 4000}`
    ).replace(/\/+$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
