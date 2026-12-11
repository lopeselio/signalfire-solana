import { join } from 'node:path';
import type { NextConfig } from 'next';

// The web app. Everything under /api is the Signalfire API server (apps/server), proxied so the page,
// and the API share one origin.
const api = process.env.API_ORIGIN ?? 'http://127.0.0.1:8872';

const config: NextConfig = {
  // the container runs Next's standalone server (STANDALONE=1 in the Dockerfile); locally `next start`
  output: process.env.STANDALONE === '1' ? 'standalone' : undefined,
  outputFileTracingRoot: join(import.meta.dirname, '../..'),
  transpilePackages: ['@signalfire/core'],
  poweredByHeader: false,
  images: { unoptimized: true },
  experimental: { proxyTimeout: 120_000 },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};
export default config;
