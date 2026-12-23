import { PrismaClient } from "../generated/pg-client";
import { PrismaPg } from "@prisma/adapter-pg";

export function database() {
  if (!globalThis.criccoreDb) {
    const url = new URL(process.env.POSTGRES_URL);
    if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error("PostgreSQL URL required");
    const remote=!["127.0.0.1","localhost","[::1]"].includes(url.hostname);
    if(remote && (!/^criccore_app(?:\.[a-z0-9]+)?$/.test(url.username) || url.searchParams.get("sslmode")!=="verify-full"))
      throw new Error("Use the restricted CricCore database login with sslmode=verify-full.");
    // The Supabase login also has search_path=criccore for raw SQL.
    const adapter = new PrismaPg({ connectionString:url.href, max:5, connectionTimeoutMillis:10000, pipeline:true },
      {schema:remote?"criccore":"public"});
    globalThis.criccoreDb = new PrismaClient({adapter});
  }
  return globalThis.criccoreDb;
}
