// One-time bootstrap for the original six accounts. Never log queries or record values.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {isDeepStrictEqual,parseEnv} from "node:util";
import {randomUUID} from "node:crypto";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../generated/pg-client/index.js";

const mode=process.argv[2]??"check";
if(!["check","apply","verify"].includes(mode)) throw Error("Expected check, apply or verify");
const read=file=>new URL(parseEnv(readFileSync(file,"utf8")).POSTGRES_URL);
const source=read(".env.local");
const target=read(join(process.env.LOCALAPPDATA,"CricCore","postgres17","supabase.env"));
if(source.host!=="127.0.0.1:55432" || source.pathname!=="/criccore" || source.search ||
   source.username!=="criccore_app" || source.protocol!=="postgresql:" ||
   target.protocol!=="postgresql:" || target.host!=="aws-0-ap-south-1.pooler.supabase.com:5432" ||
   target.username!=="criccore_app.wwyylyxqnxgvibviozac" || target.pathname!=="/postgres" ||
   target.search!=="?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt")
  throw Error("Unexpected migration endpoints");
const client=(url,schema)=>new PrismaClient({adapter:new PrismaPg({
  connectionString:url.href,max:1,connectionTimeoutMillis:12000,pipeline:true
},{schema})});
const local=client(source,"public"),cloud=client(target,"criccore");
const orderBy={id:"asc"};
const snapshot=async tx=>({
  users:await tx.user.findMany({orderBy}),
  history:await tx.loginEvent.findMany({orderBy}),
});
let stage="connection";
function check(ok){if(!ok) throw Error(stage);}
const rollback=Error("rollback");
try {
  const [role]=await cloud.$queryRaw`SELECT current_user AS name,current_schema() AS schema,
    has_schema_privilege(current_user,'criccore','CREATE') AS ddl,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole
    FROM pg_roles WHERE rolname=current_user`;
  check(role.name==="criccore_app" && role.schema==="criccore" && !role.ddl && !role.rolsuper &&
    !role.rolbypassrls && !role.rolcreatedb && !role.rolcreaterole);
  const data=await local.$transaction(snapshot,{isolationLevel:"RepeatableRead"});
  stage="source validation";
  check(data.users.length===6 && data.users.every(u=>u.verifiedAt && (u.passwordHash||u.googleId) &&
    !u.avatar && !u.avatarUrl && !u.avatarPublicId) && data.history.length===6);
  if(mode!=="verify"){
    await cloud.$transaction(async tx=>{
      stage="empty destination check";
      await tx.$executeRaw`LOCK TABLE "User","LoginEvent" IN SHARE ROW EXCLUSIVE MODE`;
      check(await tx.user.count()===0 && await tx.loginEvent.count()===0);
      if(mode==="check"){
        stage="temporary account and history rollback";
        const u=await tx.user.create({data:{email:randomUUID()+"@example.invalid"}});
        await tx.loginEvent.create({data:{userId:u.id,device:"fixture",method:"test"}});
        check((await tx.loginEvent.count())===1);
        throw rollback;
      }
      stage="preserving account and event identifiers";
      await tx.user.createMany({data:data.users});
      await tx.loginEvent.createMany({data:data.history});
      // Advance both sequences without granting the runtime login ALTER or setval.
      for(const [seq,rows] of [['criccore."User_id_seq"',data.users],['criccore."LoginEvent_id_seq"',data.history]]){
        const high=rows.at(-1).id;
        check(high>0 && high<100000);
        const [result]=await tx.$queryRaw`SELECT max(nextval(${seq}::regclass)) AS last FROM generate_series(1,${high}::int)`;
        check(result.last>=BigInt(high));
      }
      stage="pre-commit field comparison";
      check(isDeepStrictEqual(data,await snapshot(tx)));
    },{timeout:45000,isolationLevel:"Serializable"}).catch(e=>{if(e!==rollback) throw e;});
  }
  stage="independent destination comparison";
  const saved=await cloud.$transaction(snapshot,{isolationLevel:"RepeatableRead"});
  check(isDeepStrictEqual(mode==="check"?{users:[],history:[]}:data,saved));
  check(await cloud.session.count()===0 && await cloud.emailChallenge.count()===0 && await cloud.authLimit.count()===0);
  console.log(mode,"passed",{users:saved.users.length,history:saved.history.length,
    verified:saved.users.filter(u=>u.verifiedAt).length,passwords:saved.users.filter(u=>u.passwordHash).length,
    google:saved.users.filter(u=>u.googleId).length});
} catch(error){
  console.error("Stopped during",stage,/^P\d{4}$/.test(error.code)?error.code:"");
  process.exitCode=1;
} finally {await Promise.all([local.$disconnect(),cloud.$disconnect()]);}
