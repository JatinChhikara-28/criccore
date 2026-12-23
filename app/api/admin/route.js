import { z } from "zod";
import { database } from "@/lib/db";
import { AccountError, sessionHash, limit } from "@/lib/session";
import { issue, redeem } from "@/lib/codes";
import { renew,verified,verificationWindow } from "@/lib/adminVerification";
import { plan } from "@/lib/adminDeletion";
import { actionSchema,changeRecord,listing,overview } from "@/lib/adminRecords";
import { csv,reportRows,workbook } from "@/lib/adminReports.mjs";
import { notify } from "@/lib/live";

const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error,status)=>reply({error},status);
const expired=()=>reply({error:"Verify administrator access to continue.",verificationRequired:true},403);
const kind=z.enum(["match","series","tournament"]);
const id=z.number().int().positive().max(2147483647);
const target=z.object({kind,id});
const version=z.string().regex(/^[a-f0-9]{64}$/);
const schema=z.discriminatedUnion("action",[
  z.object({action:z.literal("verificationCode")}),
  z.object({action:z.literal("verifyAccess"),code:z.string().regex(/^\d{6}$/)}),
  target.extend({action:z.literal("preview")}),
  target.extend({action:z.literal("send"),version}),
  target.extend({action:z.literal("delete"),version,confirm:z.literal("DELETE"),code:z.string().regex(/^\d{6}$/)}),
]);
async function admin(db,tokenHash) {
  const configured=process.env.ADMIN_USER_ID;
  if (!/^[1-9]\d{0,9}$/.test(configured??"")) return null;
  const session=await db.session.findUnique({where:{tokenHash},select:{
    id:true,createdAt:true,expiresAt:true,user:{select:{id:true,verifiedAt:true,email:true,suspendedAt:true}}}});
  if (!session?.user.verifiedAt || session.user.suspendedAt || String(session.user.id)!==configured || session.expiresAt<=new Date()) return null;
  const user={...session.user,sessionId:session.id,tokenHash};
  return {...user,fresh:Date.now()-session.createdAt.getTime()<verificationWindow*1000 || await verified(user)};
}

export async function GET(request) {
  const db=database();
  const user=await admin(db,await sessionHash());
  const params=request.nextUrl.searchParams;
  if (params.has("status")) return reply({admin:!!user});
  if (!user) return fail("Administrator access required.",403);
  const type=params.get("kind");
  const term=(params.get("q")??"").trim(),page=Number(params.get("page")??0),format=params.get("format");
  try {
    if (type==="overview") return reply(await overview(db));
    if (type==="roster") {
      const ownerId=id.parse(Number(params.get("owner")));
      return reply(await db.player.findMany({where:{ownerId},select:{id:true,name:true},orderBy:{name:"asc"}}));
    }
    if (![...kind.options,"user","team","player","session"].includes(type) || term.length>80 ||
        !Number.isInteger(page) || page<0 || page>100000 || (format && !["xlsx","csv"].includes(format)))
      return fail("Invalid list.",400);
    if (format && !user.fresh) return expired();
    if (format) await limit("admin-export:"+user.id,20,60);
    const result=await listing(db,type,term,format?0:page*25,format?5000:25,user);
    if (!format) return reply(result);
    if (result.more) return fail("Over 5,000 matches for this search. Narrow the report and retry.",400);
    const rows=reportRows(type,result.rows);
    return new Response(format==="csv"?csv(rows):await workbook(rows),{headers:{
      "Content-Type":format==="csv"?"text/csv; charset=utf-8":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":'attachment; filename="criccore-'+type+'.'+format+'"',
      "Cache-Control":"private, no-store",
    }});
  } catch (error) {
    if (error instanceof AccountError) return fail(error.message,error.status);
    if (error instanceof z.ZodError) return fail("Check the scorer ID.",400);
    return fail("Unable to load records. Check the database migration and try again.",503);
  }
}

export async function POST(request) {
  const origin=request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host!==request.headers.get("host") ||
      !request.headers.get("content-type")?.startsWith("application/json")) return fail("Invalid request.",403);
  const token=await sessionHash(),db=database();
  const user=await admin(db,token);
  if (!user) return fail("Administrator access required.",403);
  const parsed=z.union([schema,actionSchema]).safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return fail("Check the selection, six-digit code and DELETE confirmation.",400);
  const data=parsed.data;
  try {
    const scope="adminVerify:"+token;
    if (data.action==="verificationCode") {
      await issue("adminVerify",user.email,user.id,true,scope);
      return reply({sent:true});
    }
    if (data.action==="verifyAccess") {
      await limit("adminVerify:"+user.id,12,600);
      await redeem(scope,user.email,user.id,data.code);
      await renew(user,request.headers.get("host"));
      return reply({verified:true});
    }
    if (!user.fresh) return expired();
    if (data.action==="delete") await limit("admin-delete:"+user.id,12,600);
    const result=await db.$transaction(async tx=>{
      const current=await admin(tx,token);
      if (!current || current.email!==user.email) throw new AccountError("Sign in again.",403);
      if (!current.fresh) return {expired:true};
      if (!["preview","send","delete"].includes(data.action))
        return {ownerId:await changeRecord(tx,current,data),updated:true};
      const {preview,remove}=await plan(tx,data);
      if (data.action==="preview") return {preview};
      if (preview.version!==data.version) throw new AccountError("Records changed. Close and review again.",409);
      const scope="adminDelete:"+token+":"+preview.version;
      if (data.action==="send") return {scope};
      try {
        await redeem(scope,user.email,user.id,data.code,tx);
      } catch (error) {
        // Commit the failed attempt counter without making any record changes.
        if (error instanceof AccountError) return {error};
        throw error;
      }
      await remove();
      return {ownerId:preview.ownerId};
    },{isolationLevel:"Serializable",timeout:30000});
    if (result.expired) return expired();
    if (result.error) throw result.error;
    if (result.preview) return reply(result);
    if (result.scope) {
      await issue("adminDelete",user.email,user.id,true,result.scope);
      return reply({sent:true});
    }
    notify(result.ownerId);
    return reply(result.updated?{updated:true}:{deleted:true});
  } catch (error) {
    if (error instanceof AccountError) return fail(error.message,error.status);
    if (error.code==="P2002") return fail("That name is already used by this scorer.",409);
    return fail("Could not confirm this operation. Refresh and review the records.",409);
  }
}
