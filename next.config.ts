import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/leaderboard", destination: "/callers", permanent: false },
      { source: "/why", destination: "/about", permanent: false },
      { source: "/market/:id", destination: "/markets/:id", permanent: false },
    ];
  },
  turbopack: {
    resolveAlias: {
      fs: { browser: "./src/lib/empty.cjs" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
