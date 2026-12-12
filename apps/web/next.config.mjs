const api = process.env.API_ORIGIN || "http://127.0.0.1:3001";

/** @type {import('next').NextConfig} */
export default {
  output: "standalone",
  experimental: { proxyTimeout: 180000 },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } },
  },
  async headers() {
    const script =
      process.env.NODE_ENV === "development"
        ? "'self' 'unsafe-inline' 'unsafe-eval'"
        : "'self' 'unsafe-inline'";
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src ${script}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://codeforces.com/api/ ws://localhost:*; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`,
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
};
