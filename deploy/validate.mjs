import {existsSync} from "node:fs";
import {isIP} from "node:net";

function required(key){
  const value=process.env[key]?.trim();
  if(!value) throw Error("Missing production setting "+key);
  return value;
}
function parse(key){
  const raw=required(key);
  try{return new URL(raw);}catch{throw Error("Invalid production setting "+key);}
}
const site=parse("APP_URL");
if(site.protocol!=="https:" || !site.hostname.includes(".") || site.hostname.endsWith(".localhost") ||
   isIP(site.hostname) || site.origin!==process.env.APP_URL || process.env.GOOGLE_EXTRA_ORIGIN)
  throw Error("Set one public HTTPS origin without a trailing slash and remove development origins");
const db=parse("POSTGRES_URL");
if(db.protocol!=="postgresql:" || db.host!=="aws-0-ap-south-1.pooler.supabase.com:5432" ||
   db.pathname!=="/postgres" || db.username!=="criccore_app.wwyylyxqnxgvibviozac" ||
   !db.password || db.search!=="?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt" ||
   !existsSync("prisma/supabase-ca.crt") || process.env.POSTGRES_MIGRATION_URL ||
   process.env.NODE_TLS_REJECT_UNAUTHORIZED==="0")
  throw Error("Expected the restricted Mumbai runtime connection with certificate verification");
const media=parse("CLOUDINARY_URL");
if(media.protocol!=="cloudinary:"||!media.username||!media.hostname||!media.password||/^[*•●]+$/.test(media.password))
  throw Error("Invalid Cloudinary configuration");
for(const key of ["RESEND_API_KEY","RESEND_FROM","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET"]) required(key);
if(required("AUTH_CODE_SECRET").length<32) throw Error("Use a separate random production code secret of at least 32 characters");
