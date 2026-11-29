import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: '/', destination: '/app', permanent: false }];
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
