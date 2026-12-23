import { PrismaClient } from "../generated/pg-client/index.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { join } from "node:path";

// Ignore deployment connection strings. Fixtures belong only in the local test database.
const file=join(process.env.LOCALAPPDATA,"CricCore","postgres17","local.env");
const url=new URL(parseEnv(readFileSync(file,"utf8")).POSTGRES_URL);
if(url.protocol!=="postgresql:" || url.host!=="127.0.0.1:55432" || url.pathname!=="/criccore" ||
   url.username!=="criccore_app" || url.search) throw new Error("Unexpected local database settings");
url.pathname="/criccore_test";
export const testUrl=url.href;
export const db=new PrismaClient({adapter:new PrismaPg({connectionString:testUrl,max:5,pipeline:true})});
