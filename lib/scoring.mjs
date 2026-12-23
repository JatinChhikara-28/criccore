export const exits = {
  CAUGHT:"Caught", LBW:"LBW", BOWLED:"Bowled", RUN_OUT:"Run out",
  HIT_WICKET:"Hit wicket", RETIRED_OUT:"Retired out", RETIRED_HURT:"Retired hurt",
};
export const blank = {runs:0,extra:"",bye:"",dismissal:"",end:"striker",fielder:null,drop:null};
export const overs = (balls,size) => Math.floor(balls/size) + "." + balls%size;
export const rate = (runs,balls,size) => balls ? (runs * size / balls).toFixed(2) : "—";
export class ScoringError extends Error {}
function check(ok,message) { if (!ok) throw new ScoringError(message); }

// Each edit is itself undoable. A new branch discards only the redo stack.
export function history(commands) {
  const past = [], future = [], balls = [];
  function apply(change) {
    balls[change.at] = change.ball;
    past.push(change);
  }
  for (const cmd of commands) {
    if (cmd.type === "awards") continue;
    if (cmd.type === "undo") {
      const change = past.pop();
      check(change,"Nothing to undo.");
      future.push(change);
      if (change.before) balls[change.at] = change.before;
      else balls.pop();
    } else if (cmd.type === "redo") {
      check(future.length,"Nothing to redo.");
      apply(future.pop());
    } else {
      const at = cmd.type === "edit" ? cmd.at : balls.length;
      const before = balls[at];
      check(cmd.type === "add" || before,"Delivery unavailable.");
      apply({at,before,ball:before ? {...before,...cmd.ball} : cmd.ball});
      future.length = 0;
    }
  }
  const last = commands.at(-1);
  return {balls,undo:past.length,redo:future.length,awards:last?.type==="awards" ? last : null};
}

function innings(match,number,target) {
  const first = match.decision === "BAT" ? match.tossSide : 3-match.tossSide;
  const side = [0,1].includes(number%4) ? first : 3-first;
  const batting = match.teams.find(t => t.side === side);
  const fielding = match.teams.find(t => t.side !== side);
  return {number,superRound:Math.floor((number-1)/2),target,batting,fielding,total:0,wickets:0,legal:0,free:false,
    striker:null,partner:null,bowler:null,previous:null,ended:false,
    extras:{wides:0,noBalls:0,byes:0,legByes:0},stands:[],falls:[],events:[]};
}

export function options(match,s,stats) {
  const available = s.batting.players.filter(p => !stats[p.playerId].out);
  const batters = available.filter(p => ![s.striker,s.partner].includes(p.playerId));
  const bowlers = s.fielding.players.filter(p => s.superRound || !match.bowlerLimit ||
    stats[p.playerId].ballsBowled < match.bowlerLimit * match.ballsPerOver);
  return {batters,solo:available.length === 1 && match.lastMan && !s.superRound,
    bowlers:bowlers.length > 1 ? bowlers.filter(p => p.playerId !== s.previous) : bowlers};
}

function lineup(match,s,stats,ball) {
  const {batters,solo,bowlers} = options(match,s,stats);
  // Rotate from the replayed score. Consult recorded selections only for vacancies.
  for (const end of ["striker","partner"]) {
    if (s[end] || (solo && end === "partner")) continue;
    const candidates = [ball[end],ball[end === "striker" ? "partner" : "striker"]];
    const chosen = candidates.find(id => id && id !== s.striker && id !== s.partner && batters.some(p => p.playerId === id));
    check(chosen,"Choose an eligible batter. For a conflicting edit, undo later balls first.");
    s[end] = chosen;
  }
  if (!s.bowler) {
    check(bowlers.some(p => p.playerId === ball.bowler),"Choose a valid bowler for the new over.");
    s.bowler = ball.bowler;
  }
  for (const id of [s.striker,s.partner].filter(Boolean)) {
    stats[id].batted = true;
    stats[id].hurt = false;
  }
}

function record(match,s,stats,ball,index) {
  lineup(match,s,stats,ball);
  const {striker,partner,bowler} = s;
  const {runs,extra,bye,dismissal:kind,drop,fielder,end} = ball;
  const wide = extra === "wide", nb = extra === "noBall";
  const retired = kind.startsWith("RETIRED");
  const legal = !wide && !nb && !retired;
  const victim = kind ? s[end] : null;
  const credited = ["BOWLED","LBW","CAUGHT","HIT_WICKET"].includes(kind);
  const onField = id => s.fielding.players.some(p => p.playerId === id);
  check(!wide || !bye,"A wide cannot also be a bye.");
  check(!bye || runs,"Select the number of byes.");
  check(!retired || (!runs && !extra && !bye && !drop),"Record a retirement separately from a ball.");
  check(!kind || victim,"Select the departing batter.");
  check(!credited || (!runs && !bye && !nb && !s.free && end === "striker" &&
    (!wide || kind === "HIT_WICKET")),"That dismissal is not valid for this delivery.");
  check(!drop || (onField(drop) && !wide && !bye && !credited),"Check the dropped catch and fielder.");
  check(["CAUGHT","RUN_OUT"].includes(kind) ? onField(fielder) : !fielder,"Select a fielder for the dismissal.");

  const batRuns = wide || bye ? 0 : runs;
  const extras = {wides:wide ? match.widePenalty + runs : 0,noBalls:nb ? match.noBallPenalty : 0,
    byes:bye === "bye" ? runs : 0,legByes:bye === "legBye" ? runs : 0};
  const total = batRuns + Object.values(extras).reduce((a,b) => a+b,0);
  const over = Math.floor(s.legal/match.ballsPerOver);
  const label = over+"."+(s.legal%match.ballsPerOver+1);
  const boundary = [4,6].includes(batRuns) && kind !== "RUN_OUT";
  const event = {index,over,label,legal,free:s.free,striker,partner,bowler,ball,total,batRuns,
    boundary,...extras,victim,retired,score:s.total+total};
  s.events.push(event);
  if (!retired) {
    let stand = s.stands.at(-1);
    if (!stand || stand.closed) {
      stand = {players:[striker,partner].filter(Boolean),runs:0,balls:0};
      s.stands.push(stand);
    }
    stand.runs += total;
    stand.balls += Number(legal);
  }
  for (const key in extras) s.extras[key] += extras[key];
  s.total += total;
  s.legal += Number(legal);
  stats[striker].runs += batRuns;
  stats[striker].ballsFaced += Number(!wide && !retired);
  if (boundary) stats[striker][runs === 4 ? "fours":"sixes"]++;
  stats[bowler].ballsBowled += Number(legal);
  stats[bowler].conceded += batRuns + extras.wides + extras.noBalls;
  if (!retired) stats[bowler].bowled = true;
  if (drop) stats[drop].drops++;
  if (fielder) stats[fielder][kind === "CAUGHT" ? "catches":"runOuts"]++;
  if (kind) {
    if (s.stands.length) s.stands.at(-1).closed = true;
    if (kind === "RETIRED_HURT") stats[victim].hurt = true;
    else {
      stats[victim].out = true;
      stats[victim].dismissal = kind;
      s.wickets++;
      s.falls.push({player:victim,total:s.total,legal:s.legal});
      if (credited) stats[bowler].wickets++;
    }
    s[end] = null;
  }
  if (runs%2) [s.striker,s.partner] = [s.partner,s.striker];
  if (legal) s.free = false;
  if (nb && match.freeHit) s.free = true;
  if (legal && s.legal % match.ballsPerOver === 0) {
    [s.striker,s.partner] = [s.partner,s.striker];
    s.previous = bowler;
    s.bowler = null;
  }
  const remaining = s.batting.players.length - s.wickets;
  if (!s.superRound && remaining === 1 && match.lastMan && !s.striker) {
    s.striker = s.partner;
    s.partner = null;
  }
  s.ended = (s.superRound ? s.legal >= match.ballsPerOver || s.wickets >= 2 || remaining < 2
    : s.legal >= match.overs*match.ballsPerOver || remaining < (match.lastMan ? 1 : 2))
    || (s.target !== null && s.total >= s.target);
}

function emptyStats(match) {
  const stats = {};
  for (const team of match.teams) for (const p of team.players) {
    stats[p.playerId] = {...p,batted:false,runs:0,ballsFaced:0,out:false,fours:0,sixes:0,
      ballsBowled:0,conceded:0,wickets:0,catches:0,drops:0,runOuts:0};
  }
  return stats;
}

export function replay(match,balls) {
  const stats = emptyStats(match);
  let figures = stats;
  let first = innings(match,1,null);
  const cards = [first];
  let active = first;
  for (const [index,ball] of balls.entries()) {
    check(!active.ended && active.number === ball.innings,"This changes an innings boundary. Undo the conflicting later deliveries first.");
    record(match,active,figures,ball,index);
    if (first === active && active.ended) {
      active = innings(match,first.number+1,first.total+1);
      if (active.superRound) active.figures = figures;
      cards.push(active);
    } else if (active.ended && active.total === first.total && match.superOver) {
      check(active.number < 254,"Super Over storage limit reached.");
      figures = emptyStats(match);
      first = active = innings(match,active.number+1,null);
      active.figures = figures;
      cards.push(active);
    }
  }
  let result = null;
  let winnerId = null;
  if (active.ended) {
    const diff = first.total - active.total;
    const winner = diff > 0 ? first.batting : active.batting;
    if (diff) winnerId = winner.teamId;
    const left = active.batting.players.length - active.wickets - (match.lastMan ? 0 : 1);
    result = active.superRound ? winner.name+" won Super Over "+active.superRound :
      diff === 0 ? "Match tied" : diff > 0
      ? first.batting.name + " won by " + diff + (diff === 1 ? " run" : " runs")
      : active.batting.name + " won by " + left + (left === 1 ? " wicket" : " wickets");
  }
  return {cards,stats,result,active,winnerId};
}
