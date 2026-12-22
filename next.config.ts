import type { NextConfig } from "next";

// Demo mode: on when set explicitly, and on the Vercel preview of the `demo` branch.
const demo =
  process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
  (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "demo");

// Old site addresses, redirected to the site codes.
const oldSlugs: [string, string][] = [
  ["karnataka-testing-site", "ftc-01"],
  ["coastal-corridor-test-site", "ftc-02"],
  ["himalayan-foothills-test-range", "ftc-03"],
  ["thar-desert-test-range", "ftc-04"],
  ["cisf-noida-unit-0g7j", "ftc-05"],
  ["cisf-noida-unit", "ftc-05"],
];

const nextConfig: NextConfig = {
  // In demo mode only *.demo.tsx files are routes, so no page, action or proxy that reaches the database is built.
  // With demo mode off, the *.demo.tsx files are not routes, so demo pages and logins do not exist.
  pageExtensions: demo ? ["demo.tsx", "demo.ts"] : ["tsx", "ts"],
  env: { NEXT_PUBLIC_DEMO_MODE: demo ? "true" : "false" },
  async redirects() {
    return demo ? [...oldSlugs.map(([from, to]) => ({ source: `/sites/${from}`, destination: `/sites/${to}`, permanent: false })), { source: "/app/sites", destination: "/sites", permanent: false }] : [];
  },
  /* config options here */
  // Let other devices on the same network open the dev server by this machine's IP (for example http://192.168.1.20:3000).
  // Without this, Next.js blocks their requests for dev-only assets and hot reload. These are the private address ranges.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`)],
  cacheComponents: !demo,
  partialPrefetching: !demo,
  experimental: demo ? {} : {
    // Only validate pages that ask for it. The dashboards show each person's own data behind a login, so there
    // is no shared shell to prerender for them; loading.tsx keeps the menu and top bar in place meanwhile.
    instantInsights: { validationLevel: "manual-warning" },
  },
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
