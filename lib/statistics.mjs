import { contenders, duck, winners } from "./awards.mjs";

// Reduce the regulation delivery log on the server before sending per-player rows.
export function performances(match) {
  const {id,scheduledAt,competition,format,teams,ballsPerOver:bpo} = match;
  const rows = new Map();
  for (const team of teams) for (const {player,stats} of team.players) {
    if (!stats) continue;
    rows.set(player.id, {...stats,name:player.name,role:player.role,matchId:id,
      teamId:team.teamId,team:team.team.name,opponent:teams.find(t => t !== team).name,
      date:scheduledAt.toISOString(),competition,format,bpo,
      fours:0,sixes:0,batDots:0,bowlDots:0,maidens:0,bowled:false});
  }
  for (const innings of match.innings) {
    let legal = 0, cost = 0;
    for (const d of innings.deliveries) {
      const bat = rows.get(d.strikerId), bowl = rows.get(d.bowlerId);
      if (d.boundary && d.runs === 4) bat.fours++;
      if (d.boundary && d.runs === 6) bat.sixes++;
      bowl.bowled = true;
      cost += d.runs + d.wides + d.noBalls;
      if (!d.wides && !d.runs) bat.batDots++;
      if (d.wides || d.noBalls) continue;
      if (!d.runs && !d.byes && !d.legByes) bowl.bowlDots++;
      if (++legal === bpo) {
        if (!cost) bowl.maidens++;
        legal = cost = 0;
      }
    }
  }
  const list = [...rows.values()];
  const last = match.changes?.[0]?.command;
  const {best} = winners(contenders(list),last?.type==="awards" ? last : null);
  for (const p of list) p.playerOfMatch = !!best && best.playerId===p.playerId;
  return list;
}

const ratio = (n,d,k=1) => d ? k*n/d : null;
const totals = ["runs","ballsFaced","fours","sixes","batDots","wickets","ballsBowled",
  "conceded","bowlDots","maidens","catches","drops","runOuts"];

export function summarize(history) {
  const {playerId,name,role} = history[0];
  const p = {playerId,name,role,history,matches:history.length};
  for (const k of totals) p[k] = history.reduce((sum,r) => sum+r[k],0);
  const batting = history.filter(r => r.batted), bowling = history.filter(r => r.bowled);
  const best = bowling.toSorted((a,b) => b.wickets-a.wickets || a.conceded-b.conceded)[0];
  const high = batting.toSorted((a,b) => b.runs-a.runs || Number(a.out)-Number(b.out))[0];
  const overs = bowling.reduce((n,r) => n+r.ballsBowled/r.bpo,0);
  const bpo = bowling[0]?.bpo;
  const mixed = bowling.some(r => r.bpo !== bpo);
  const dismissals = batting.filter(r => r.out).length;
  const chances = p.catches+p.drops;
  return {...p,innings:batting.length,notOuts:batting.length-dismissals,
    awards:history.filter(r=>r.playerOfMatch).length,ducks:batting.filter(duck).length,
    goldenDucks:batting.filter(r=>duck(r) && r.ballsFaced===1).length,
    highest:high?.runs ?? null,unbeaten:high && !high.out,
    average:ratio(p.runs,dismissals),strike:ratio(p.runs,p.ballsFaced,100),
    fifties:batting.filter(r => r.runs>=50 && r.runs<100).length,
    hundreds:batting.filter(r => r.runs>=100).length,batDotPct:ratio(p.batDots,p.ballsFaced,100),
    overs,oversLabel:!bpo ? "0.0" : mixed ? overs.toFixed(2)+" eq" :
      Math.floor(p.ballsBowled/bpo)+"."+p.ballsBowled%bpo,
    best:best ? best.wickets+"/"+best.conceded : null,
    bowlAverage:ratio(p.conceded,p.wickets),economy:ratio(p.conceded,overs),
    bowlStrike:ratio(p.ballsBowled,p.wickets),bowlDotPct:ratio(p.bowlDots,p.ballsBowled,100),
    five:bowling.filter(r => r.wickets>=5).length,
    catchPct:ratio(p.catches,chances,100),efficiency:ratio(p.catches+p.runOuts,chances+p.runOuts,100)};
}

export function careers(rows,filters) {
  const groups = new Map();
  for (const r of rows) {
    const {team,format,series,tournament,from,to} = filters;
    if ((team && String(r.teamId)!==team) || (format && r.format!==format) ||
      ((series || tournament) && String(r.competition?.id)!==(series || tournament)) ||
      (from && r.day<from) || (to && r.day>to)) continue;
    if (!groups.has(r.playerId)) groups.set(r.playerId,[]);
    groups.get(r.playerId).push(r);
  }
  return [...groups.values()].map(summarize);
}
