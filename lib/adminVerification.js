import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { digest, sessionCookie } from "./session";

export const verificationWindow = 15*60;
const key=sessionCookie+"-verified";
const secret=()=>new TextEncoder().encode(process.env.AUTH_CODE_SECRET);
const subject=user=>digest(JSON.stringify([user.id,user.email,user.tokenHash]));
const audience="criccore-admin";

export async function verified(user) {
  if (!process.env.AUTH_CODE_SECRET || process.env.AUTH_CODE_SECRET.length<32) return false;
  const token=(await cookies()).get(key)?.value;
  if (!token) return false;
  try {
    await jwtVerify(token,secret(),{algorithms:["HS256"],audience,subject:subject(user),
      requiredClaims:["exp","iat"],maxTokenAge:verificationWindow});
    return true;
  } catch {return false;}
}

export async function renew(user,host) {
  const token=await new SignJWT({}).setProtectedHeader({alg:"HS256"})
    .setAudience(audience).setSubject(subject(user)).setIssuedAt()
    .setExpirationTime(Math.floor(Date.now()/1000)+verificationWindow).sign(secret());
  (await cookies()).set(key,token,{httpOnly:true,sameSite:"strict",path:"/api/admin",
    secure:! /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host),maxAge:verificationWindow});
}
