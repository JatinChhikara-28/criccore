export const duck = p => p.out && p.runs === 0;

// Both profile queries and live scorecards use regulation figures only.
export function contenders(players) {
  return players.flatMap(p => {
    const chances = p.catches + p.runOuts + p.drops;
    if (!(p.out || p.ballsFaced || p.bowled || chances)) return [];
    const bat = p.runs + p.fours + 2*p.sixes - (duck(p) ? 10 : 0);
    const bowl = 25*p.wickets + 10*p.maidens;
    const field = 8*p.catches + 10*p.runOuts - 8*p.drops;
    // Pace and economy relative to a run a ball. Scale by exposure.
    const points = bat + bowl + field + (p.runs-p.ballsFaced)/2 + p.ballsBowled-p.conceded;
    const opportunities = Math.max(p.ballsFaced,Number(p.out)) +
      Math.max(p.ballsBowled,p.bowled ? 1 : 0) + chances;
    return [{...p,points,impact:points/opportunities}];
  }).sort((a,b)=>b.points-a.points || a.playerId-b.playerId);
}

export function awardPlayers(state,bpo) {
  const players = Object.values(state.stats).map(p=>({...p,maidens:0}));
  const byId = new Map(players.map(p=>[p.playerId,p]));
  for (const card of state.cards.slice(0,2)) {
    let cost = 0, legal = 0;
    for (const e of card.events) {
      cost += e.batRuns + e.wides + e.noBalls;
      if (e.legal && ++legal === bpo) {
        if (!cost) byId.get(e.bowler).maidens++;
        cost = legal = 0;
      }
    }
  }
  return contenders(players);
}

export function winners(players,choice) {
  const best = players.find(p=>p.playerId===choice?.best) ?? players[0];
  const others = players.filter(p=>p!==best);
  const suar = choice?.fun && (others.find(p=>p.playerId===choice.suar) ??
    others.sort((a,b)=>a.impact-b.impact || a.points-b.points || a.playerId-b.playerId)[0]);
  return {best,suar};
}
