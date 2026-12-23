import { after } from "next/server";
import { z } from "zod";
import { database } from "@/lib/db";
import { AccountError, currentUser, sessionHash, passwordHash, requirePassword, limit, logout } from "@/lib/session";
import { issue, redeem, mailReady } from "@/lib/codes";
import { removeAccount } from "@/lib/removeAccount";
import { destroyPhoto } from "@/lib/avatars.mjs";
import { notify } from "@/lib/live";

const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error,status=400)=>reply({error},status);
const address=z.string().trim().toLowerCase().max(254).email();
const password=z.string().min(10).max(128);
const otp=z.string().regex(/^\d{6}$/);

export async function GET(){
  const user=await currentUser();
  if(!user) return fail("Sign in again.",401);
  const db=database(),current=await sessionHash(),userId=user.id;
  const sessions=await db.session.findMany({where:{userId,expiresAt:{gt:new Date()}},orderBy:{createdAt:"desc"}});
  const history=await db.loginEvent.findMany({where:{userId},select:{id:true,createdAt:true,method:true,device:true},orderBy:{id:"desc"},take:20});
  return reply({history,sessions:sessions.map(({id,device,createdAt,expiresAt,tokenHash})=>({
    id,device,createdAt,expiresAt,current:tokenHash===current
  }))});
}

export async function POST(request){
  const origin=request.headers.get("origin");
  if(!URL.canParse(origin)||new URL(origin).host!==request.headers.get("host")) return fail("Invalid origin.",403);
  try {
    const input=await request.json();
    const action=z.string().parse(input?.action);
    const db=database();
    if(action==="forgot" || action==="reset"){
      const email=address.parse(input.email);
      if(action==="forgot"){
        if(!mailReady()) return fail("Email delivery is not configured.",503);
        await limit("recovery:"+email,3,900);
        after(async()=>{
          const user=await db.user.findUnique({where:{email},select:{id:true}});
          try { await issue("reset",email,user?.id,!!user); }
          catch { console.warn("Recovery email unavailable or rate limited."); }
        });
        return reply({ok:true});
      }
      await limit("reset:"+email,8);
      const account=await db.user.findUnique({where:{email}});
      const chosen=password.parse(input.newPassword);
      await redeem("reset",email,account?.id??null,otp.parse(input.code));
      const hash=await passwordHash(chosen);
      await db.$transaction([
        db.user.update({where:{id:account.id,email,passwordHash:account.passwordHash},data:{passwordHash:hash,verifiedAt:new Date()}}),
        db.session.deleteMany({where:{userId:account.id}}),
        db.emailChallenge.deleteMany({where:{userId:account.id}})
      ]);
      notify(account.id);
      return reply({ok:true});
    }
    const user=await currentUser();
    if(!user) return fail("Sign in again.",401);
    const userId=user.id, tokenHash=await sessionHash();
    if(action==="revoke"){
      await db.session.deleteMany({where:{userId,id:z.string().uuid().parse(input.id),tokenHash:{not:tokenHash}}});
      notify(userId);
      return reply({ok:true});
    }
    if(action==="logoutAll"){
      await db.session.deleteMany({where:{userId}});
      await logout();
      notify(userId);
      return reply({ok:true});
    }
    await limit("sensitive:"+userId,8);
    const account=await db.user.findUniqueOrThrow({where:{id:userId}});
    if(action==="removeCode" && !account.passwordHash){
      await issue("remove",user.email,userId);
      return reply({ok:true});
    }
    if(action==="remove" && !account.passwordHash){
      await redeem("remove",user.email,userId,otp.parse(input.code));
    } else await requirePassword(account,password.parse(input.password));
    const data={};
    if(action==="emailCode" || action==="email"){
      const email=address.parse(input.email);
      await limit("change-email:"+userId,6,3600);
      if(await db.user.findUnique({where:{email},select:{id:true}})) return fail("Choose another email.");
      if(action==="emailCode"){
        await issue("email",email,userId);
        return reply({ok:true});
      }
      await redeem("email",email,userId,otp.parse(input.code));
      Object.assign(data,{email,verifiedAt:new Date(),googleId:null});
    } else if(action==="password"){
      if(input.newPassword===input.password) return fail("Choose a different password.");
      data.passwordHash=await passwordHash(password.parse(input.newPassword));
    } else if(action==="unlink") data.googleId=null;
    else if(action!=="remove" || input.confirm!=="DELETE") return fail("Confirm the requested change.");
    const photos=await db.$transaction(async tx=>{
      const [row]=await tx.$queryRaw`SELECT id,"passwordHash",email FROM "User" WHERE id=${userId} FOR UPDATE`;
      const session=await tx.session.findFirst({where:{tokenHash,userId,expiresAt:{gt:new Date()}}});
      if(!session || row?.email!==account.email || row.passwordHash!==account.passwordHash)
        throw new AccountError("Session changed. Sign in again.",401);
      if(action==="remove") return removeAccount(tx,userId);
      await tx.user.update({where:{id:userId},data});
      await tx.emailChallenge.deleteMany({where:{userId}});
      await tx.session.deleteMany({where:{userId}});
    },{timeout:30000});
    if(photos?.length) after(async()=>{for(const id of photos) await destroyPhoto(id);});
    await logout();
    notify(userId);
    return reply({ok:true});
  } catch(error){
    if(error instanceof AccountError) return fail(error.message,error.status);
    if(error instanceof z.ZodError || error instanceof SyntaxError) return fail("Check the email, six-digit code and password length (10–128 characters).");
    return fail("Unable to complete this change. Refresh and try again.",503);
  }
}
