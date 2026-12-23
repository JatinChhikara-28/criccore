/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.VERCEL === "1" ? ".next" : ".next-postgres",
  outputFileTracingIncludes: {
    "/*": ["./prisma/supabase-ca.crt"],
    "/api/{account,admin,library}": ["./lib/criccore-mail.jpg"],
  },
  poweredByHeader:false,
  async headers(){
    return [{source:"/:path*",headers:[
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Referrer-Policy",value:"no-referrer"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(), payment=()"},
    ]}];
  },
  async redirects() {
    if (process.env.APP_URL !== "http://localhost:3000") return [];
    return [{
      source: "/:path*",
      has: [{ type: "header", key: "host", value: "127[.]0[.]0[.]1:3000" }],
      destination: "http://localhost:3000/:path*",
      permanent: false,
    }];
  },
  experimental: {
    agentFeedback: true,
  },
  // Per-response CSP nonces require dynamically rendered HTML.
  reactCompiler: true,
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
