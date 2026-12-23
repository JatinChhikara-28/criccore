import {randomUUID} from "node:crypto";
import {v2 as cloudinary} from "cloudinary";

const prefix="criccore/avatars/";
export function avatarSource(record) {
  if(record.avatarPublicId?.startsWith(prefix)) return "/api/avatar?id="+record.avatarPublicId.slice(prefix.length);
  return record.avatar ? "data:image/webp;base64,"+Buffer.from(record.avatar).toString("base64") : null;
}

function credentials(){
  const url=new URL(process.env.CLOUDINARY_URL);
  if(url.protocol!=="cloudinary:" || !url.username || !url.password || !/^[a-z0-9_-]+$/i.test(url.hostname))
    throw Error("Invalid Cloudinary configuration");
  return {cloud_name:url.hostname,api_key:decodeURIComponent(url.username),api_secret:decodeURIComponent(url.password)};
}

async function request(action,fields,bytes){
  const {cloud_name,api_key,api_secret}=credentials();
  const params={...fields,type:"authenticated",timestamp:String(Math.floor(Date.now()/1000))};
  const signature=cloudinary.utils.api_sign_request(params,api_secret,"sha256");
  const body=new FormData();
  for(const [key,value] of Object.entries({...params,api_key,signature})) body.set(key,value);
  if(bytes) body.set("file",new Blob([bytes],{type:"image/webp"}),"avatar.webp");
  const response=await fetch("https://api.cloudinary.com/v1_1/"+cloud_name+"/image/"+action,
    {method:"POST",body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw Error("Photo storage unavailable");
  return response.json();
}

export async function uploadPhoto(bytes){
  const publicId=prefix+randomUUID();
  const result=await request("upload",{public_id:publicId,overwrite:"false"},bytes);
  if(result.public_id!==publicId || result.type!=="authenticated" ||
     !result.secure_url?.startsWith("https://res.cloudinary.com/"+credentials().cloud_name+"/image/authenticated/"))
    throw Error("Unexpected photo response");
  return {avatar:null,avatarPublicId:publicId,avatarUrl:result.secure_url};
}

export async function destroyPhoto(publicId){
  if(!publicId?.startsWith(prefix)) return;
  for(let attempt=0;attempt<2;attempt++){
    try {
      const {result}=await request("destroy",{public_id:publicId,invalidate:"true"});
      if(["ok","not found"].includes(result)) return;
    } catch { /* Never log API responses or credentials. */ }
  }
  console.warn("Cloudinary photo cleanup needs attention",publicId);
}

export async function readPhoto(publicId){
  const url=cloudinary.url(publicId,{...credentials(),secure:true,sign_url:true,
    type:"authenticated",resource_type:"image",format:"webp",force_version:false});
  if(new URL(url).origin!=="https://res.cloudinary.com") throw Error("Unexpected image host");
  return fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
}

export async function authorizedPhoto(db,userId,id){
  const avatarPublicId=prefix+id;
  const select={id:true};
  const allowed=await db.user.findFirst({where:{id:userId,avatarPublicId},select}) ||
    await db.player.findFirst({where:{ownerId:userId,avatarPublicId},select});
  return allowed ? readPhoto(avatarPublicId) : null;
}
