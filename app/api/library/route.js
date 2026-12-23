import sharp from "sharp";
import { z } from "zod";
import { database } from "@/lib/db";
import { roles } from "@/lib/roles";
import { AccountError, currentUser, logout, limit, requirePassword, passwordHash, startSession } from "@/lib/session";
import { issue, redeem } from "@/lib/codes";
import { after } from "next/server";
import { avatarSource, destroyPhoto, uploadPhoto } from "@/lib/avatars.mjs";
const google=()=>!!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.APP_URL);

const name = z.string().trim().min(1).max(80);
const id = z.coerce.number().int().positive().max(2147483647);
const credentials = z.object({
  email:z.string().trim().toLowerCase().max(254).email(),
  password:z.string().min(10).max(128),
});
const reply = (data, status = 200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (error,status = 400) => reply({error},status);

async function saveWithPhoto(model,where,data,form,ownerId) {
  const file=form.get("avatar");
  const save=()=>where ? model.update({where,data}) : model.create({data:{...data,ownerId}});
  if(!file?.size && !form.has("remove")) return save();
  const previous=where ? await model.findUniqueOrThrow({where,select:{avatarPublicId:true}}) : null;
  if(previous) where={...where,avatarPublicId:previous.avatarPublicId};
  Object.assign(data,{avatar:null,avatarUrl:null,avatarPublicId:null});
  if(file?.size) {
    let bytes;
    try { bytes=await photo(file); }
    catch {throw new AccountError("Choose a JPG, PNG or WebP up to 2 MB and 20 megapixels.");}
    if(process.env.CLOUDINARY_URL) {
      await limit("photo:"+ownerId,20);
      try {Object.assign(data,await uploadPhoto(bytes));}
      catch {throw new AccountError("Photo storage is unavailable. Please try again.",503);}
    } else data.avatar=bytes;
  }
  try {await save();}
  catch(error){
    if(data.avatarPublicId) after(()=>destroyPhoto(data.avatarPublicId));
    throw error;
  }
  if(previous?.avatarPublicId) after(()=>destroyPhoto(previous.avatarPublicId));
}

async function library(user) {
  if (!user) return reply({user:null,google:google()});
  const db = database();
  const where = {ownerId:user.id};
  const orderBy = [{name:"asc"},{id:"asc"}];
  const [teams,players] = await db.$transaction([
    db.team.findMany({where,orderBy,select:{id:true,name:true,roster:{select:{playerId:true}}}}),
    db.player.findMany({where,orderBy,select:{id:true,name:true,role:true,avatar:true,avatarPublicId:true}}),
  ]);
  const profile=await db.user.findUniqueOrThrow({where:{id:user.id}});
  return reply({user:{id:user.id,email:user.email,displayName:profile.displayName,verified:!!profile.verifiedAt,
    linked:!!profile.googleId,hasPassword:!!profile.passwordHash,
    avatar:avatarSource(profile)},
    google:google(),teams,players:players.map(p => ({
    id:p.id,name:p.name,role:p.role,avatar:avatarSource(p),
  }))});
}

export async function GET() {
  try { return await library(await currentUser()); }
  catch { return fail("Could not load your library. Check the database connection.",503); }
}

async function photo(file) {
  if (!file?.size || file.size > 2*1024*1024) throw new Error();
  const image = sharp(Buffer.from(await file.arrayBuffer()), {limitInputPixels:20000000});
  const {format} = await image.metadata();
  if (!["jpeg","png","webp"].includes(format)) throw new Error();
  return image.rotate().resize(160,160,{fit:"cover"}).webp({quality:82}).toBuffer();
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return fail("Request origin rejected.",403);
  }
  if (Number(request.headers.get("content-length")) > 2200000) return fail("Maximum photo size is 2 MB.",413);
  try {
    const form = await request.formData();
    const action = form.get("action");
    if (action === "logout") {
      await logout();
      return reply({user:null,google:google()});
    }
    if (action === "register" || action === "login") {
      const {email,password} = credentials.parse(Object.fromEntries(form));
      await limit("auth:"+email,8);
      await limit("auth",100);
      const code=form.get("code");
      const db=database();
      let account=await db.user.findUnique({where:{email}});
      if(action==="register"){
        if(account) return fail("Unable to register this email. Try signing in.",409);
        if(!code){await issue("register",email);return reply({challenge:true});}
        await redeem("register",email,null,z.string().regex(/^\d{6}$/).parse(code));
        account=await db.user.create({data:{email,passwordHash:await passwordHash(password),verifiedAt:new Date()}});
      } else {
        await requirePassword(account,password);
        if(!account.verifiedAt){
          if(!code){await issue("verify",email,account.id);return reply({challenge:true});}
          await redeem("verify",email,account.id,z.string().regex(/^\d{6}$/).parse(code));
          await db.user.update({where:{id:account.id,email},data:{verifiedAt:new Date()}});
        }
      }
      return await library(await startSession(account,"Password"));
    }
    const user = await currentUser();
    if (!user) return fail("Sign in again to continue.",401);
    const ownerId = user.id;
    const db = database();
    if(action==="profile"){
      const data={displayName:z.string().trim().max(80).parse(form.get("displayName"))||null};
      await saveWithPhoto(db.user,{id:ownerId},data,form,ownerId);
      return await library(user);
    }
    const record = form.has("id") ? id.parse(form.get("id")) : null;
    const where = {ownerId,id:record};
    if (action === "team") {
      const teamName = name.parse(form.get("name"));
      const ids = [...new Set(form.getAll("player").map(value => id.parse(value)))];
      await db.$transaction(async tx => {
        const team = record
          ? await tx.team.update({where,data:{name:teamName}})
          : await tx.team.create({data:{ownerId,name:teamName}});
        await tx.teamPlayer.deleteMany({where:{ownerId,teamId:team.id}});
        // Composite foreign keys require both the team and player to belong to this scorer.
        if (ids.length) await tx.teamPlayer.createMany({
          data:ids.map(playerId => ({playerId,teamId:team.id,ownerId})),
        });
      });
    } else if (action === "player" || action === "bulk") {
      const role = z.enum(Object.keys(roles)).parse(form.get("role"));
      const names = action === "bulk"
        ? z.array(name).min(1).max(100).parse(String(form.get("names") ?? "").split(/[,\n]/).filter(s => s.trim()))
        : [name.parse(form.get("name"))];
      if (new Set(names.map(n => n.toLowerCase())).size !== names.length) return fail("Remove repeated names from this list.");
      const existing = await db.player.findFirst({
        where:{ownerId,name:{in:names,mode:"insensitive"},...(record && action === "player" && {id:{not:record}})},
      });
      if (existing && !(action === "player" && form.has("distinct"))) {
        return fail(existing.name + " already exists. Select the existing profile on the team, or add a namesake individually.",409);
      }
      if (action === "bulk") {
        await db.player.createMany({data:names.map(name => ({name,role,ownerId}))});
      } else {
        const data = {name:names[0],role};
        await saveWithPhoto(db.player,record?where:null,data,form,ownerId);
      }
    } else return fail("Unknown action.");
    return await library(user);
  } catch (error) {
    if(error instanceof AccountError) return fail(error.message,error.status);
    if (error instanceof z.ZodError) return fail("Check the form. Use a valid email, a 10–128 character password and names of up to 80 characters.");
    if (error.code === "P2002") return fail("That name or account is already in use.",409);
    if (["P2025","P2003"].includes(error.code) || error.meta?.driverAdapterError?.cause?.code === 1216) {
      return fail("Player or team unavailable.",404);
    }
    return fail("Could not save. Check the database connection and try again.",503);
  }
}

