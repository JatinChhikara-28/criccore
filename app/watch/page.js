"use client";

import { useLive } from "@/lib/useLive";
import { exits, overs, rate } from "@/lib/scoring.mjs";
import { Brand } from "@/Components/Navbar";
import ThemeSwitch from "@/Components/ThemeSwitch";
import Scorecard from "../score/Scorecard";
import Awards from "../score/Awards";
import "../dashboard.css";
import "../library/library.css";
import "../matches/matches.css";
import "../score/score.css";

function commentary(e,stats) {
  const {dismissal,drop,fielder} = e.ball;
  const name = id => stats[id].name;
  if (e.retired) return name(e.victim)+" · "+exits[dismissal]+". No ball bowled.";
  const parts = [];
  if (e.free) parts.push("Free hit");
  if (e.noBalls) parts.push("No-ball (+"+e.noBalls+")");
  if (e.wides) parts.push(e.wides === 1 ? "Wide" : e.wides+" wides");
  if (drop) parts.push("Dropped by "+name(drop));
  if (e.legByes) parts.push(e.legByes+" leg bye"+(e.legByes === 1 ? "" : "s"));
  if (e.byes) parts.push(e.byes+" bye"+(e.byes === 1 ? "" : "s"));
  if (e.batRuns) parts.push(e.boundary ? (e.batRuns === 6 ? "Six!" : "Four!") :
    e.batRuns+" run"+(e.batRuns === 1 ? "" : "s"));
  if (dismissal) parts.push(name(e.victim)+" out · "+exits[dismissal]+(fielder ? " by "+name(fielder) : ""));
  if (!dismissal && !e.total) parts.push("Dot ball");
  return name(e.bowler)+" to "+name(e.striker)+" — "+parts.join(" · ");
}

function Broadcast({match,state,awards}) {
  const {active:s,stats,result} = state;
  const size = match.ballsPerOver;
  const left = (s.superRound ? 1 : match.overs)*size-s.legal;
  return <main>
    <div className="console">
      <section className="ribbed" aria-live="polite">
        <span className="label">{match.status} · {s.superRound ? "Super Over "+s.superRound : "Innings "+s.number+" · "+match.overs+" overs"}</span>
        <h1>{s.batting.name} <em className="accent">vs</em> {s.fielding.name}</h1>
        <p className="score">{s.total}<span className="text-haze">/{s.wickets}</span><small>{overs(s.legal,size)} overs</small></p>
        <p>{result || (s.target ? "Need "+(s.target-s.total)+" runs from "+left+" balls" : left+" balls left")}</p>
        <div className="glass strip">
          <span>CRR <b>{rate(s.total,s.legal,size)}</b></span>
          {s.target && <span>Target <b>{s.target}</b></span>}
          {s.target && !result && <span>RRR <b>{rate(s.target-s.total,left,size)}</b></span>}
          {s.free && !result && <b>Free hit</b>}
        </div>
      </section>
      <section className="card">
        <h2>Ball-by-ball commentary</h2>
        {!state.cards[0].events.length && <p className="meta">Waiting for the first delivery.</p>}
        <div className="timeline" style={{maxHeight:315}} aria-live="polite">
          {state.cards.toReversed().map(card => <section key={card.number}>
            <h3>{card.batting.name} · Innings {card.number}</h3>
            {card.events.toReversed().map(e => <div key={e.index} className="flex gap-3 py-3 border-t border-current/10">
              <span className="label">{e.retired ? "—" : e.label}</span>
              <p className="grow">{commentary(e,stats)}</p><b>{e.score}</b>
            </div>)}
          </section>)}
        </div>
      </section>
    </div>
    {match.status==="FINISHED" && <Awards {...{match,state,awards}}/>}
    <Scorecard state={state} match={match}/>
  </main>;
}

export default function Watch() {
  const live = useLive(true);
  return <div className="dashboard library matches scoring">
    <header><Brand/><span className="label">Spectator</span><ThemeSwitch/></header>
    {live.state ? <Broadcast {...live}/> : <section className="card" role="status">
      {live.closed ? "This link is invalid or has been revoked." : live.offline ? "Connection interrupted. Reconnecting…" : "Connecting to the match…"}
    </section>}
  </div>;
}
