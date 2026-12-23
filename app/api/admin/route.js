import { z } from "zod";
import { database } from "@/lib/db";
import { AccountError, sessionHash, limit } from "@/lib/session";
import { issue, redeem } from "@/lib/codes";
import { catalog, plan } from "@/lib/adminDeletion";
import { notify } from "@/lib/live";

const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error,status)=>reply({error},status);
const kind=z.enum(["match","series","tournament"]);
const id=z.number().int().positive().max(2147483647);
const target=z.object({kind,id});
const version=z.string().regex(/^[a-f0-9]{64}$/);
const schema=z.discriminatedUnion("action",[
  target.extend({action:z.literal("preview")}),
  target.extend({action:z.literal("send"),version}),
  target.extend({action:z.literal("delete"),version,confirm:z.literal("DELETE"),code:z.string().regex(/^\d{6}$/)}),
]);
async function admin(db,tokenHash) {
  const configured=process.env.ADMIN_USER_ID;
  if (!/^[1-9]\d{0,9}$/.test(configured??"")) return null;
  const session=await db.session.findUnique({where:{tokenHash},select:{
    createdAt:true,expiresAt:true,user:{select:{id:true,verifiedAt:true,email:true}}}});
  if (!session?.user.verifiedAt || String(session.user.id)!==configured || session.expiresAt<=new Date()) return null;
  return {...session.user,fresh:Date.now()-session.createdAt.getTime()<15*60000};
}

export async function GET(request) {
  const db=database();
  const user=await admin(db,await sessionHash());
  const params=request.nextUrl.searchParams;
  if (params.has("status")) return reply({admin:!!user});
  if (!user) return fail("Administrator access required.",403);
  const type=kind.safeParse(params.get("kind"));
  const cursor=params.has("before") ? Number(params.get("before")) : undefined;
  if (!type.success || !id.optional().safeParse(cursor).success) return fail("Invalid list.",400);
  return reply(await catalog(db,type.data,cursor));
}

export async function POST(request) {
  const origin=request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host!==request.headers.get("host") ||
      !request.headers.get("content-type")?.startsWith("application/json")) return fail("Invalid request.",403);
  const token=await sessionHash(),db=database();
  const user=await admin(db,token);
  if (!user) return fail("Administrator access required.",403);
  const parsed=schema.safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return fail("Check the selection, six-digit code and DELETE confirmation.",400);
  const data=parsed.data;
  try {
    if (data.action==="delete") await limit("admin-delete:"+user.id,12,600);
    const result=await db.$transaction(async tx=>{
      const current=await admin(tx,token);
      if (!current || current.email!==user.email) throw new AccountError("Sign in again.",403);
      if (!current.fresh) throw new AccountError("Sign out and sign in again. Deletion requires a login within the last 15 minutes.",403);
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
    if (result.error) throw result.error;
    if (result.preview) return reply(result);
    if (result.scope) {
      await issue("adminDelete",user.email,user.id,true,result.scope);
      return reply({sent:true});
    }
    notify(result.ownerId);
    return reply({deleted:true});
  } catch (error) {
    if (error instanceof AccountError) return fail(error.message,error.status);
    return fail("Could not confirm this operation. Refresh and review the records.",409);
  }
}
