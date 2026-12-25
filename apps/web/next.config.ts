import type { NextConfig } from 'next';

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Same-origin (DEC-047 IB-01): di development Next.js meneruskan /api/v1/* ke apps/api.
  // Di produksi reverse proxy yang meneruskan /api/*.
  rewrites() {
    return Promise.resolve([
      { source: '/api/v1/:path*', destination: `${apiInternalUrl}/api/v1/:path*` },
    ]);
  },
};

export default nextConfig;
