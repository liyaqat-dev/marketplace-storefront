import type { NextConfig } from "next";
const basePath = process.env.GITHUB_ACTIONS ? "/marketplace-storefront" : "";
const nextConfig: NextConfig = {
  output: "export",
  basePath,
  assetPrefix: basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false
};
export default nextConfig;
