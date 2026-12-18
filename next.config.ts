import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: almost every portal page reads the
  // session and live database rows, so plain dynamic rendering is simpler.
  // Revisit once the public, cacheable pages (catalogue, specs) exist.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
