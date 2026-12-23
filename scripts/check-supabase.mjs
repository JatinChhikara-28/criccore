// Opt-in live integration check for the CricCore project. Never part of npm test.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {parseEnv} from "node:util";
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {performance} from "node:perf_hooks";
import {createServer} from "node:net";
import {chromium,expect} from "@playwright/test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../generated/pg-client/index.js";
import {blank} from "../lib/scoring.mjs";
import {removeAccount} from "../lib/removeAccount.js";

if(process.argv[2]!=="--temporary-scorer") throw Error("Explicit temporary scorer flag required");
const url=new URL(parseEnv(readFileSync(join(process.env.LOCALAPPDATA,"CricCore","postgres17","supabase.env"),"utf8")).POSTGRES_URL);
if(url.protocol!=="postgresql:" || url.host!=="aws-0-ap-south-1.pooler.supabase.com:5432" ||
   url.username!=="criccore_app.wwyylyxqnxgvibviozac" || url.pathname!=="/postgres" ||
   url.search!=="?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt") throw Error("Wrong destination");
const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href,max:1,pipeline:true},{schema:"criccore"})});
const host="127.0.0.1",port=3456,base="http://"+host+":"+port;
const probe=createServer();
await new Promise((ok,fail)=>probe.once("error",fail).listen(port,host,()=>probe.close(ok)));
const email="check-"+randomUUID()+"@example.invalid",password=randomUUID();
const server=spawn(process.execPath,["--require","./scripts/test-providers.cjs","node_modules/next/dist/bin/next","start","-H",host,"-p",String(port)],{
  stdio:["ignore","ignore","ignore","ipc"],windowsHide:true,env:{...process.env,
    APP_URL:base,POSTGRES_URL:url.href,GOOGLE_EXTRA_ORIGIN:"",GOOGLE_CLIENT_ID:"",GOOGLE_CLIENT_SECRET:"",
    CLOUDINARY_URL:"cloudinary://123:fixture@criccore-test",RESEND_API_KEY:"test-only",
    RESEND_FROM:"test@example.invalid",AUTH_CODE_SECRET:randomUUID()}});
let code,browser,stage="start",ownerId;
server.on("message",m=>{if(m.email===email) code=m.code;});
const time=async(name,fn)=>{
  stage=name;
  const start=performance.now(),result=await fn();
  console.log(name,Math.round(performance.now()-start),"ms");
  return result;
};
const guard=value=>{if(!value)throw Error("Check failed");};
const abort=new AbortController();
try {
  await expect.poll(()=>fetch(base).then(r=>r.status).catch(()=>0),{timeout:45000}).toBe(200);
  guard(server.exitCode===null);
  browser=await chromium.launch({channel:"msedge"});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const resp=await page.goto(base,{waitUntil:"load"});
  const headers=resp.headers();
  console.log("Response headers",["content-security-policy","x-content-type-options","x-frame-options","referrer-policy","permissions-policy"].filter(k=>headers[k]));
  await page.evaluate(()=>document.fonts.ready);
  console.log("Mobile home",await page.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0];
    const js=performance.getEntriesByType("resource").filter(e=>e.name.includes(".js"));
    return {ttfbMs:Math.round(nav.responseStart),loadMs:Math.round(nav.loadEventEnd),
      scriptKiB:Math.round(js.reduce((a,e)=>a+e.transferSize,0)/1024),width:document.documentElement.scrollWidth};
  }));
  const api=page.request,origin={Origin:base};
  const signup={action:"register",email,password};
  const form=data=>api.post(base+"/api/library",{headers:origin,form:data});
  const post=(path,data)=>api.post(base+"/api/"+path,{headers:origin,data});
  guard((await (await time("Mock code issue",()=>form(signup))).json()).challenge);
  await expect.poll(()=>Boolean(code),{timeout:12000}).toBe(true);
  const created=await time("Register",()=>form({...signup,code}));
  guard(created.ok());
  const account=await db.user.findUnique({where:{email},select:{id:true}});
  ownerId=account?.id;
  guard(ownerId && (await created.json()).user.id===ownerId);
  const cookie=(await page.context().cookies()).find(c=>c.name==="criccore-session");
  guard(cookie?.httpOnly && cookie.sameSite==="Lax");
  const fixture={sides:[["Stars",["Alex","Chris","Dylan"]],["Rangers",["Jordan","Quinn"]]].map(([name,names])=>({name,names,teamId:null,ids:[]})),
    format:"CUSTOM",overs:8,ballsPerOver:5,widePenalty:2,noBallPenalty:3,freeHit:false,lastMan:true,bowlerLimit:4,tossSide:2,decision:"BOWL",virtualToss:false};
  const createdMatch=await time("Create match",()=>post("matches",fixture));
  guard(createdMatch.status()===201);
  const {id,teams:[a,b]}=await createdMatch.json();
  const share=action=>post("share",{action,matchId:id});
  const {token}=await (await time("Share",()=>share("create"))).json();
  guard(token);
  let reader,buffer="";
  const nextEvent=async()=>{
    while(true){
      const end=buffer.indexOf("\n\n");
      if(end>=0){
        const line=buffer.slice(0,end);
        buffer=buffer.slice(end+2);
        if(line.startsWith("data: ")) return JSON.parse(line.slice(6));
        continue;
      }
      const chunk=await reader.read();
      guard(!chunk.done);
      buffer+=chunk.value;
    }
  };
  await time("Spectator first event",async()=>{
    const response=await fetch(base+"/api/live",{headers:{Authorization:"Bearer "+token},
      signal:AbortSignal.any([abort.signal,AbortSignal.timeout(90000)])});
    guard(response.ok && response.headers.get("content-type").includes("event-stream"));
    reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    guard((await nextEvent()).match.revision===0);
  });
  const ball={...blank,innings:1,striker:a.players[0].playerId,partner:a.players[1].playerId,bowler:b.players[0].playerId,runs:0};
  for(let revision=0;revision<3;revision++){
    const save=await time("Save ball "+(revision+1),()=>post("score",{id,revision,command:{type:"add",ball}}));
    guard(save.ok());
    guard((await time("Spectator follow-up",nextEvent)).match.revision===revision+1);
  }
  for(let i=0;i<3;i++){
    const archive=await time("Match history",()=>api.get(base+"/api/matches"));
    guard(archive.ok() && archive.headers()["cache-control"].includes("no-store") &&
      (await archive.json()).matches.length===1);
  }
  await time("Revoke and close stream",async()=>{
    guard((await share("revoke")).ok());
    guard((await nextEvent()).closed);
  });
  const removed=await time("Delete temporary scorer",()=>post("account",{action:"remove",password,confirm:"DELETE"}));
  guard(removed.ok());
  console.log("Cloud integration passed");
} catch {console.error("Failed during",stage);process.exitCode=1;}
finally {
  abort.abort();
  server.kill();
  await browser?.close();
  try{
    const left=await db.user.findUnique({where:{email},select:{id:true}});
    if(left && (!ownerId||left.id===ownerId)) await db.$transaction(tx=>removeAccount(tx,left.id),{timeout:30000});
    guard(!(await db.user.count({where:{email}})));
    console.log("Temporary scorer removed");
  }catch{console.error("Check temporary scorer cleanup");process.exitCode=1;}
  await db.$disconnect();
}
