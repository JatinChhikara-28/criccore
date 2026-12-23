import { database } from "@/lib/db";
import { notify } from "@/lib/live";
import { currentUser } from "@/lib/session";
import { setup, issue, battingSide } from "@/lib/matchSetup";

const reply = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (error,status=400) => reply({error},status);
const include = {teams:{orderBy:{side:"asc"},include:{players:{select:{name:true,playerId:true}}}}};

export async function GET() {
  const user = await currentUser();
  if (!user) return fail("Sign in to see matches.",401);
  const where = {ownerId:user.id};
  const [matches,teams,players,scores] = await database().$transaction([
    database().match.findMany({where,orderBy:{id:"desc"},include}),
    database().team.findMany({where,orderBy:{name:"asc"},include:{roster:{select:{playerId:true}}}}),
    database().player.findMany({where,orderBy:{name:"asc"},select:{id:true,name:true,role:true}}),
    database().$queryRaw`
      SELECT i."matchId", i."battingTeamId",
        SUM(d.runs + d.wides + d."noBalls" + d.byes + d."legByes") AS runs,
        COUNT(CASE WHEN x.kind <> 'RETIRED_HURT' THEN 1 END) AS wickets
      FROM "Match" m JOIN "Innings" i ON i."matchId"=m.id
      JOIN "Delivery" d ON d."matchId"=i."matchId" AND d."inningsNo"=i.number
      LEFT JOIN "Dismissal" x ON x."deliveryId"=d.id
      WHERE m."ownerId"=${user.id} AND i.number<=2 AND d."voidedAt" IS NULL
      GROUP BY i."matchId",i."battingTeamId"`,
  ]);
  const byTeam=new Map(scores.map(s=>[s.matchId+":"+s.battingTeamId,s.runs+"/"+s.wickets]));
  for(const match of matches) for(const team of match.teams)
    team.score=byTeam.get(match.id+":"+team.teamId) ?? "—";
  return reply({matches,teams,players});
}

class InvalidSquad extends Error {}

async function save(tx, ownerId, input) {
  const {sides,...settings} = input;
  const ids = sides.flatMap(s => s.ids);
  const names = sides.flatMap(s => s.names);
  const known = await tx.player.findMany({
    where:{ownerId,OR:[{id:{in:ids}},{name:{in:names,mode:"insensitive"}}]},select:{name:true,id:true},
  });
  if (known.length !== ids.length || names.length && await tx.player.count({where:{ownerId,name:{in:names,mode:"insensitive"}}}))
    throw new InvalidSquad("Check the library for existing players and select them by name.");
  const match = await tx.match.create({data:{ownerId,...settings}});
  for (const [index,side] of sides.entries()) {
    let team;
    const roster = known.filter(p => side.ids.includes(p.id));
    if (side.teamId) {
      team = await tx.team.findFirst({where:{ownerId,id:side.teamId},include:{roster:true}});
      if (!team || side.ids.some(id => !team.roster.some(r => r.playerId === id)))
        throw new InvalidSquad("This roster has changed. Reload and check the selected players.");
    } else {
      team = await tx.team.create({data:{name:side.name,ownerId}});
      if (side.names.length) {
        await tx.player.createMany({data:side.names.map(name => ({ownerId,name}))});
        const created = await tx.player.findMany({where:{ownerId,name:{in:side.names}},select:{id:true,name:true}});
        if (created.length !== side.names.length) throw new InvalidSquad("Check new player names.");
        roster.push(...created);
      }
      await tx.teamPlayer.createMany({data:roster.map(p => ({ownerId,playerId:p.id,teamId:team.id}))});
    }
    const keys = {ownerId,matchId:match.id,teamId:team.id};
    await tx.matchTeam.create({data:{...keys,side:index+1,name:team.name}});
    await tx.matchPlayer.createMany({data:roster.map(p => ({...keys,playerId:p.id,name:p.name}))});
    if (battingSide(input) === index+1)
      await tx.innings.create({data:{matchId:match.id,number:1,battingTeamId:team.id}});
  }
  return tx.match.findUnique({where:{id:match.id},include});
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return fail("Invalid origin.",403);
  const user = await currentUser();
  if (!user) return fail("Sign in to create a match.",401);
  const parsed = setup.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Check the match settings, names and toss decision.");
  const problem = issue(parsed.data);
  if (problem) return fail(problem);
  try {
    const match = await database().$transaction(tx => save(tx,user.id,parsed.data),{isolationLevel:"Serializable",timeout:15000});
    notify(user.id);
    return reply(match,201);
  } catch (error) {
    if (error instanceof InvalidSquad) return fail(error.message);
    if (error.code === "P2034") return fail("Another update changed the roster. Refresh and try again.",409);
    if (error.code === "P2002") return fail("Team name already exists. Select it from the library.",409);
    return fail("Match could not be saved. Check your connection and try again.",503);
  }
}

