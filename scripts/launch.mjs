import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {parseEnv} from "node:util";
import pg from "pg";
import {poolOptions} from "../lib/poolOptions.mjs";

const mode=process.argv[2];
if(!["local","cloud"].includes(mode) || process.env.VERCEL==="1")
  throw Error("Select local or cloud on your development machine.");
const cloud=mode==="cloud";
const port=cloud?"3100":"3000";
const origin="http://localhost:"+port;
const settings={...parseEnv(readFileSync(".env.local","utf8")),...process.env};

function profile(remote) {
  const file=join(process.env.LOCALAPPDATA,"CricCore","postgres17",remote?"supabase.env":"local.env");
  const {POSTGRES_URL}=parseEnv(readFileSync(file,"utf8"));
  if(!URL.canParse(POSTGRES_URL)) throw Error("Missing database profile.");
  const url=new URL(POSTGRES_URL);
  const valid=remote?
    url.host==="aws-0-ap-south-1.pooler.supabase.com:5432" && url.pathname==="/postgres" &&
    url.username==="criccore_app.wwyylyxqnxgvibviozac" &&
    url.search==="?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt":
    url.host==="127.0.0.1:55432" && url.pathname==="/criccore" && url.username==="criccore_app" && !url.search;
  if(!valid || !url.password) throw Error("Unexpected database target. Check the "+mode+" profile.");
  poolOptions(POSTGRES_URL,false);
  return POSTGRES_URL;
}

async function identity(connection,id) {
  const {pool,schema}=poolOptions(connection,false);
  const client=new pg.Client(pool);
  try {
    await client.connect();
    const {rows}=await client.query('SELECT email FROM "'+schema+'"."User" WHERE id=$1 AND "verifiedAt" IS NOT NULL AND "suspendedAt" IS NULL',[id]);
    return rows[0]?.email;
  } catch {
    throw Error("Could not verify the admin account in "+schema+". Check database connectivity.");
  } finally {await client.end();}
}

function run(args,env) {
  const result=spawnSync(process.execPath,args,{env,stdio:"inherit",windowsHide:true});
  if(result.status!==0) process.exit(result.status??1);
}
const connection=profile(cloud);
const admin=(cloud && settings.CLOUD_ADMIN_USER_ID) || settings.ADMIN_USER_ID;
if(!cloud || !settings.CLOUD_ADMIN_USER_ID) run(["scripts/local-postgres.mjs","start"]);
if(cloud) {
  if(!/^[1-9]\d{0,9}$/.test(admin??"")) throw Error("Configure CLOUD_ADMIN_USER_ID.");
  const email=await identity(connection,admin);
  if(!email || (!settings.CLOUD_ADMIN_USER_ID && email!==await identity(profile(false),admin)))
    throw Error("Admin identity mismatch. Check CLOUD_ADMIN_USER_ID before connecting.");
}
console.log((cloud?"Supabase LIVE DATA":"Local PostgreSQL")+" · "+origin+"/admin");
if(!process.argv.includes("--check")) {
  const env={...process.env,POSTGRES_URL:connection,APP_URL:origin,CRICCORE_MODE:mode,
    ADMIN_USER_ID:admin??"",NODE_ENV:cloud?"production":"development"};
  const next="node_modules/next/dist/bin/next";
  if(cloud) run([next,"build"],env);
  if(cloud && process.argv.includes("--build-only")) process.exit(0);
  run([next,cloud?"start":"dev","-H","127.0.0.1","-p",port],env);
}
