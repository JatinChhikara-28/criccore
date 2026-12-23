import {database} from "@/lib/db";
import {currentUser} from "@/lib/session";
import {authorizedPhoto} from "@/lib/avatars.mjs";
import {z} from "zod";

export async function GET(request){
  const headers={"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff"};
  const fail=status=>new Response(null,{status,headers});
  const id=z.string().uuid().safeParse(request.nextUrl.searchParams.get("id"));
  if(!id.success) return fail(404);
  try {
    const user=await currentUser();
    if(!user) return fail(401);
    const photo=await authorizedPhoto(database(),user.id,id.data);
    if(!photo) return fail(404);
    if(!photo.ok || photo.headers.get("content-type")?.split(";")[0]!=="image/webp") return fail(502);
    return new Response(photo.body,{headers:{...headers,"Content-Type":"image/webp"}});
  } catch { return fail(503); }
}
