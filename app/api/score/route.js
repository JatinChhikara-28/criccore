import { z } from "zod";
import { database } from "@/lib/db";
import { awardPlayers, winners } from "@/lib/awards.mjs";
import { notify } from "@/lib/live";
import { currentUser } from "@/lib/session";
import { exits, history, replay, ScoringError } from "@/lib/scoring.mjs";

const id = z.number().int().positive().max(2147483647);
const outcome = z.object({
  runs:z.number().int().min(0).max(6),extra:z.enum(["","wide","noBall"]),
  bye:z.enum(["","bye","legBye"]),dismissal:z.enum(["",...Object.keys(exits)]),
  end:z.enum(["striker","partner"]),fielder:id.nullable(),drop:id.nullable(),
});
const command = z.discriminatedUnion("type",[
  z.object({type:z.literal("awards"),best:id.nullable(),fun:z.boolean(),suar:id.nullable()}),
  z.object({type:z.literal("add"),ball:outcome.extend({
    innings:id.max(254),striker:id,partner:id.nullable(),bowler:id,
  })}),
  z.object({type:z.literal("edit"),at:z.number().int().nonnegative(),ball:outcome}),
  z.object({type:z.literal("undo")}),z.object({type:z.literal("redo")}),
]);
const input = z.object({id,revision:z.number().int().nonnegative(),command});
const reply = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (error,status) => reply({error},status);
const load = (db,ownerId,id) => db.match.findFirst({
  where:{id,ownerId},include:{
    teams:{orderBy:{side:"asc"},include:{players:{select:{name:true,playerId:true}}}},
    changes:{orderBy:{revision:"asc"},select:{command:true}},
  },
});

function view(row,cmd) {
  const {changes,...match} = row;
  const commands = changes.map(change => change.command);
  if (cmd) commands.push(cmd);
  return {match,...history(commands)};
}

export async function GET(request) {
  const user = await currentUser();
  if (!user) return fail("Sign in to open this match.",401);
  const key = id.safeParse(Number(request.nextUrl.searchParams.get("id")));
  if (!key.success) return fail("Invalid match.",400);
  const row = await load(database(),user.id,key.data);
  return row ? reply(view(row)) : fail("Match not found.",404);
}

function delivery(matchId,inningsNo,sequence,e) {
  return {matchId,inningsNo,sequence,strikerId:e.striker,partnerId:e.partner,bowlerId:e.bowler,
    isBall:!e.retired,runs:e.batRuns,wides:e.wides,noBalls:e.noBalls,byes:e.byes,legByes:e.legByes,boundary:e.boundary};
}

// Compare only the affected suffix. Keep voided rows for the audit trail.
async function project(tx,match,old,state,start) {
  const matchId = match.id;
  const now = new Date();
  let max = (await tx.delivery.aggregate({where:{matchId},_max:{sequence:true}}))._max.sequence ?? 0;
  for (const card of state.cards) {
    const data = {matchId,number:card.number,battingTeamId:card.batting.teamId};
    const endedAt = card.ended ? now : null;
    await tx.innings.upsert({where:{matchId_number:{matchId,number:card.number}},
      create:{...data,endedAt},update:{endedAt:card.ended && old.cards[card.number-1]?.ended ? undefined : endedAt}});
  }
  if (old.cards.length > state.cards.length)
    await tx.innings.updateMany({where:{matchId,number:{gt:state.cards.length}},data:{endedAt:null}});
  const before = old.cards.flatMap(s => s.events);
  const after = state.cards.flatMap(s => s.events);
  const active = start < before.length ? await tx.delivery.findMany({
    where:{matchId,voidedAt:null},select:{id:true},orderBy:{sequence:"asc"},skip:start,
  }) : [];
  if (active.length) await tx.delivery.updateMany({where:{id:{in:active.map(d => d.id)}},data:{voidedAt:now}});
  const rows = [], special = [];
  for (const e of after.slice(start)) {
    const row = delivery(matchId,e.ball.innings,++max,e);
    if (e.victim || e.ball.drop) special.push([e,row]);
    else rows.push(row);
  }
  if (rows.length) await tx.delivery.createMany({data:rows});
  for (const [e,row] of special) {
    const {id:deliveryId} = await tx.delivery.create({data:row});
    const keys = {matchId,deliveryId};
    const {dismissal:kind,drop,fielder} = e.ball;
    if (kind) await tx.dismissal.create({data:{...keys,kind,playerId:e.victim}});
    if (fielder) await tx.fieldingEvent.create({data:{...keys,playerId:fielder,action:kind === "CAUGHT" ? "CATCH":"RUN_OUT"}});
    if (drop) await tx.fieldingEvent.create({data:{...keys,playerId:drop,action:"DROP"}});
  }
  await tx.playerMatchStats.deleteMany({where:{matchId}});
  await tx.playerMatchStats.createMany({data:Object.values(state.stats).map(p => ({
    matchId,playerId:p.playerId,batted:p.batted,runs:p.runs,ballsFaced:p.ballsFaced,out:p.out,
    ballsBowled:p.ballsBowled,conceded:p.conceded,wickets:p.wickets,catches:p.catches,drops:p.drops,runOuts:p.runOuts,
  }))});
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return fail("Invalid origin.",403);
  const user = await currentUser();
  if (!user) return fail("Sign in again to continue.",401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Check the delivery and player selections.",400);
  const {id,revision,command:cmd} = parsed.data;
  try {
    const response = await database().$transaction(async tx => {
      const guard = cmd.type === "awards" ? {status:"FINISHED"} : {locked:false,status:{not:"ABANDONED"}};
      const lock = await tx.match.updateMany({where:{ownerId:user.id,id,revision,...guard},data:{revision:{increment:1}}});
      if (!lock.count) return fail("Score has changed or is unavailable. Reload before continuing.",409);
      const row = await load(tx,user.id,id);
      const previous = view(row);
      if (cmd.type === "awards") {
        const players = awardPlayers(replay(row,previous.balls),row.ballsPerOver);
        const {best,suar} = winners(players,cmd);
        if (!best || (cmd.best && best.playerId!==cmd.best) || (cmd.fun && !suar) ||
          (cmd.suar && suar?.playerId!==cmd.suar))
          throw new ScoringError("Choose different eligible players for the two awards.");
        await tx.scoreChange.create({data:{matchId:id,revision:revision+1,command:cmd}});
        return reply({...previous,awards:cmd});
      }
      const next = view(row,cmd);
      const old = replay(row,previous.balls);
      const state = replay(row,next.balls);
      let start = 0;
      while (start < previous.balls.length && start < next.balls.length &&
        JSON.stringify(previous.balls[start]) === JSON.stringify(next.balls[start])) start++;
      await project(tx,next.match,old,state,start);
      await tx.scoreChange.create({data:{matchId:id,revision:revision+1,command:cmd}});
      const status = state.result ? "FINISHED" : !next.balls.length ? "SCHEDULED" :
        state.active.events.length ? "LIVE" : "INTERVAL";
      const patch = {status,result:state.result,finishedAt:state.result ? row.finishedAt ?? new Date() : null};
      await tx.match.update({where:{id},data:patch});
      return reply({...next,match:{...next.match,...patch}});
    },{timeout:30000});
    if (response.ok) notify(user.id);
    return response;
  } catch (error) {
    if (error instanceof ScoringError) return fail(error.message,422);
    console.error("Score transaction failed",error.code ?? error.name);
    return fail("Save failed. Reload to check the latest score.",503);
  }
}
