import type { NextConfig } from "next";

// Address of the Express API inside the Docker network
const API_URL = process.env.API_URL ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  // Compression can buffer a response; disable it so SSE tokens arrive live
  compress: false,
  async rewrites() {
    return [
      {
        // Browser calls /api/..., Next.js forwards the call to Express
        source: "/api/:path*",
        destination: `${API_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;