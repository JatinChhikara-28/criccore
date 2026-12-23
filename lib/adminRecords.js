import {z} from "zod";
import {roles} from "./roles";
import {AccountError} from "./session";
import {catalog} from "./adminDeletion";

const id=z.number().int().positive().max(2147483647);
const record={id,ownerId:id,name:z.string().trim().min(1).max(80)};
export const actionSchema=z.discriminatedUnion("action",[
  z.object({action:z.literal("suspend"),id}),
  z.object({action:z.literal("reactivate"),id}),
  z.object({action:z.literal("revoke"),id:z.string().uuid(),ownerId:id}),
  z.object({action:z.literal("player"),...record,role:z.enum(Object.keys(roles))}),
  z.object({action:z.literal("team"),...record,players:z.array(id).max(5000)}),
]);

export async function changeRecord(tx,actor,data) {
  const {action,id,ownerId,name}=data;
  if (action==="suspend" || action==="reactivate") {
    if (actor.id===id) throw new AccountError("The administrator cannot be suspended.",403);
    const suspend=action==="suspend";
    const result=await tx.user.updateMany({where:{id,suspendedAt:suspend?null:{not:null}},
      data:{suspendedAt:suspend?new Date():null}});
    if (!result.count) throw new AccountError("Account changed. Refresh and try again.",409);
    if (suspend) await tx.session.deleteMany({where:{userId:id}});
    return id;
  }
  if (action==="revoke") {
    const result=await tx.session.deleteMany({where:{id,userId:ownerId,tokenHash:{not:actor.tokenHash}}});
    if (!result.count) throw new AccountError("Session unavailable or in use by you.",409);
  } else if (action==="player") {
    await tx.player.update({where:{id,ownerId},data:{name,role:data.role}});
  } else if (action==="team") {
    const ids=[...new Set(data.players)];
    if (await tx.player.count({where:{ownerId,id:{in:ids}}})!==ids.length)
      throw new AccountError("Every player must belong to this scorer.");
    await tx.team.update({where:{id,ownerId},data:{name}});
    await tx.teamPlayer.deleteMany({where:{ownerId,teamId:id}});
    if (ids.length) await tx.teamPlayer.createMany({data:ids.map(playerId=>({ownerId,teamId:id,playerId}))});
  }
  return ownerId;
}

export async function overview(db) {
  const [users,suspended,sessions,players,teams,matches,live,series,tournaments,deliveries,backups,sizes]=await db.$transaction([
    db.user.count(),db.user.count({where:{suspendedAt:{not:null}}}),
    db.session.count({where:{expiresAt:{gt:new Date()}}}),db.player.count(),db.team.count(),
    db.match.count(),db.match.count({where:{status:{in:["LIVE","INTERVAL"]}}}),
    db.competition.count({where:{format:"SERIES"}}),db.competition.count({where:{format:{not:"SERIES"}}}),
    db.delivery.count({where:{voidedAt:null,isBall:true}}),db.backupStatus.findMany(),
    db.$queryRaw`SELECT c.relname AS name, pg_total_relation_size(c.oid)::float8 AS bytes
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname=current_schema() AND c.relkind='r' AND c.relname <> '_prisma_migrations'
      ORDER BY bytes DESC, name`,
  ]);
  return {users,suspended,sessions,players,teams,matches,live,series,tournaments,deliveries,
    backups,sizes,bytes:sizes.reduce((n,t)=>n+t.bytes,0),local:["127.0.0.1","localhost","[::1]"].includes(new URL(process.env.POSTGRES_URL).hostname)};
}

export async function listing(db,kind,term,skip,limit,actor) {
  const text={contains:term,mode:"insensitive"};
  const number=/^\d+$/.test(term) && Number(term)<=2147483647?Number(term):null;
  const ids=number===null?[]:[{id:number},{ownerId:number}];
  const where=term?{OR:[...ids,{name:text}]}:{};
  const options={skip,take:limit+1,orderBy:{id:"desc"}};
  let records;
  if (kind==="user") {
    const rows=await db.user.findMany({...options,where:term?{OR:[{email:text},{displayName:text},...ids.slice(0,1)]}:{},
      select:{id:true,email:true,displayName:true,createdAt:true,verifiedAt:true,suspendedAt:true,
        _count:{select:{players:true,teams:true,matches:true,sessions:{where:{expiresAt:{gt:new Date()}}}}}}});
    records=rows.map(u=>({id:u.id,title:u.displayName||u.email,email:u.email,date:u.createdAt,
      status:u.suspendedAt?"Suspended":u.verifiedAt?"Active":"Unverified",self:u.id===actor.id,...u._count}));
  } else if (kind==="session") {
    const rows=await db.session.findMany({...options,orderBy:[{createdAt:"desc"},{id:"desc"}],
      where:{expiresAt:{gt:new Date()},...(term?{OR:[{device:text},{user:{email:text}},...(number?[{userId:number}]:[])]}:{})},
      select:{id:true,device:true,createdAt:true,expiresAt:true,userId:true,user:{select:{email:true}}}});
    records=rows.map(s=>({id:s.id,title:s.device,date:s.createdAt,expires:s.expiresAt,email:s.user.email,
      ownerId:s.userId,self:s.id===actor.sessionId,status:s.id===actor.sessionId?"This device":"Active"}));
  } else if (kind==="player") {
    records=(await db.player.findMany({...options,where,select:{id:true,name:true,ownerId:true,role:true,
      teams:{select:{team:{select:{name:true}}}}}})).map(p=>({id:p.id,title:p.name,ownerId:p.ownerId,
        status:p.role,teams:p.teams.map(t=>t.team.name).join(", ")}));
  } else if (kind==="team") {
    records=(await db.team.findMany({...options,where,select:{id:true,name:true,ownerId:true,
      roster:{select:{playerId:true,player:{select:{name:true}}}}}})).map(t=>({id:t.id,title:t.name,ownerId:t.ownerId,
        status:t.roster.length+" players",players:t.roster.map(p=>p.playerId),names:t.roster.map(p=>p.player.name).join(", ")}));
  } else return catalog(db,kind,{skip,limit,search:term?{OR:[...ids,kind==="match"?{teams:{some:{name:text}}}:{name:text}]}:{}});
  return {rows:records.slice(0,limit),more:records.length>limit};
}
