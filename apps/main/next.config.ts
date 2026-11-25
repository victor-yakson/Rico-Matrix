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

  // 1. INCREASE BODY SIZE LIMIT
  // Note: For App Router, this applies to the underlying infrastructure.
  // In some Next.js versions, this is handled via 'experimental' or direct API config.
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },

  // The public lookup page was renamed to /proof; keep old shared links
  // (and their link-preview card images) working.
  async redirects() {
    return [
      { source: "/lookup", destination: "/proof", permanent: true },
      // The festival promo lives at /bonus; keep any link shared earlier working.
      { source: "/festival", destination: "/bonus", permanent: true },
      { source: "/api/lookup/card", destination: "/api/proof/card", permanent: true },
      { source: "/api/lookup", destination: "/api/proof", permanent: true },
    ];
  },

  async headers() {
    return [
      {
        source: "/pdfjs/:path*",
        headers: [
          { key: "Content-Type", value: "text/javascript; charset=utf-8" },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },

  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "pino-pretty": false,
      "@react-native-async-storage/async-storage": false,
      "pdfjs-dist/build/pdf.mjs": "pdfjs-dist/legacy/build/pdf.js",
    };

    // @coinbase/cdp-sdk (pulled in transitively via wagmi's Base Account
    // connector) dynamically imports the entire @x402/* scope as optional
    // peer deps and handles the failure gracefully at runtime when they're
    // absent — but webpack still tries to statically resolve every subpath
    // at build time. Ignore the whole scope rather than listing subpaths.
    config.plugins = config.plugins || [];
    config.plugins.push(
      new webpack.IgnorePlugin({ resourceRegExp: /^@x402\// }),
    );

    return config;
  },
};

export default withNextIntl(nextConfig);