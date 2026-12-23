/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.VERCEL === "1" ? ".next" : process.env.CRICCORE_MODE==="cloud"?".next-cloud":".next-postgres",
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
    const port=process.env.CRICCORE_MODE==="cloud"?"3100":"3000";
    if (process.env.APP_URL !== "http://localhost:"+port) return [];
    return [{
      source: "/:path*",
      has: [{ type: "header", key: "host", value: "127[.]0[.]0[.]1:"+port }],
      destination: "http://localhost:"+port+"/:path*",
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
