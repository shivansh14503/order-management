import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Product photos are uploaded through a server action (up to 4 MB, see
  // lib/product-image-upload). Vercel caps request bodies at 4.5 MB.
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },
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
