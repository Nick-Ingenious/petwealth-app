import { existsSync } from "node:fs";
import type { NextConfig } from "next";

// Local dev reads the monorepo-root .env; CI and Vercel inject env vars directly.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera is used to scan the kit's QR code on the registration screen.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const config: NextConfig = {
  transpilePackages: ["@petwealth/api", "@petwealth/db", "@petwealth/domain", "@petwealth/integrations", "@petwealth/lab-report", "@petwealth/ui"],
  poweredByHeader: false,
  typedRoutes: true,
  // A pet's paperwork is saved by a server action: up to 3 MB, 4 MB as base64 (the default limit is 1 MB).
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // The saved FedEx card reads its fonts and logo from disk at runtime; bundle them with that route.
  outputFileTracingIncludes: {
    "/api/mailers/[id]/label": ["./assets/fonts/*.woff", "./public/fonts/Creolia.otf", "./public/brand/logo-dark.svg"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
