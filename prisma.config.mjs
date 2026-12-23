import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { defineConfig } from "prisma/config";

const file=process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA,"CricCore","postgres17","local.env");
const local=file && existsSync(file) ? parseEnv(readFileSync(file,"utf8")) : {};
let url=process.env.POSTGRES_MIGRATION_URL || local.POSTGRES_MIGRATION_URL;
if(process.env.CRICCORE_TEST_DB==="1") {
  const target=new URL(local.POSTGRES_MIGRATION_URL);
  if(target.host!=="127.0.0.1:55432" || target.pathname!=="/criccore" || target.search)
    throw new Error("Expected local PostgreSQL for tests");
  target.pathname="/criccore_test";
  url=target.href;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/postgresql" },
  datasource: { url },
});
