import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import webpack from "webpack";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  transpilePackages: [
    "@rico-matrix/contracts",
    "@rico-matrix/web3",
    "@rico-matrix/ui",
    "@rico-matrix/auth-gate",
  ],

  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "pino-pretty": false,
      "@react-native-async-storage/async-storage": false,
    };

    // Same optional-peer-dep workaround as apps/main — see that file's
    // comment for the full explanation (@coinbase/cdp-sdk pulled in via
    // wagmi's Base Account connector).
    config.plugins = config.plugins || [];
    config.plugins.push(
      new webpack.IgnorePlugin({ resourceRegExp: /^@x402\// }),
    );

    return config;
  },
};

export default withNextIntl(nextConfig);
