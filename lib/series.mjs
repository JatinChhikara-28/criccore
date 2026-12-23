import { replay, history, overs } from "./scoring.mjs";

export const defaultPoints = {win:2,loss:0,tie:1,abandoned:1,nrr:true};

export function generate(ids,count,start,interval,format,limit,venue) {
  if (ids.length < 2) return [];
  const ring = [...ids];
  if (ring.length%2) ring.push(null);
  const pairs = [];
  for (let round=0; round<ring.length-1; round++) {
    for (let i=0; i<ring.length/2; i++) {
      const pair = [ring[i],ring.at(-1-i)];
      if (!pair.includes(null)) pairs.push(round%2 && !i ? pair.reverse() : pair);
    }
    ring.splice(1,0,ring.pop());
  }
  return Array.from({length:count},(_,i) => {
    const pair = [...pairs[i%pairs.length]];
    if (Math.floor(i/pairs.length)%2) pair.reverse();
    const date = new Date(start);
    date.setDate(date.getDate()+i*interval);
    return {homeId:pair[0],awayId:pair[1],scheduledAt:date.toISOString(),format,overs:limit,venue};
  });
}

function performance(player) {
  return player.runs + player.wickets*25 + (player.catches+player.runOuts)*10;
}

export function report(series) {
  const points = series.points ?? defaultPoints;
  const teams = new Map(series.teams.map(entry => [entry.teamId,{
    id:entry.teamId,name:entry.team.name,played:0,win:0,loss:0,tie:0,abandoned:0,
    points:0,forRuns:0,forOvers:0,againstRuns:0,againstOvers:0,
  }]));
  const players = new Map();
  const records = {bat:null,bowl:null,team:null};
  const matches = new Map(series.matches.map(m => [m.number,m]));
  let complete = 0;
  function credit(row,outcome) {
    row.played++;
    row[outcome]++;
    row.points += points[outcome];
  }
  const fixtures = series.fixtures.map(f => {
    const match = matches.get(f.number);
    const home = teams.get(f.homeId), away = teams.get(f.awayId);
    const abandoned = f.abandoned || match?.status === "ABANDONED";
    const item = {...f,home:home.name,away:away.name,matchId:match?.id,matchRevision:match?.revision,
      status:abandoned ? "ABANDONED" : match?.status ?? "PLANNED",result:match?.result};
    if (abandoned) {
      complete++;
      credit(home,"abandoned");
      credit(away,"abandoned");
    }
    if (!match) return item;
    const {cards,stats,result,winnerId} = replay(match,history(match.changes.map(c => c.command)).balls);
    item.scores = cards.map(c => (c.superRound ? "SO"+c.superRound+" " : "")+c.batting.name+" "+c.total+"/"+c.wickets+" ("+overs(c.legal,match.ballsPerOver)+")");
    if (abandoned || !result) return item;
    complete++;
    const [a,b] = cards;
    const top = teams.get(a.batting.teamId), chasing = teams.get(b.batting.teamId);
    item.winnerId = winnerId;
    credit(top,!winnerId ? "tie" : winnerId === top.id ? "win":"loss");
    credit(chasing,!winnerId ? "tie" : winnerId === top.id ? "loss":"win");
    for (const card of [a,b]) {
      const bat = teams.get(card.batting.teamId), bowl = teams.get(card.fielding.teamId);
      const allOut = card.wickets >= card.batting.players.length - (match.lastMan ? 0 : 1);
      const duration = allOut ? match.overs : card.legal/match.ballsPerOver;
      bat.forRuns += card.total;
      bat.forOvers += duration;
      bowl.againstRuns += card.total;
      bowl.againstOvers += duration;
      if (!records.team || card.total > records.team.runs)
        records.team = {name:bat.name,runs:card.total,number:f.number};
    }
    for (const p of Object.values(stats)) {
      const row = players.get(p.playerId) ?? {id:p.playerId,name:p.name,played:0,runs:0,ballsFaced:0,
        wickets:0,ballsBowled:0,conceded:0,catches:0,drops:0,runOuts:0,performances:[]};
      row.played++;
      for (const key of ["runs","ballsFaced","wickets","ballsBowled","conceded","catches","drops","runOuts"]) row[key]+=p[key];
      row.performances.push({number:f.number,runs:p.batted ? p.runs:null,balls:p.ballsFaced,
        bowling:p.bowled ? p.wickets+"/"+p.conceded:null,catches:p.catches,runOuts:p.runOuts});
      row.score = performance(row);
      players.set(p.playerId,row);
      if (p.batted && (!records.bat || p.runs > records.bat.runs)) records.bat = {name:p.name,runs:p.runs,number:f.number};
      if (p.bowled && (!records.bowl || p.wickets > records.bowl.wickets ||
        (p.wickets === records.bowl.wickets && p.conceded < records.bowl.conceded)))
        records.bowl = {name:p.name,wickets:p.wickets,conceded:p.conceded,number:f.number};
    }
    return item;
  });
  const standings = [...teams.values()];
  for (const t of standings) {
    const nrr = (t.forOvers ? t.forRuns/t.forOvers : 0) - (t.againstOvers ? t.againstRuns/t.againstOvers : 0);
    t.nrr = Number(nrr.toFixed(6));
  }
  const compare = (a,b) => b.points-a.points || (points.nrr ? b.nrr-a.nrr : 0) || b.win-a.win;
  standings.sort(compare);
  const individuals = [...players.values()].sort((a,b) => b.score-a.score || a.name.localeCompare(b.name));
  const finished = complete === fixtures.length;
  const winner = finished && standings.some(t => t.played > t.abandoned)
    ? standings.filter(t => !compare(standings[0],t)).map(t => t.name).join(" & ") : null;
  const awards = finished ? individuals.filter(p => p.score === individuals[0].score).map(p => p.name) : [];
  const info = {...series};
  delete info.matches;
  return {...info,fixtures,standings,individuals,records,winner,finished,awards,complete};
}
