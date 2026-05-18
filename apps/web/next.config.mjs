/** @type {import("next").NextConfig} */
const nextConfig = {
  transpilePackages: ["@ai-passport/config", "@ai-passport/core", "@ai-passport/db"],
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };

    return config;
  },
};

export default nextConfig;
