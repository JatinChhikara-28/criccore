import { useState } from "react";
import { Pencil } from "lucide-react";
import { duck } from "@/lib/awards.mjs";
import { exits,overs,rate } from "@/lib/scoring.mjs";

export function notation(e) {
  const b = e.ball;
  if (e.retired) return exits[b.dismissal];
  return [e.wides ? e.wides+"wd" : e.noBalls ? e.noBalls+"nb" : "",
    e.byes ? e.byes+"b" : e.legByes ? e.legByes+"lb" : e.batRuns || (e.total ? "" : "0"),
    b.dismissal && "W", b.drop && "Drop"].filter(Boolean).join(" + ");
}

function Graphs({card,match}) {
  const groups = [];
  for (const e of card.events) {
    if (e.retired) continue;
    groups[e.over] = (groups[e.over] || 0) + e.total;
  }
  if (!groups.length) return null;
  const peak = Math.max(1,...groups);
  let sum = 0;
  const points = groups.map((runs,i) => {
    sum += runs;
    return [(i+1)*400/groups.length,110-sum*100/Math.max(card.total,1)].join(",");
  });
  return <div className="graphs">
    <div><h3>Runs per over</h3>
      <div className="overbars">{groups.map((runs,i) =>
        <div key={i} title={"Over "+(i+1)}><b>{runs}</b>
          <i style={{height:Math.max(2,82*runs/peak)}}/><small>{i+1}</small>
        </div>)}</div>
    </div>
    <div><h3>Innings progress</h3>
      <svg role="img" aria-label={card.total+" runs after "+overs(card.legal,match.ballsPerOver)+" overs"} viewBox="0 0 400 120" preserveAspectRatio="none">
        <defs><linearGradient id="fill" x2="0" y2="1">
          <stop stopColor="#668aff" stopOpacity=".55"/><stop offset="1" stopColor="#668aff" stopOpacity="0"/>
        </linearGradient></defs>
        <polygon points={"0,110 "+points.join(" ")+" 400,115 0,115"} fill="url(#fill)"/>
        <polyline points={"0,110 "+points.join(" ")} stroke="currentColor" strokeWidth="3" fill="none"/>
      </svg>
      <small>0 → {card.total} runs · {overs(card.legal,match.ballsPerOver)} overs</small>
    </div>
  </div>;
}

export function Figures({card,match,stats,current=false}) {
  const batting = card.batting.players.map(p => stats[p.playerId]).filter(p =>
    current ? [card.striker,card.partner].includes(p.playerId) : p.batted);
  const bowling = card.fielding.players.map(p => stats[p.playerId]).filter(p =>
    current ? p.playerId === (card.bowler ?? card.previous) : p.bowled);
  return <>
    <div className="scroll"><table>
      <thead><tr><th>Batting</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
      <tbody>{batting.map(p => <tr key={p.playerId}>
        <td>{p.name}{card.striker === p.playerId && !card.ended && " *"}
          {duck(p) && <span className="awardIcon duck" role="img" aria-label="Duck" title="Duck · dismissed for zero"/>}
          <small>{p.hurt ? "Retired hurt" : exits[p.dismissal]}</small></td>
        <td>{p.runs}</td><td>{p.ballsFaced}</td><td>{p.fours}</td><td>{p.sixes}</td><td>{rate(p.runs,p.ballsFaced,100)}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="scroll"><table>
      <thead><tr><th>Bowling</th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
      <tbody>{bowling.map(p => <tr key={p.playerId}>
        <td>{p.name}</td><td>{overs(p.ballsBowled,match.ballsPerOver)}</td>
        <td>{p.conceded}</td><td>{p.wickets}</td><td>{rate(p.conceded,p.ballsBowled,match.ballsPerOver)}</td>
      </tr>)}</tbody>
    </table></div>
  </>;
}

export default function Scorecard({state,match,edit,busy}) {
  const [selected,setSelected] = useState(null);
  const card = state.cards.find(c => c.number === selected) ?? state.active;
  const stats = card.figures ?? state.stats;
  const {wides,noBalls,byes,legByes} = card.extras;
  return <section className="card scorecard">
    <div className="panel-head"><h2>Scorecard</h2><div className="choices">
      {state.cards.map(c => <button key={c.number} aria-pressed={card === c}
        onClick={() => setSelected(c.number)}>{c.superRound ? "SO "+c.superRound+" · " : ""}{c.batting.name} · {c.total}/{c.wickets}</button>)}
    </div></div>
    <Figures {...{match,card,stats}}/>
    <p className="extras"><b>Extras {wides+noBalls+byes+legByes}</b> · Wides {wides} · No-balls {noBalls} · Byes {byes} · Leg byes {legByes}</p>
    <Graphs {...{match,card}}/>
    <div className="graphs">
      <div><h3>Partnerships</h3>
        {card.stands.map((p,i) => <p key={i}>{p.players.map(id => stats[id].name).join(" & ")} · <b>{p.runs}</b> ({p.balls})</p>)}
        {!card.stands.length && "No partnerships yet"}
      </div>
      <div><h3>Fall of wickets</h3>
        {card.falls.map((p,i) => <p key={i}><b>{p.total}/{i+1}</b> · {stats[p.player].name} ({overs(p.legal,match.ballsPerOver)})</p>)}
        {!card.falls.length && "No wickets yet"}
      </div>
    </div>
    <h3>Delivery history</h3>
    {!card.events.length && "No deliveries yet"}
    <div className="timeline">
      {card.events.toReversed().map(e => <div key={e.index}>
        <span className="label">{e.retired ? "—" : e.label}</span>
        <span className="grow">{stats[e.bowler].name} to {stats[e.striker].name}
          <small>{e.victim && stats[e.victim].name+" · "+exits[e.ball.dismissal]}
            {e.ball.fielder && " · "+stats[e.ball.fielder].name}
            {e.ball.drop && " Dropped by "+stats[e.ball.drop].name}</small>
        </span>
        <b>{notation(e)}</b>
        {edit && <button className="round" disabled={busy} aria-label={"Edit delivery "+(e.index+1)} onClick={() => edit(e)}><Pencil size={15}/></button>}
      </div>)}
    </div>
  </section>;
}
