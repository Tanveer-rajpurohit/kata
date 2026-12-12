import type { NextConfig } from "next";

// Where the Express API listens. The browser never calls it directly: /api/*
// is proxied below, so the refresh cookie (SameSite=Strict, path /api/auth)
// stays first-party and the API needs no CORS.
const API_URL = (process.env.API_URL ?? "http://localhost:3000").replace(/\/$/, "");

// Event photos come from object storage: MinIO in dev, S3 or a CDN in prod.
const MEDIA_URL = new URL(process.env.NEXT_PUBLIC_MEDIA_URL ?? "http://localhost:9000/kata-media");

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
  images: {
    remotePatterns: [
      {
        protocol: MEDIA_URL.protocol.replace(":", "") as "http" | "https",
        hostname: MEDIA_URL.hostname,
        port: MEDIA_URL.port,
        pathname: `${MEDIA_URL.pathname.replace(/\/$/, "")}/**`,
      },
    ],
    // MinIO on localhost is a private address; the optimizer refuses those unless told.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
};

export default nextConfig;
