import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  // Gzip would buffer the streamed (server-sent events) chat responses.
  compress: false,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  // Proxy API calls to the FastAPI backend so the browser only talks to one origin.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
