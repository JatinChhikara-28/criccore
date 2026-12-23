import { database } from "@/lib/db";
import { sessionCookie } from "@/lib/session";
import { standings } from "@/lib/ratings.mjs";
import { digest, stream, sharedRead } from "@/lib/live";
import { history, replay, overs } from "@/lib/scoring.mjs";

export const maxDuration = 300;
const closed = {data:{closed:true}};
const forbidden = () => new Response(null,{status:403});
const teamSelect = {side:true,name:true,teamId:true,players:{select:{name:true,playerId:true}}};
const scoreboard = {
  overs:true,superOver:true,ballsPerOver:true,widePenalty:true,noBallPenalty:true,freeHit:true,lastMan:true,
  bowlerLimit:true,tossSide:true,decision:true,revision:true,status:true,
  teams:{orderBy:{side:"asc"},select:teamSelect},
  changes:{orderBy:{revision:"asc"},select:{command:true}},
};

async function watch(request,token) {
  if (!/^[\w-]{43}$/.test(token)) return forbidden();
  const db = database();
  const tokenHash = digest(token);
  const access = async () => (await db.$queryRaw`
    SELECT s."ownerId",s."matchId",m.revision FROM "ShareLink" s
    JOIN "Match" m ON m.id=s."matchId" AND m."ownerId"=s."ownerId"
    WHERE s."tokenHash"=${tokenHash} AND s."revokedAt" IS NULL
      AND (s."expiresAt" IS NULL OR s."expiresAt">CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`)[0];
  const link = await access();
  if (!link) return forbidden();
  return stream(request,link.ownerId,previous => sharedRead(tokenHash+":"+previous,async()=>{
    const current = await access();
    if (!current) return closed;
    if (current.revision === previous) return;
    const row = await db.match.findFirst({where:{id:link.matchId,ownerId:link.ownerId},select:scoreboard});
    if (!row || !(await access())) return closed;
    const {changes,...match} = row;
    const {balls,awards} = history(changes.map(c => c.command));
    // Only the current innings data is exposed. No commands, sessions or profile photos.
    const state = replay(match,balls);
    if (match.status === "ABANDONED") state.result = "Match abandoned";
    return {version:row.revision,data:{match,state,awards}};
  }));
}

function summarizeMatch(match) {
  const {balls}=history(match.changes.map(c=>c.command));
  const {cards,stats,active}=replay(match,balls);
  const {number,batting,fielding,total,wickets,legal,target}=active;
  const teams=match.teams.map(team=>{
    const card=cards.find(c=>c.batting.teamId===team.teamId);
    return {name:team.name,score:card ? card.total+"/"+card.wickets : "—"};
  });
  const fixture={teams,batting:batting.name,fielding:fielding.name,number,total,wickets,target,
    overs:overs(legal,match.ballsPerOver),limit:match.overs,
    remaining:(number>2?1:match.overs)*match.ballsPerOver-legal};
  return {revision:match.revision,fixture,stats:balls.length?Object.values(stats):[],
    runs:cards.slice(0,2).reduce((sum,c)=>sum+c.total,0)};
}

// Retain only compact scores for this authenticated stream, never event logs.
async function overview(db,ownerId,cache) {
  const where = {ownerId};
  const [matches,players,competitions,updates]=await db.$transaction(async tx=>{
    const matches=await tx.match.findMany({where,orderBy:[{scheduledAt:"desc"},{id:"desc"}],select:{
      id:true,revision:true,status:true,scheduledAt:true,result:true,competition:{select:{name:true,format:true}},
    }});
    const ids=matches.filter(m=>cache.get(m.id)?.revision!==m.revision).map(m=>m.id);
    return [matches,await tx.player.findMany({where,select:{id:true,name:true}}),
      await tx.competition.findMany({where,select:{format:true}}),
      ids.length ? await tx.match.findMany({where:{ownerId,id:{in:ids}},select:{id:true,...scoreboard}}) : []];
  },{timeout:30000});
  for(const match of updates) cache.set(match.id,summarizeMatch(match));
  const people = new Map(players.map(p => [p.id,{...p,records:[],rankings:[]}]));
  const careers = new Map();
  let runs = 0;
  const fixtures = matches.map(match => {
    const summary=cache.get(match.id);
    runs+=summary.runs;
    for (const p of summary.stats) {
        if(match.status==="FINISHED") {
          if(!careers.has(p.playerId)) careers.set(p.playerId,{playerId:p.playerId,name:people.get(p.playerId).name,history:[]});
          careers.get(p.playerId).history.push({...p,matchId:match.id,date:match.scheduledAt.toISOString()});
        }
        people.get(p.playerId)?.records.push({runs:p.runs,wickets:p.wickets,catches:p.catches,
          runOuts:p.runOuts,batted:p.batted,bowled:!!p.bowled});
    }
    return {...summary.fixture,id:match.id,status:match.status,scheduledAt:match.scheduledAt,result:match.result,
      type:!match.competition ? "Match" : match.competition.format === "SERIES" ? "Series" : "Tournament",
      event:match.competition?.name ?? "Match"};
  });
  for (const [role,discipline] of Object.entries({Batter:"BATTING",Bowler:"BOWLING","All-rounder":"ALL_ROUNDER",Fielder:"FIELDING"})) {
    for (const p of standings([...careers.values()],role)) {
      people.get(p.playerId).rankings.push({discipline,score:p.score,rank:p.rank});
    }
  }
  const series = competitions.filter(c => c.format === "SERIES").length;
  return {fixtures,people:[...people.values()],counts:[matches.length,series,competitions.length-series,players.length,runs]};
}

export async function GET(request) {
  const auth = request.headers.get("authorization");
  if (auth) return watch(request,auth.replace(/^Bearer /,""));
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return forbidden();
  const db = database();
  const tokenHash = digest(token);
  const session = () => db.session.findFirst({where:{tokenHash,expiresAt:{gt:new Date()}},select:{userId:true}});
  const account = await session();
  if (!account) return forbidden();
  const ownerId = account.userId;
  const ratings=request.nextUrl.searchParams.has("ratings");
  const summaries=new Map();
  return stream(request,ownerId,async previous => {
    const [summary]=await db.$queryRaw`
      SELECT (SELECT count(*) FROM "Match" m WHERE m."ownerId"=s."userId"
        AND (NOT ${ratings} OR m.status='FINISHED')) AS matches,
        (SELECT COALESCE(sum(m.revision),0) FROM "Match" m WHERE m."ownerId"=s."userId"
        AND (NOT ${ratings} OR m.status='FINISHED')) AS revisions,
        CASE WHEN NOT ${ratings} THEN (SELECT count(*) FROM "Player" p WHERE p."ownerId"=s."userId") END AS players,
        CASE WHEN NOT ${ratings} THEN (SELECT count(*) FROM "Competition" c WHERE c."ownerId"=s."userId") END AS competitions
      FROM "Session" s WHERE s."tokenHash"=${tokenHash} AND s."userId"=${ownerId}
        AND s."expiresAt">CURRENT_TIMESTAMP AT TIME ZONE 'UTC'`;
    if(!summary) return closed;
    const version=[ownerId,summary.matches,summary.revisions,summary.players,summary.competitions].join("-");
    if(version===previous) return;
    if(ratings) {
      return {version,data:{version}};
    }
    const data = await overview(db,ownerId,summaries);
    if (!await session()) return closed;
    return {version,data};
  });
}
