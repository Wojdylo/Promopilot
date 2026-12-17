import type { NextConfig } from "next";

/** Host z NEXTAUTH_URL, żeby akcje serwerowe działały także za tunelem Tailscale. */
function publicHost(): string[] {
  try {
    return [new URL(process.env.NEXTAUTH_URL ?? "").host];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  // Każdy ekran zależy od zalogowanej osoby i świeżych danych,
  // dlatego świadomie nie włączamy cacheComponents.
  poweredByHeader: false,
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "pdfkit"],
  experimental: {
    serverActions: { allowedOrigins: publicHost() },
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
