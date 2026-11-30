import type { NextConfig } from "next";

const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ||
  "https://ugly-sanctifiably-brooklynn.ngrok-free.dev";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  experimental: {
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  async rewrites() {
    return [
      {
        source: "/sanctum/:path*",
        destination: `${API_ORIGIN}/sanctum/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${API_ORIGIN}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
