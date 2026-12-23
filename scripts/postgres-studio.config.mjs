import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { defineConfig } from "prisma/config";

const path=join(process.env.LOCALAPPDATA,"CricCore","postgres17","local.env");
const url=new URL(parseEnv(readFileSync(path,"utf8")).POSTGRES_URL);
if(url.protocol!=="postgresql:" || url.host!=="127.0.0.1:55432" ||
   url.pathname!=="/criccore" || url.username!=="criccore_app" || url.search)
  throw new Error("Studio requires the local CricCore PostgreSQL database.");
export default defineConfig({datasource:{url:url.href}});
