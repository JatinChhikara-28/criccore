import { NextResponse } from "next/server";
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { database } from "@/lib/db";
import { currentUser, sessionHash, startSession, requirePassword, limit, AccountError } from "@/lib/session";
import { z } from "zod";

const keys=createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const random=()=>randomBytes(32).toString("base64url");
const cookie="criccore-google";
const sign=body=>createHmac("sha256",process.env.GOOGLE_CLIENT_SECRET).update(body).digest();
function config(request) {
  const {APP_URL,GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET}=process.env;
  if(!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !URL.canParse(APP_URL)) return null;
  const origins=[new URL(APP_URL)];
  const extra=process.env.GOOGLE_EXTRA_ORIGIN;
  if(extra && URL.canParse(extra) && new URL(extra).protocol==="https:") origins.push(new URL(extra));
  const url=origins.find(item=>item.host===request.headers.get("host"));
  if(!url || !(url.protocol==="https:" || (url.protocol==="http:" && ["localhost","127.0.0.1"].includes(url.hostname)))) return null;
  return {origin:url.origin,client_id:GOOGLE_CLIENT_ID,client_secret:GOOGLE_CLIENT_SECRET,redirect_uri:url.origin+"/api/google"};
}

export async function POST(request){
  const cfg=config(request);
  if(!cfg || request.headers.get("origin")!==cfg.origin)
    return Response.json({error:"Open the configured CricCore address to use Google sign-in."},{status:400});
  try {
    await limit("google-start",120);
    const form=await request.json();
    const user=await currentUser();
    if(user){
      if(!form.link) throw new AccountError("Sign out before switching accounts.");
      await limit("sensitive:"+user.id,8);
      const account=await database().user.findUnique({where:{id:user.id}});
      await requirePassword(account,z.string().min(10).max(128).parse(form.password));
    } else if(form.link) throw new AccountError("Sign in first.");
    const state=random(),nonce=random(),verifier=random();
    const query=new URLSearchParams({client_id:cfg.client_id,redirect_uri:cfg.redirect_uri,state,nonce,
      scope:"openid email",response_type:"code",prompt:"select_account",code_challenge_method:"S256",
      code_challenge:createHash("sha256").update(verifier).digest("base64url")});
    const res=NextResponse.json({url:"https://accounts.google.com/o/oauth2/v2/auth?"+query});
    const body=Buffer.from(JSON.stringify({state,nonce,verifier,origin:cfg.origin,session:await sessionHash(),link:user?.id??null,expires:Date.now()+600000})).toString("base64url");
    res.cookies.set(cookie,body+"."+sign(body).toString("base64url"),
      {httpOnly:true,secure:cfg.origin.startsWith("https:"),sameSite:"lax",path:"/api/google",maxAge:600});
    return res;
  } catch(e){
    return Response.json({error:e instanceof AccountError?e.message:"Check your credentials."},{status:e instanceof AccountError?e.status:400});
  }
}

export async function GET(request){
  const cfg=config(request);
  if(!cfg) return new Response("Google sign-in is not configured.",{status:503});
  function done(status) {
    const response=NextResponse.redirect(cfg.origin+"/library?google="+status,303);
    response.cookies.set(cookie,"",{path:"/api/google",maxAge:0});
    response.headers.set("Referrer-Policy","no-referrer");
    response.headers.set("Cache-Control","no-store");
    return response;
  }
  let stage="session";
  try {
    const [body,signature]=(request.cookies.get(cookie)?.value??"").split(".");
    if(!signature || signature.length!==43 || !timingSafeEqual(sign(body),Buffer.from(signature,"base64url"))) return done("session");
    const flow=JSON.parse(Buffer.from(body,"base64url").toString());
    const params=request.nextUrl.searchParams;
    if(flow.expires<=Date.now() || flow.origin!==cfg.origin || flow.state!==params.get("state") || flow.session!==await sessionHash()) return done("session");
    if(params.get("error")==="access_denied") return done("denied");
    const code=request.nextUrl.searchParams.get("code");
    if(!code || params.has("error")) return done("provider");
    stage="provider";
    const tokens=await fetch("https://oauth2.googleapis.com/token",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({code,client_id:cfg.client_id,client_secret:cfg.client_secret,redirect_uri:cfg.redirect_uri,
        grant_type:"authorization_code",code_verifier:flow.verifier})});
    if(!tokens.ok) {
      const {error}=await tokens.json().catch(()=>({}));
      if(error==="invalid_client" || error==="unauthorized_client" || error==="redirect_uri_mismatch") return done("configuration");
      return done(error==="invalid_grant"?"expired":"provider");
    }
    stage="identity";
    const {payload}=await jwtVerify((await tokens.json()).id_token,keys,{
      issuer:["https://accounts.google.com","accounts.google.com"],audience:cfg.client_id,algorithms:["RS256"],
      requiredClaims:["exp","iat","sub","nonce"],maxTokenAge:"10m"
    });
    if(payload.nonce!==flow.nonce || payload.email_verified!==true || (payload.azp && payload.azp!==cfg.client_id)) return done("identity");
    const email=z.string().toLowerCase().max(254).email().parse(payload.email);
    const googleId=z.string().min(1).max(255).parse(payload.sub);
    stage="account";
    const db=database();
    let account=await db.user.findUnique({where:{googleId}});
    if(flow.link){
      const user=await currentUser();
      if(!user || user.id!==flow.link || user.email!==email || account) return done("mismatch");
      const result=await db.user.updateMany({where:{id:user.id,email,googleId:null,verifiedAt:{not:null},
        sessions:{some:{tokenHash:flow.session,expiresAt:{gt:new Date()}}}},data:{googleId}});
      return done(result.count?"linked":"failed");
    }
    if(!account){
      if(await db.user.findUnique({where:{email}})) return done("existing");
      if(!email.endsWith("@gmail.com") && !payload.hd) return done("verify");
      account=await db.user.create({data:{googleId,email,verifiedAt:new Date()}});
    }
    if(account.email!==email) return done("mismatch");
    await startSession(account,"Google");
    return done("signed-in");
  } catch(e) {
    const reason=e?.code || e?.cause?.code || e?.name;
    const safe=["ERR_JWKS_TIMEOUT","ERR_JWT_CLAIM_VALIDATION_FAILED","ERR_JWT_EXPIRED","ERR_JWKS_NO_MATCHING_KEY","TimeoutError","ENOTFOUND","ECONNRESET","ETIMEDOUT","UND_ERR_CONNECT_TIMEOUT"];
    console.warn("Google callback",stage,safe.includes(reason)?reason:"unexpected error");
    return done(stage==="identity" && (e instanceof TypeError || reason==="ERR_JWKS_TIMEOUT")?"provider":stage);
  }
}
