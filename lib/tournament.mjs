import { generate, report } from "./series.mjs";

export const modes = {GROUPS:"Groups",ROUND_ROBIN:"Round robin",DOUBLE_ROBIN:"Double round robin",KNOCKOUT:"Knockout"};
export const priorities = {points:"Points",win:"Wins",nrr:"Net run rate",head:"Head-to-head"};
export function distribute(ids,count,method) {
  const order = [...ids];
  if (method === "Random") {
    for (let i=order.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [order[i],order[j]] = [order[j],order[i]];
    }
  }
  const groups = Array.from({length:count},() => []);
  order.forEach((id,i) => {
    const reverse = method === "Seeded" && Math.floor(i/count)%2;
    groups[reverse ? count-1-i%count : i%count].push(id);
  });
  return groups;
}

function game(homeId,awayId,stage,label) {return {homeId,awayId,stage,label};}
export function elimination(ids,stage) {
  const bracket = 2**Math.ceil(Math.log2(ids.length));
  const byes = bracket-ids.length;
  const title = ({2:"Final",4:"Semifinal",8:"Quarterfinal"})[bracket] ?? "Round of "+bracket;
  const pairs = [];
  for (let i=byes; i<bracket/2; i++) pairs.push(game(ids[i],ids[bracket-1-i],stage,title));
  return {pairs,byes:ids.slice(0,byes)};
}

export function initial(format,cfg) {
  if (format === "KNOCKOUT") return elimination(cfg.groups[0],1).pairs;
  return cfg.groups.flatMap((ids,i) => {
    const count = ids.length*(ids.length-1)/(format === "DOUBLE_ROBIN" ? 1:2);
    return generate(ids,count,"2026-01-01T00:00Z",1,cfg.format,cfg.overs,"").map(f =>
      game(f.homeId,f.awayId,0,format === "GROUPS" ? "Group "+(i+1) : "League"));
  });
}

export function dated(pairs,cfg,offset=0,from=cfg.start) {
  return pairs.map((f,i) => ({...f,number:offset+i+1,format:cfg.format,overs:cfg.overs,venue:cfg.venue,
    scheduledAt:new Date(Date.parse(from)+i*cfg.interval*86400000).toISOString()}));
}

// Resolve head-to-head within the still tied subset, not via a non-transitive pairwise sort.
export function rank(rows,keys,games,points,seeds) {
  if (rows.length < 2) return rows;
  if (!keys.length) return [...rows].sort((a,b) => seeds.indexOf(a.id)-seeds.indexOf(b.id));
  const [key,...rest] = keys;
  const table = new Map(rows.map(t => [t.id,0]));
  if (key === "head") {
    for (const f of games) {
      if (!table.has(f.homeId) || !table.has(f.awayId) || !["FINISHED","ABANDONED"].includes(f.status)) continue;
      for (const id of [f.homeId,f.awayId]) {
        const outcome = f.status === "ABANDONED" ? "abandoned" : !f.winnerId ? "tie" : f.winnerId === id ? "win":"loss";
        table.set(id,table.get(id)+points[outcome]);
      }
    }
  }
  const buckets = new Map();
  for (const row of rows) {
    const value = key === "head" ? table.get(row.id) : row[key];
    if (!buckets.has(value)) buckets.set(value,[]);
    buckets.get(value).push(row);
  }
  return [...buckets.keys()].sort((a,b) => b-a).flatMap(v => rank(buckets.get(v),rest,games,points,seeds));
}

function progression(cfg,seeds,rounds) {
  let entrants = seeds;
  const bracket = [];
  for (let stage=1; ; stage++) {
    let pairs, byes=[];
    if (cfg.playoff === "PAGE") {
      if (stage === 1) pairs = [game(seeds[0],seeds[1],1,"Qualifier 1"),game(seeds[2],seeds[3],1,"Eliminator")];
      else if (stage === 2) {
        const [first,eliminator] = rounds[0];
        const loser = first.winnerId === first.homeId ? first.awayId:first.homeId;
        pairs = [game(loser,eliminator.winnerId,2,"Qualifier 2")];
      } else pairs = [game(rounds[0][0].winnerId,rounds[1][0].winnerId,3,"Final")];
    } else ({pairs,byes} = elimination(entrants,stage));
    const current = rounds[stage-1];
    if (!current) return {bracket,next:pairs,byes};
    bracket.push({stage,byes,games:current});
    if (!current.every(f => f.winnerId)) return {bracket,next:[]};
    if (current[0].label === "Final") return {bracket,next:[],champion:current[0].winnerId};
    entrants = [...byes,...current.map(f => f.winnerId)];
  }
}

export function tournamentReport(data) {
  const all = report(data);
  const cfg = data.points.rules;
  const league = report({...data,fixtures:data.fixtures.filter(f => !f.stage)});
  const direct = data.format === "KNOCKOUT";
  const ready = direct || league.finished;
  const tables = direct ? [] : cfg.groups.map((ids,i) => ({
    name:data.format === "GROUPS" ? "Group "+(i+1) : "League",
    rows:rank(league.standings.filter(t => ids.includes(t.id)),cfg.priority,league.fixtures,data.points,cfg.seeds),
  }));
  const qualified = direct ? cfg.groups[0] : Array.from({length:cfg.qualify},(_,i) => tables.map(t => t.rows[i].id)).flat();
  const rounds = [];
  for (const f of all.fixtures) if (f.stage) (rounds[f.stage-1] ??= []).push(f);
  const progress = ready ? progression(cfg,qualified,rounds) : {bracket:[],next:[]};
  const finished = !!progress.champion;
  return {...all,...progress,ready,qualified,tables,finished,
    winner:all.standings.find(t => t.id === progress.champion)?.name ?? null,
    awards:finished ? all.awards:[]};
}
