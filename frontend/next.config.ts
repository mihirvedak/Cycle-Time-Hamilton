import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The dev server is reached through an *.iocompute.ai preview URL; without
  // this the HMR socket is rejected and pages never hydrate.
  allowedDevOrigins: ["*.iocompute.ai"],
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
