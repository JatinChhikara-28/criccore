import { useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { rules } from "../../lib/ratings.mjs";
import "./rankings.css";

function Detail({p}) {
  const [id,select]=useState(null);
  const active=p.points.find(x=>x.matchId===id) ?? p.points.at(-1);
  return <article className="rankDetail card">
    <div className="statRow"><h2>{p.name}</h2><span className="ratingBadge">{p.rank?"Rank #"+p.rank:"Provisional · "+p.matches+"/5"}</span></div>
    <div className="rankAwards">
      {p.rank===1 && <span>Table leader</span>}
      {p.change>0 && <span>Climbed {p.change} {p.change===1?"place":"places"}</span>}
      {p.matches>=20 && <span>20+ matches</span>}
      {p.parts["Recent form"]>=320 && <span>In form</span>}
    </div>
    <p className="label">Rating history · oldest to newest</p>
    <div className="statRow"><strong>{active.score} / 1,000</strong>
      <Link href={"/score?id="+active.matchId}>{active.date} · vs {active.opponent} ↗</Link></div>
    <div className="statBars">
      {p.points.map(x=><button key={x.matchId} aria-label={x.date+" rating "+x.score}
        aria-pressed={x===active} onClick={()=>select(x.matchId)} onFocus={()=>select(x.matchId)}>
        <span style={{height:Math.max(3,x.score/10)+"%"}}/></button>).reverse()}
    </div>
    <p className="label">Points at selected match</p>
    {Object.entries(active.parts).map(([key,value],i)=><div key={key} className="ratingPart">
      <span>{key}</span><progress value={value} max={i<2?400:100}/><b>{value.toFixed(1)} / {i<2?400:100}</b>
    </div>)}
  </article>;
}

export default function Board({ratings,role}) {
  const [id,select]=useState(null);
  const [query,search]=useState("");
  const list=ratings.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const player=list.find(p=>p.playerId===id)??list[0];
  const podium=ratings.filter(p=>p.rank<=3);
  const leaders=podium.length?podium:ratings.slice(0,3);
  return <>
    {!!leaders.length && <section className="ribbed rankHero">
      <div className="statRow"><h2><Trophy size={20}/> {podium.length?"Podium":"Provisional leaders"}</h2>
        <span className="label">{role} · Out of 1,000</span></div>
      <div className="podium">
        {leaders.map(p=><button className="glass" key={p.playerId} onClick={()=>{search("");select(p.playerId);}}>
          <span className="gauge" style={{"--rating":p.score/10+"%"}}><b>{p.score}</b></span>
          <span><small>{p.rank?"#"+p.rank:"Provisional"}</small><strong>{p.name}</strong>
          {p.matches} {p.matches===1?"match":"matches"}</span>
        </button>)}
      </div>
    </section>}
    <div className="rankGrid">
      <section className="card">
        <div className="statRow"><h2>Standings</h2><input type="search" aria-label="Search rankings" placeholder="Find a player" value={query} onChange={e=>search(e.target.value)}/></div>
        <div className="rankList">
          <div className="label"><span>Rank</span><span>Player</span><span>Change</span><span>Rating</span></div>
          {list.map(p=><button key={p.playerId} aria-pressed={p===player} onClick={()=>select(p.playerId)}>
            <span>{p.rank?"#"+p.rank:"P"}</span><b>{p.name}</b>
            <span>{p.provisional?"—":p.change===null?"New":p.change===0?"–":p.change>0?"↑ "+p.change:"↓ "+(-p.change)}</span>
            <strong>{p.score}</strong>
          </button>)}
        </div>
        {!list.length && <p>{ratings.length?"No matching names.":"No qualifying performances in this selection."}</p>}
        <p className="meta mt-4">P = provisional until five matches. Change is measured against the standings before the latest match.</p>
      </section>
      {player && <Detail key={player.playerId+role} p={player}/>}
    </div>
    <details className="card rankingRules">
      <summary>How {role.toLowerCase()} ratings work</summary>
      <p>{rules[role]}</p>
      {role==="All-rounder" && <p>{rules.Batter} {rules.Bowler}</p>}
      <p>Each performance is scored from 0 to 1. Career earns up to 400 points for the mean. Recent form earns up to 400 for the mean of the last five performances.</p>
      <p>Consistency earns up to 100 for the mean minus the population standard deviation, floored at zero and scaled from zero at one performance to full weight at five. All-rounders combine the two disciplines by geometric mean for each component.</p>
      <p>Every completed appearance adds 5 experience points up to 100. The total is rounded once. Equal ratings share a rank. Only completed matches in the selected filters count, excluding Super Overs. Corrections rebuild the timeline in match date order.</p>
    </details>
  </>;
}
