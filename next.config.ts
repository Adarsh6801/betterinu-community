import type { NextConfig } from "next";

const config: NextConfig = {
  // The certificate PDF reads these fonts at run time.
  outputFileTracingIncludes: { "/api/**": ["./public/fonts/*.ttf"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default config;
