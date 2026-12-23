// Each contribution is bounded so a single outlier cannot dominate a career.
// Missing opportunities are omitted, while an actual score of zero counts.
const cap = x => Math.min(1,Math.max(0,x));
const mean = a => a.reduce((s,x)=>s+x,0)/a.length;
export const rules = {
  Batter:"60% runs up to 50 and 40% strike rate up to 180, scaled by balls faced up to 10. Unused batters are skipped.",
  Bowler:"60% wickets up to 3 and 40% economy. Economy earns full credit at 4 or fewer runs per six balls and none at 12 or more, scaled by legal balls up to 12.",
  Fielder:"60% catches plus run-outs up to 3 and 40% successful chances including run-outs. Matches without a chance are skipped.",
  "All-rounder":"Geometric mean of batting and bowling performance. Each discipline uses its own opportunities. Both are required for a position."
};

export function performance(r,role) {
  if (role==="Batter") {
    if (!r.batted || (!r.ballsFaced && !r.out && !r.runs)) return null;
    return .6*cap(r.runs/50)+.4*cap(r.runs/(1.8*Math.max(1,r.ballsFaced)))*cap(r.ballsFaced/10);
  }
  if (role==="Bowler") {
    if (!r.bowled) return null;
    const economy=6*r.conceded/Math.max(1,r.ballsBowled);
    return .6*cap(r.wickets/3)+.4*cap((12-economy)/8)*cap(r.ballsBowled/12);
  }
  const good=r.catches+r.runOuts, chances=good+r.drops;
  return chances ? .6*cap(good/3)+.4*good/chances : null;
}

function sample() {
  let n=0,sum=0,squares=0;
  const recent=[];
  return value=>{
    if(value!==null) {
      n++;
      sum+=value;
      squares+=value*value;
      recent.push(value);
      if(recent.length>5) recent.shift();
    }
    if(!n) return null;
    const career=sum/n;
    const sd=Math.sqrt(Math.max(0,squares/n-career*career));
    return {career,form:mean(recent),consistency:cap(career-sd)*cap((n-1)/4)};
  };
}

export function rate(history,role) {
  const main=sample(),other=sample(),points=[];
  const dual=role==="All-rounder";
  let matches=0;
  for(const r of history.toReversed()) {
    matches++;
    const left=main(performance(r,dual?"Batter":role));
    const right=dual ? other(performance(r,"Bowler")) : null;
    if(!left || (dual && !right)) continue;
    const part=k=>dual ? Math.sqrt(left[k]*right[k]) : left[k];
    const parts={Career:400*part("career"),"Recent form":400*part("form"),
      Consistency:100*part("consistency"),Experience:100*cap(matches/20)};
    const score=Math.round(Object.values(parts).reduce((a,b)=>a+b,0));
    points.push({score,parts,matchId:r.matchId,date:r.day,opponent:r.opponent,matches});
  }
  return points;
}

function positions(players) {
  players.sort((a,b)=>Number(a.provisional)-Number(b.provisional)||b.score-a.score||a.name.localeCompare(b.name));
  let last;
  for (const [i,p] of players.entries()) {
    if(p.provisional) break;
    p.rank=last?.score===p.score ? last.rank : i+1;
    last=p;
  }
  return players;
}

// Input histories are newest first. Compare with the table just before the
// latest included fixture, even for players who did not play in that fixture.
export function standings(players,role) {
  let latest;
  for(const p of players) {
    const r=p.history[0];
    if(!latest || r.date>latest.date || (r.date===latest.date && r.matchId>latest.matchId)) latest=r;
  }
  const now=[],before=[];
  for(const {playerId,name,history} of players) {
    const points=rate(history,role);
    const current=points.at(-1);
    if(!current) continue;
    const previous=current.matchId===latest.matchId ? points.at(-2) : current;
    const info={playerId,name};
    now.push({...info,...current,points,provisional:current.matches<5});
    if(previous?.matches>=5) before.push({...info,score:previous.score});
  }
  const prior=new Map(positions(before).map(p=>[p.playerId,p.rank]));
  return positions(now).map(p=>({...p,change:p.rank && prior.has(p.playerId)?prior.get(p.playerId)-p.rank:null}));
}
