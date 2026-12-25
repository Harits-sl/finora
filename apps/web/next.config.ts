import type { NextConfig } from 'next';
import { API_INTERNAL_URL } from './src/lib/server/config';

const nextConfig: NextConfig = {
  // Same-origin (DEC-047 IB-01): di development Next.js meneruskan /api/v1/* ke apps/api.
  // Di produksi reverse proxy yang meneruskan /api/*.
  rewrites() {
    return Promise.resolve([
      { source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/api/v1/:path*` },
    ]);
  },
};

export default nextConfig;
