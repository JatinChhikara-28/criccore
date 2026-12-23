import { randomBytes } from "node:crypto";
import { database } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { digest, notify } from "@/lib/live";

const reply = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return reply({error:"Invalid origin."},403);
  const user = await currentUser();
  if (!user) return reply({error:"Please sign in again."},401);
  const {matchId,action,token} = await request.json().catch(() => null) ?? {};
  if (!Number.isSafeInteger(matchId) || matchId <= 0 || !["status","create","revoke"].includes(action))
    return reply({error:"Invalid request."},400);
  const ownerId = user.id;
  const where = {ownerId,matchId,revokedAt:null};
  const db = database();
  const result = await db.$transaction(async tx => {
    // Serialize link rotation per fixture, including requests from different tabs.
    const rows = await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} AND "ownerId" = ${ownerId} FOR UPDATE`;
    if (!rows.length) return null;
    if (action === "status") {
      const link = await tx.shareLink.findFirst({where:{...where,OR:[{expiresAt:null},{expiresAt:{gt:new Date()}}]}});
      return {active:!!link,known:!!link && typeof token === "string" && digest(token) === link.tokenHash};
    }
    await tx.shareLink.updateMany({where,data:{revokedAt:new Date()}});
    if (action === "revoke") return {active:false};
    const secret = randomBytes(32).toString("base64url");
    await tx.shareLink.create({data:{ownerId,matchId,tokenHash:digest(secret)}});
    return {active:true,token:secret};
  });
  if (!result) return reply({error:"Match unavailable."},404);
  if (action !== "status") notify(ownerId);
  return reply(result);
}
