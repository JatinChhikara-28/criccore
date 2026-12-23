import { z } from "zod";
import { database } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { notify } from "@/lib/live";
import { formats, setup, issue, battingSide } from "@/lib/matchSetup";
import { report } from "@/lib/series.mjs";
import { tournamentReport } from "@/lib/tournament.mjs";
import { Conflict, competitionInclude, tournamentPlan, advance } from "@/lib/tournamentServer";

const respond = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (error,status=400) => respond({error},status);
const id = z.number().int().positive().max(2147483647);
const score = z.number().int().min(0).max(1000);
const fixture = z.object({
  homeId:id,awayId:id,scheduledAt:z.iso.datetime(),venue:z.string().trim().max(191),
  format:z.enum(Object.keys(formats)),overs:z.number().int().positive().max(65535),
}).refine(f => f.homeId !== f.awayId && (!formats[f.format] || formats[f.format] === f.overs));
const create = z.object({
  name:z.string().trim().min(1).max(100),
  points:z.object({win:score,tie:score,loss:score,abandoned:score,nrr:z.boolean()}),
  squads:z.array(z.object({teamId:id,ids:z.array(id).min(2)})).min(2),
  fixtures:z.array(fixture).min(1).max(65535),
});
const key = z.object({competitionId:id,number:id,revision:z.number().int().nonnegative()});
function requireValid(ok,message) { if (!ok) throw new Conflict(message); }

export async function GET(request) {
  const tournament = request.nextUrl.searchParams.get("kind") === "tournament";
  const user = await currentUser();
  if (!user) return fail(tournament ? "Sign in to manage tournaments." : "Sign in to manage series.",401);
  const db = database(), ownerId = user.id;
  const [series,teams,players] = await db.$transaction([
    db.competition.findMany({where:{ownerId,format:tournament ? {not:"SERIES"} : "SERIES"},orderBy:{id:"desc"},include:competitionInclude}),
    db.team.findMany({where:{ownerId},orderBy:{name:"asc"},include:{roster:{select:{playerId:true}}}}),
    db.player.findMany({where:{ownerId},select:{id:true,name:true,role:true},orderBy:{name:"asc"}}),
  ]);
  return respond({series:series.map(tournament ? tournamentReport : report),teams,players});
}

async function createSeries(tx,ownerId,input) {
  const plan = input.action === "tournament" ? tournamentPlan(input) : null;
  const {name,points,squads,fixtures} = create.parse(plan ? {...input,fixtures:plan.fixtures} : input);
  const ids = squads.map(s => s.teamId);
  if (plan) {
    requireValid(ids.length === plan.cfg.seeds.length && ids.every(id => plan.cfg.seeds.includes(id)),"Check the tournament squads.");
    for (const a of squads) for (const b of squads) if (a !== b)
      requireValid(new Set([...a.ids,...b.ids]).size >= 4,"Every possible pairing needs at least four distinct players.");
    points.rules = plan.cfg;
  }
  const teams = await tx.team.findMany({where:{ownerId,id:{in:ids}},include:{roster:true}});
  requireValid(teams.length === ids.length,"Choose distinct teams from your library.");
  for (const s of squads) {
    const team = teams.find(t => t.id === s.teamId);
    requireValid(s.ids.length === new Set(s.ids).size && s.ids.every(id => team.roster.some(p => p.playerId === id)),
      "Choose players from each team's roster.");
  }
  for (const f of fixtures) {
    requireValid(ids.includes(f.homeId) && ids.includes(f.awayId),"Choose participating teams only.");
    const pool = squads.filter(s => [f.homeId,f.awayId].includes(s.teamId)).flatMap(s => s.ids);
    requireValid(new Set(pool).size >= 4,"Each pairing needs at least four distinct players.");
  }
  const competition = await tx.competition.create({data:{ownerId,name,points,format:plan?.format ?? "SERIES",
    overs:fixtures[0].overs,matchCount:plan?.count ?? fixtures.length,playersPerSide:Math.max(...squads.map(s => s.ids.length))}});
  const competitionId = competition.id;
  const groupIds = new Map();
  if (plan?.format === "GROUPS") {
    for (const [i,group] of plan.cfg.groups.entries()) {
      const row = await tx.tournamentGroup.create({data:{competitionId,name:"Group "+(i+1)}});
      for (const teamId of group) groupIds.set(teamId,row.id);
    }
  }
  await tx.competitionTeam.createMany({data:squads.map(s => ({competitionId,ownerId,teamId:s.teamId,squad:s.ids,groupId:groupIds.get(s.teamId)}))});
  await tx.fixture.createMany({data:(plan?.fixtures ?? fixtures).map((f,i) => ({...f,competitionId,number:i+1}))});
  return {id:competitionId};
}

async function update(tx,ownerId,input) {
  if (input.action === "advance") return advance(tx,ownerId,id.parse(input.competitionId),id.parse(input.expected));
  const {competitionId,number,revision} = key.parse(input);
  const series = await tx.competition.findFirst({where:{ownerId,id:competitionId},include:{
    teams:{include:{team:{select:{name:true}}}},
  }});
  requireValid(series,"Series unavailable.");
  const where = {competitionId,number};
  const lock = await tx.fixture.updateMany({where:{...where,revision,abandoned:false},data:{revision:{increment:1}}});
  requireValid(lock.count,"Fixture changed. Reload and try again.");
  const unique = {competitionId_number:where};
  const current = await tx.fixture.findUnique({where:unique});
  const tournament = series.format !== "SERIES";
  const match = await tx.match.findUnique({where:unique});
  const entry = id => series.teams.find(t => t.teamId === id);
  if (input.action === "abandon") {
    requireValid(!current.stage,"Knockout games require a winner. Reschedule the fixture instead.");
    if (match) {
      const changed = await tx.match.updateMany({where:{ownerId,id:match.id,revision:z.number().int().nonnegative().parse(input.matchRevision),
        status:{in:["SCHEDULED","LIVE","INTERVAL"]}},data:{status:"ABANDONED",result:"Match abandoned",
        finishedAt:new Date(),revision:{increment:1}}});
      requireValid(changed.count,"This score has changed. Reload before abandoning.");
    }
    await tx.fixture.update({where:unique,data:{abandoned:true}});
    return {id:competitionId};
  }
  requireValid(!match,"This fixture already has a saved lineup.");
  if (input.action === "edit") {
    const f = fixture.parse(input.fixture);
    requireValid(!tournament || (f.homeId === current.homeId && f.awayId === current.awayId),"Tournament pairings are fixed by the draw.");
    const a = entry(f.homeId), b = entry(f.awayId);
    requireValid(a && b && new Set([...a.squad,...b.squad]).size >= 4,"Select two squads with at least four distinct players.");
    await tx.fixture.update({where:unique,data:f});
    return {id:competitionId};
  }
  requireValid(input.action === "play","Unknown action.");
  const config = setup.parse(input);
  const problem = issue(config);
  requireValid(!problem,problem);
  const {sides,...rules} = config;
  requireValid(current.format === config.format && current.overs === config.overs,"Change the fixture format before selecting players.");
  const superOver = tournament && (current.stage > 0 || series.points.rules.superOver);
  const game = await tx.match.create({data:{ownerId,...where,...rules,tournament,superOver,scheduledAt:current.scheduledAt}});
  for (const [i,s] of sides.entries()) {
    const squad = entry(s.teamId);
    requireValid(s.teamId === [current.homeId,current.awayId][i] && s.ids.every(id => squad.squad.includes(id)),
      "Select a valid series lineup.");
    const players = await tx.player.findMany({where:{ownerId,id:{in:s.ids}},select:{id:true,name:true}});
    requireValid(players.length === s.ids.length,"Invalid players.");
    const keys = {ownerId,matchId:game.id,teamId:s.teamId};
    await tx.matchTeam.create({data:{...keys,side:i+1,name:squad.team.name}});
    await tx.matchPlayer.createMany({data:players.map(p => ({...keys,playerId:p.id,name:p.name}))});
    if (battingSide(config) === i+1)
      await tx.innings.create({data:{matchId:game.id,number:1,battingTeamId:s.teamId}});
  }
  return {id:competitionId,matchId:game.id};
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return fail("Invalid origin.",403);
  const user = await currentUser();
  if (!user) return fail("Sign in again to continue.",401);
  const body = await request.json().catch(() => null);
  if (!body) return fail("Missing series details.");
  try {
    const result = await database().$transaction(tx => ["create","tournament"].includes(body.action)
      ? createSeries(tx,user.id,body) : update(tx,user.id,body),{timeout:20000});
    notify(user.id);
    return respond(result);
  } catch (e) {
    if (e instanceof Conflict) return fail(e.message,409);
    if (e instanceof z.ZodError) return fail("Check team selections, squads, dates, points and overs.");
    return fail("Could not save. Refresh to check the fixture.",503);
  }
}
