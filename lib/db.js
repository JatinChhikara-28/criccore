import { PrismaClient } from "../generated/pg-client";
import { PrismaPg } from "@prisma/adapter-pg";
import { poolOptions } from "./poolOptions.mjs";

export function database() {
  if (!globalThis.criccoreDb) {
    const {pool,schema}=poolOptions(process.env.POSTGRES_URL,process.env.VERCEL==="1",process.env.CRICCORE_TEST_DB==="1");
    // The Supabase login also has search_path=criccore for raw SQL.
    const adapter = new PrismaPg(pool,{schema});
    globalThis.criccoreDb = new PrismaClient({adapter});
  }
  return globalThis.criccoreDb;
}
