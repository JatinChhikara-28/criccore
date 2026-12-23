// One-time local transfer. Never print account fields, query parameters or connection strings.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {isDeepStrictEqual,parseEnv} from "node:util";
import {PrismaClient as MySQL,Prisma} from "@prisma/client";
import {PrismaMariaDb} from "@prisma/adapter-mariadb";
import {PrismaClient as Postgres} from "../generated/pg-client/index.js";
import {PrismaPg} from "@prisma/adapter-pg";

const mode=process.argv[2]??"check";
if(!["check","apply","verify"].includes(mode)) throw Error("Expected check, apply or verify");
const local=parseEnv(readFileSync(".env.local","utf8"));
const settings=parseEnv(readFileSync(join(process.env.LOCALAPPDATA,"CricCore","postgres17","local.env"),"utf8"));
const src=new URL(local.DATABASE_URL);
const dest=new URL(mode==="verify"?local.POSTGRES_URL:settings.POSTGRES_MIGRATION_URL);
if(src.protocol!=="mysql:"||src.host!=="127.0.0.1:33307"||src.pathname!=="/criccore"||
   dest.protocol!=="postgresql:"||dest.host!=="127.0.0.1:55432"||dest.pathname!=="/criccore"||
   dest.search||dest.username!==(mode==="verify"?"criccore_app":"criccore_migrator"))
  throw Error("Expected local CricCore databases");
const mysql=new MySQL({adapter:new PrismaMariaDb({
  host:src.hostname,port:Number(src.port),database:"criccore",user:decodeURIComponent(src.username),
  password:decodeURIComponent(src.password),cachingRsaPublicKey:".local-mysql/data/public_key.pem",
})});
const pg=new Postgres({adapter:new PrismaPg({connectionString:dest.href,pipeline:true})});
const models=Prisma.dmmf.datamodel.models.map(({name})=>name[0].toLowerCase()+name.slice(1));
const skipped=["session","authLimit","emailChallenge"];
const lists=["user","loginEvent"];
const orderBy={id:"asc"};
const dryRun=Error("intentional rollback");
let phase="reading the local MySQL snapshot";
try {
  const snapshot=await mysql.$transaction(async tx=>{
    for(const key of models){
      if(!skipped.includes(key)&&!lists.includes(key)&&await tx[key].count())
        throw Error(phase="unexpected permanent records in "+key);
    }
    const user=await tx.user.findMany({orderBy});
    const loginEvent=await tx.loginEvent.findMany({orderBy});
    if(!user.length||user.some(u=>u.avatar || !u.verifiedAt || (!u.passwordHash && !u.googleId)))
      throw Error(phase="unexpected account profile");
    return {user:user.map(u=>({...u,avatarUrl:null,avatarPublicId:null})),loginEvent};
  },{isolationLevel:"RepeatableRead",timeout:30000});
  console.log("Source counts",{users:snapshot.user.length,history:snapshot.loginEvent.length,
    hashes:snapshot.user.filter(u=>u.passwordHash).length,linked:snapshot.user.filter(u=>u.googleId).length});
  await pg.$transaction(async tx=>{
    if(mode!=="verify"){
      phase="checking the empty target";
      await tx.$executeRaw`LOCK TABLE "User", "LoginEvent" IN ACCESS EXCLUSIVE MODE`;
      for(const key of models) if(await tx[key].count()) throw Error(phase="non-empty target "+key);
      phase="importing permanent records";
      for(const key of lists) if(snapshot[key].length) await tx[key].createMany({data:snapshot[key]});
      // RESTART is transactional, so even the sequences roll back on a failed comparison.
      for(const [key,seq] of [["user","User_id_seq"],["loginEvent","LoginEvent_id_seq"]]){
        const next=(snapshot[key].at(-1)?.id??0)+1;
        if(!Number.isSafeInteger(next)||next<1) throw Error("Invalid id");
        await tx.$executeRawUnsafe('ALTER SEQUENCE "'+seq+'" RESTART WITH '+next);
      }
    }
    for(const key of lists) {
      phase="verifying "+key;
      if(!isDeepStrictEqual(await tx[key].findMany({orderBy}),snapshot[key])) throw Error(phase);
    }
    for(const key of skipped) if(await tx[key].count()) throw Error(phase="unexpected temporary state");
    if(mode==="check") throw dryRun;
  },{isolationLevel:"Serializable",timeout:30000}).catch(err=>{if(err!==dryRun) throw err;});
  if(mode==="check" && await pg.user.count()) throw Error(phase="checking rollback");
  console.log(mode,"passed, all account and history fields matched.");
} catch(error){
  console.error("Account transfer stopped during",phase,/^P\d{4}$/.test(error.code)?error.code:"");
  process.exitCode=1;
} finally {
  await Promise.all([mysql.$disconnect(),pg.$disconnect()]);
}
