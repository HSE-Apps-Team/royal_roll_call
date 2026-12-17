import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  images: {
    // 75 is the default; 90 is for photos (the homepage "Made by" photo)
    qualities: [75, 90],
  },
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
