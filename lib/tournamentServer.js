import { z } from "zod";
import { modes, priorities, initial, dated, tournamentReport } from "./tournament.mjs";
import { formats } from "./matchSetup";

export class Conflict extends Error {}
const requireValid = (ok,message) => { if (!ok) throw new Conflict(message); };
const id = z.number().int().positive();
const rules = z.object({
  seeds:z.array(id),groups:z.array(z.array(id).min(2)).min(1),
  qualify:id,playoff:z.enum(["CLASSIC","PAGE"]),superOver:z.boolean(),
  priority:z.array(z.enum(Object.keys(priorities))).length(4),
  start:z.iso.datetime(),interval:z.number().int().min(0).max(365),
  venue:z.string().trim().max(191),format:z.enum(Object.keys(formats)),overs:id.max(65535),
});
export const competitionInclude = {
  teams:{include:{team:{select:{name:true}}}},
  fixtures:{orderBy:{number:"asc"}},
  matches:{include:{teams:{include:{players:{select:{playerId:true,name:true}}}},
    changes:{orderBy:{revision:"asc"},select:{command:true}}}},
};

export function tournamentPlan(input) {
  const format = z.enum(Object.keys(modes)).parse(input.format);
  const cfg = rules.parse(input.rules);
  const ids = cfg.groups.flat();
  requireValid(ids.length === new Set(ids).size && cfg.seeds.length === ids.length &&
    new Set(cfg.seeds).size === ids.length && cfg.seeds.every(x => ids.includes(x)),
    "Each team must be seeded and placed exactly once.");
  requireValid(new Set(cfg.priority).size === 4,"Use each tiebreaker once.");
  requireValid(!formats[cfg.format] || formats[cfg.format] === cfg.overs,"Check the match length.");
  requireValid(format === "GROUPS" ? cfg.groups.length >= 2 : cfg.groups.length === 1,"Check group allocation.");
  const finalists = cfg.qualify*cfg.groups.length;
  if (format !== "KNOCKOUT") {
    requireValid(finalists >= 2 && cfg.groups.every(g => g.length >= cfg.qualify),"Check the number of qualifying teams.");
    requireValid(cfg.playoff !== "PAGE" || finalists === 4,"Qualifier playoffs need exactly four teams.");
  } else cfg.playoff = "CLASSIC";
  const count = format === "KNOCKOUT" ? ids.length-1 : cfg.groups.reduce((n,g) =>
    n+g.length*(g.length-1)/(format === "DOUBLE_ROBIN" ? 1:2),0) + (cfg.playoff === "PAGE" ? 4:finalists-1);
  requireValid(count <= 65535,"Too many fixtures for one tournament.");
  return {format,cfg,count,fixtures:dated(initial(format,cfg),cfg)};
}

export async function advance(tx,ownerId,competitionId,expected) {
  const where = {id:competitionId,ownerId,format:{not:"SERIES"}};
  const data = await tx.competition.findFirst({where,include:competitionInclude});
  requireValid(data,"Tournament unavailable.");
  const summary = tournamentReport(data);
  requireValid(summary.next.length && data.fixtures.length === expected,"Refresh the bracket before advancing.");
  for (const match of data.matches.filter(m => !m.locked)) {
    const lock = await tx.match.updateMany({where:{id:match.id,ownerId,revision:match.revision,locked:false,
      status:{in:["FINISHED","ABANDONED"]}},data:{locked:true,revision:{increment:1}}});
    requireValid(lock.count,"A result changed. Review standings before advancing.");
  }
  const cfg = data.points.rules;
  const last = Math.max(...data.fixtures.map(f => f.scheduledAt.getTime()));
  const start = new Date(last+cfg.interval*86400000).toISOString();
  const rows = dated(summary.next,cfg,expected,start);
  await tx.fixture.createMany({data:rows.map(f => ({...f,competitionId}))});
  return {id:competitionId};
}
