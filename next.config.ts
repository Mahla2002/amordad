import type { NextConfig } from "next";

/**
 * Two ways to build:
 * - `npm run build`: a normal Next.js server build (for Vercel or `npm start`).
 * - `npm run build:pages`: plain static files in `out/` for GitHub Pages (STATIC_EXPORT=1). Static export does not
 *   support Cache Components or redirects, so those are turned off, and the site is served under `/<repo name>`.
 */
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  ...(staticExport
    ? { output: "export", basePath, trailingSlash: true, images: { unoptimized: true } }
    : {
        cacheComponents: true,
        partialPrefetching: true,
        async redirects() {
          return [{ source: "/", destination: "/fa", permanent: false }];
        },
      }),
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
