import { cookies, headers } from "next/headers";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { database } from "./db";

const derive = promisify(scrypt);
export const digest = value => createHash("sha256").update(value).digest("hex");
export const sessionCookie = process.env.NODE_ENV==="development" ? "criccore-cloud-session" : "criccore-session";
const key = sessionCookie;
export const sessionHash = async () => digest((await cookies()).get(key)?.value || "");

export class AccountError extends Error {
  constructor(message,status=400) {super(message);this.status=status;}
}

// Fixed windows are shared across app workers and survive restarts.
export async function limit(scope,max,seconds=60) {
  const db=database(), now=Date.now(), span=seconds*1000;
  const bucket=Math.floor(now/span);
  const id=digest(scope+":"+seconds+":"+bucket);
  const expires=new Date((bucket+1)*span);
  const [{count}]=await db.$queryRaw`
    INSERT INTO "AuthLimit" ("key", expires, count) VALUES (${id}, ${expires}, 1)
    ON CONFLICT ("key") DO UPDATE SET count="AuthLimit".count+1 RETURNING count`;
  if(count===1) await db.authLimit.deleteMany({where:{expires:{lt:new Date(now)}}});
  if(count>max) throw new AccountError("Too many attempts. Try again later.",429);
}

const options={N:131072,r:8,p:1,maxmem:192*1024*1024};
export async function passwordHash(password) {
  const salt=randomBytes(16).toString("hex");
  return salt+":"+(await derive(password,salt,64,options)).toString("hex");
}
export async function requirePassword(user,password) {
  const [salt,hash]=user?.passwordHash?.split(":") ?? [randomBytes(16).toString("hex")];
  const result=await derive(password,salt,64,options);
  if(!hash || !timingSafeEqual(result,Buffer.from(hash,"hex")))
    throw new AccountError("Email or password is incorrect.",403);
}

export async function startSession(account,method) {
  const jar=await cookies();
  const token=randomBytes(32).toString("hex");
  const expiresAt=new Date(Date.now()+7*86400000);
  const h=await headers();
  const ua=h.get("user-agent")??"";
  const browser=/Edg\//.test(ua)?"Edge":/Firefox/.test(ua)?"Firefox":/Chrome/.test(ua)?"Chrome":/Safari/.test(ua)?"Safari":"Browser";
  const device=browser+" · "+(ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0]??"Unknown device");
  const userId=account.id;
  const old=await sessionHash();
  await database().$transaction(async tx=>{
    const [row]=await tx.$queryRaw`SELECT id,"passwordHash","googleId",email,"suspendedAt" FROM "User" WHERE id=${userId} FOR UPDATE`;
    if(row?.suspendedAt) throw new AccountError("Account suspended. Contact the administrator.",403);
    if(!row || row.email!==account.email || row.passwordHash!==account.passwordHash || row.googleId!==account.googleId)
      throw new AccountError("Account changed. Sign in again.",409);
    await tx.session.deleteMany({where:{OR:[{tokenHash:old},{userId,expiresAt:{lte:new Date()}}]}});
    await tx.session.create({data:{userId,device,tokenHash:digest(token),expiresAt}});
    await tx.loginEvent.create({data:{userId,method,device}});
  });
  const local=/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(h.get("host")??"");
  jar.set(key,token,{httpOnly:true,sameSite:"lax",secure:!local,path:"/",expires:expiresAt});
  return {id:userId,email:account.email};
}

export async function currentUser() {
  const token=(await cookies()).get(key)?.value;
  if(!token) return null;
  const session=await database().session.findUnique({
    where:{tokenHash:digest(token),user:{suspendedAt:null}},select:{expiresAt:true,user:{select:{email:true,id:true}}},
  });
  return session && session.expiresAt>new Date()?session.user:null;
}

export async function logout() {
  const jar=await cookies();
  if(jar.has(key)) await database().session.deleteMany({where:{tokenHash:await sessionHash()}});
  jar.delete(key);
}
