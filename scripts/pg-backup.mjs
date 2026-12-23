// Run only on the configured Windows backup machine. No plaintext dump on disk.
import {spawn,spawnSync} from "node:child_process";
import {randomBytes,createCipheriv,createDecipheriv} from "node:crypto";
import {createReadStream,createWriteStream} from "node:fs";
import {mkdir,open,readFile,readdir,rename,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pipeline} from "node:stream/promises";
import {Writable} from "node:stream";
import {parseEnv} from "node:util";
import {fileURLToPath} from "node:url";
import pg from "pg";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const root=join(process.env.LOCALAPPDATA,"CricCore","postgres17");
const dir=join(root,"snapshots");
const keyFile=join(root,"backup.key");
const bin="C:/Program Files/PostgreSQL/17/bin";
const mode=process.argv[2]??"backup";
if(!["backup","verify","daily"].includes(mode)) throw Error("Expected backup, verify or daily");
await mkdir(dir,{recursive:true});
const names=(await readdir(dir)).filter(n=>/^criccore-[0-9T-]+Z\.pgenc$/.test(n)).sort();
let key;
try {key=await readFile(keyFile);}
catch(e){
  if(e.code!=="ENOENT"||names.length||mode==="verify") throw e;
  key=randomBytes(32);
  await writeFile(keyFile,key,{flag:"wx"});
}
if(key.length!==32) throw Error("Unexpected backup key");

function launch(program,args,env){
  const child=spawn(join(bin,program+".exe"),args,{windowsHide:true,
    env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:process.env.TEMP,...env},
    stdio:["pipe","pipe","pipe"]});
  let detail="";
  child.stderr.on("data",data=>{detail=(detail+data).slice(-1500);});
  const done=new Promise((ok,fail)=>{
    child.on("error",fail);
    child.on("close",code=>{
      if(code===0) return ok();
      const cause=detail.match(/permission denied|connection refused|certificate verify failed|password authentication failed|could not translate host name|server version mismatch|does not exist|timeout expired|unsupported version|unrecognized configuration parameter/i);
      fail(Error(program+" failed: "+(cause?.[0]??code)));
    });
  });
  return {child,done};
}

const magic=Buffer.from("CRICPG01");
async function decrypt(file,output){
  const handle=await open(file,"r");
  try{
    const {size}=await handle.stat();
    if(size<=36) throw Error("Incomplete backup");
    const header=Buffer.alloc(20),tag=Buffer.alloc(16);
    await handle.read(header,0,20,0);
    await handle.read(tag,0,16,size-16);
    if(!header.subarray(0,8).equals(magic)) throw Error("Unexpected backup format");
    const decipher=createDecipheriv("aes-256-gcm",key,header.subarray(8));
    decipher.setAAD(magic);
    decipher.setAuthTag(tag);
    await pipeline(createReadStream(file,{fd:handle.fd,autoClose:false,start:20,end:size-17}),decipher,output);
  } finally {await handle.close();}
}
const authenticate=file=>decrypt(file,new Writable({write(chunk,encoding,done){done();}}));

async function source(){
  const url=new URL(parseEnv(await readFile(join(root,"supabase.env"),"utf8")).POSTGRES_URL);
  if(url.host!=="aws-0-ap-south-1.pooler.supabase.com:5432" || url.pathname!=="/postgres" ||
    url.username!=="criccore_app.wwyylyxqnxgvibviozac" ||
    url.search!=="?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt") throw Error("Unexpected backup source");
  return url;
}

async function publish(operation,succeeded,file){
  const url=await source();
  const client=new pg.Client({connectionString:url.href,connectionTimeoutMillis:10000,query_timeout:10000});
  const stamp=file?.match(/criccore-(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.pgenc$/);
  const date=stamp?stamp[1]+":"+stamp[2]+":"+stamp[3]+"."+stamp[4]:null;
  try {
    await client.connect();
    await client.query(`INSERT INTO criccore."BackupStatus" ("operation","snapshotAt","completedAt","succeeded")
      VALUES ($1,$2,CURRENT_TIMESTAMP AT TIME ZONE 'UTC',$3)
      ON CONFLICT ("operation") DO UPDATE SET "snapshotAt"=EXCLUDED."snapshotAt",
      "completedAt"=EXCLUDED."completedAt","succeeded"=EXCLUDED."succeeded"`,[operation,date,succeeded]);
  } finally {await client.end();}
}

async function report(operation,file){
  let ok=false;
  try {
    if(operation==="backup") file=await backup();
    else await verify(file);
    ok=true;
    return file;
  } finally {
    await publish(operation,ok,file).catch(()=>console.warn("Could not publish backup status. Check the scheduled job locally."));
  }
}

async function backup(){
  const url=await source();
  const stamp=new Date().toISOString().replace(/[:.]/g,"-");
  const file=join(dir,"criccore-"+stamp+".pgenc");
  const part=file+".partial";
  const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
  cipher.setAAD(magic);
  await writeFile(part,Buffer.concat([magic,nonce]),{flag:"wx"});
  const {child,done}=launch("pg_dump",["-w","-Fc","--no-owner","--no-acl","--schema=criccore",
    ...["Session","AuthLimit","EmailChallenge","BackupStatus"].map(n=>'--exclude-table-data=criccore."'+n+'"')],{
    PGHOST:url.hostname,PGPORT:url.port,PGUSER:url.username,PGDATABASE:"postgres",
    PGPASSWORD:decodeURIComponent(url.password),PGSSLMODE:"verify-full",PGCONNECT_TIMEOUT:"15",
    PGSSLROOTCERT:resolve("prisma/supabase-ca.crt")});
  child.stdin.end();
  await Promise.all([done,pipeline(child.stdout,cipher,createWriteStream(part,{flags:"a"}))]);
  await writeFile(part,cipher.getAuthTag(),{flag:"a"});
  await authenticate(part);
  await rename(part,file);
  console.log("Authenticated encrypted snapshot saved",file);
  return file;
}

async function verify(file){
  if(!file) throw Error("No snapshot found");
  await authenticate(file);
  const ready=spawnSync(process.execPath,["scripts/local-postgres.mjs","start"],{stdio:"inherit",windowsHide:true});
  if(ready.status!==0) throw Error("Local restore server unavailable");
  const database="criccore_restore_"+randomBytes(12).toString("hex");
  const env={PGHOST:"127.0.0.1",PGPORT:"55432",PGUSER:"postgres",PGDATABASE:"postgres",
    PGPASSWORD:(await readFile(join(root,"admin.txt"),"utf8")).trim(),PGCONNECT_TIMEOUT:"5"};
  async function sql(query,db="postgres"){
    const {child,done}=launch("psql",["-X","-w","-At","-v","ON_ERROR_STOP=1","-c",query],{...env,PGDATABASE:db});
    let result="";
    child.stdout.on("data",d=>{result+=d;});
    child.stdin.end();
    await done;
    return result.trim();
  }
  if(await sql("SELECT current_setting('port')")!=="55432") throw Error("Unexpected restore server");
  await sql('CREATE DATABASE '+database+' TEMPLATE template0');
  try {
    const {child,done}=launch("pg_restore",["-w","--exit-on-error","--single-transaction","--no-owner","--no-acl","-d",database],env);
    child.stdout.resume();
    await Promise.all([done,decrypt(file,child.stdin)]);
    const result=await sql(`SELECT (SELECT count(*) FROM pg_tables WHERE schemaname='criccore'),
      (SELECT count(*) FROM criccore."User"),(SELECT count(*) FROM criccore."LoginEvent"),
      (SELECT count(*) FROM criccore."Delivery"),(SELECT count(*) FROM criccore."Session")+
      (SELECT count(*) FROM criccore."AuthLimit")+(SELECT count(*) FROM criccore."EmailChallenge")`,database);
    const [tables,users,history,deliveries,temporary]=result.split("|").map(Number);
    if(tables<23||temporary!==0) throw Error("Restored schema check failed");
    console.log("Restored snapshot",{tables,users,history,deliveries,temporary});
  } finally {
    if(!/^criccore_restore_[a-f0-9]{24}$/.test(database)) throw Error("Invalid recovery database name");
    await sql("DROP DATABASE "+database);
  }
}
if(mode==="verify"){
  const name=process.argv[3]??names.at(-1);
  if(!names.includes(name)) throw Error("Choose an existing snapshot filename");
  await report("verify",join(dir,name));
}else{
  const file=await report("backup");
  if(mode==="daily" && new Date().getDay()===0) await report("verify",file);
}
