import { createHmac, randomInt } from "node:crypto";
import { database } from "./db";
import { AccountError, digest, limit } from "./session";
import { codeEmail, codeMinutes } from "./codeEmail.mjs";

export const mailReady=()=>!!(process.env.RESEND_API_KEY && process.env.RESEND_FROM && process.env.AUTH_CODE_SECRET?.length>=32);
const challenge=(purpose,email,userId)=>digest(JSON.stringify([purpose,email,userId]));
const seal=(key,code)=>createHmac("sha256",process.env.AUTH_CODE_SECRET).update(key+code).digest("hex");

export async function issue(purpose,email,userId=null,eligible=true,scope=purpose) {
  if(!mailReady()) throw new AccountError("Email delivery is not configured. See the account setup guide.",503);
  const db=database(),key=challenge(scope,email,userId);
  // Step-up and the subsequent deletion approval are separate challenges.
  await limit((purpose==="adminVerify"?"step-up:":"send:")+email,1);
  await limit("send:"+email,6,3600);
  await limit("mail",80,3600);
  await db.emailChallenge.deleteMany({where:{expires:{lt:new Date()}}});
  if(!eligible) return;
  const code=String(randomInt(1000000)).padStart(6,"0");
  const hash=seal(key,code);
  const data={userId,hash,expires:new Date(Date.now()+codeMinutes*60000),attempts:0};
  await db.emailChallenge.upsert({where:{key},create:{key,...data},update:data});
  try {
    const profile=userId ? await db.user.findUniqueOrThrow({where:{id:userId},select:{displayName:true}}) : null;
    const message=codeEmail({purpose,code,displayName:profile?.displayName,from:process.env.RESEND_FROM});
    const r=await fetch("https://api.resend.com/emails",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
      headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({...message,to:[email]})});
    if(!r.ok) throw new Error();
  } catch {
    await db.emailChallenge.deleteMany({where:{key,hash}});
    throw new AccountError("Unable to send email. Check delivery settings and try again later.",503);
  }
}

export async function redeem(purpose,email,userId,code,db=database()) {
  if(!mailReady()) throw new AccountError("Email delivery is not configured.",503);
  const key=challenge(purpose,email,userId);
  const hash=seal(key,code);
  const where={key,expires:{gt:new Date()},attempts:{lt:5}};
  // A conditional delete lets only one request use a correct code.
  const used=await db.emailChallenge.deleteMany({where:{...where,hash}});
  if(!used.count) {
    await db.emailChallenge.updateMany({where:{...where,hash:{not:hash}},data:{attempts:{increment:1}}});
    throw new AccountError("Invalid or expired code. Request a new one after five attempts.");
  }
}
