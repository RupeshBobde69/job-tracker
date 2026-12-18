import type { NextConfig } from 'next';

const config: NextConfig = {
  // Browser calls /api/*; Next forwards them to the Express API, so there's no CORS setup.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:3000'}/:path*` }];
  },
};

export default config;
