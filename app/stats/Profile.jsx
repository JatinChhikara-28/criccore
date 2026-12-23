import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { roles } from "../../lib/roles";

const batting = {innings:"Innings",runs:"Runs",ballsFaced:"Balls faced",average:"Batting avg",strike:"Strike rate",
  highest:"High score",notOuts:"Not outs",fours:"Fours",sixes:"Sixes",fifties:"50s",hundreds:"100s",batDotPct:"Bat dot %"};
const bowling = {overs:"Overs",wickets:"Wickets",conceded:"Conceded",bowlAverage:"Bowling avg",economy:"Economy",
  best:"Best figures",bowlStrike:"Bowling SR",maidens:"Maidens",five:"5W hauls",bowlDotPct:"Bowl dot %"};
const fielding = {catches:"Catches",drops:"Drops",runOuts:"Run-outs",catchPct:"Catch %",efficiency:"Overall %"};
export const disciplines = {Batter:batting,Bowler:bowling,"All-rounder":{...batting,...bowling},Fielder:fielding};
export function display(p,k) {
  if (p[k]==null) return "—";
  if (k==="overs") return p.oversLabel;
  if (k==="highest") return p[k]+(p.unbeaten?"*":"");
  if (k.endsWith("Pct") || k==="efficiency") return p[k].toFixed(1)+"%";
  if (["average","strike","bowlAverage","economy","bowlStrike"].includes(k)) return p[k].toFixed(2);
  return p[k];
}

function Trend({p,metrics}) {
  const [choice,choose] = useState(metrics[0]);
  const [selected,select] = useState(null);
  const [total,toggle] = useState(false);
  const metric = metrics.includes(choice) ? choice : metrics[0];
  const data = p.history.filter(r => metric==="runs" ? r.batted : metric==="wickets" ? r.bowled : true).reverse();
  const values = [];
  for (const r of data) values.push(r[metric]+(total ? values.at(-1)??0 : 0));
  const max = Math.max(1,...values);
  const i = data.some(r => r.matchId===selected) ? data.findIndex(r => r.matchId===selected) : data.length-1;
  const focus = data[i];
  return <div className="trend ribbed">
    <div className="statRow">
      <select aria-label="Chart metric" value={metric} onChange={e=>choose(e.target.value)}>
        {metrics.map(k=><option value={k} key={k}>{({...batting,...bowling,...fielding})[k]}</option>)}
      </select>
      <button className="glass" aria-pressed={total} onClick={()=>toggle(!total)}>{total?"Cumulative":"Per match"}</button>
    </div>
    {focus ? <>
      <div className="statRead"><strong>{values[i]}</strong><span>{focus.day}<br/>vs {focus.opponent}</span>
        <Link aria-label="Open chart scorecard" href={"/score?id="+focus.matchId}><ArrowUpRight/></Link></div>
      <div className="statBars" aria-label="Performances from oldest to newest">
        {data.map((r,j)=><button key={r.matchId} aria-pressed={j===i}
          aria-label={r.day+" vs "+r.opponent+" · "+values[j]}
          onFocus={()=>select(r.matchId)} onMouseEnter={()=>select(r.matchId)} onClick={()=>select(r.matchId)}>
          <span style={{height:Math.max(5,values[j]*100/max)+"%"}}/></button>).reverse()}
      </div>
    </> : <p>No performances for this metric.</p>}
  </div>;
}

function Recent({p,kind}) {
  const data = p.history.filter(r => kind==="Batting" ? r.batted : kind==="Bowling" ? r.bowled : true).slice(0,5);
  return <div className="recentStats">
    <p className="label">{kind} · Last five</p>
    {data.length===0 && <small>No innings recorded</small>}
    {data.map(r=><Link key={r.matchId} href={"/score?id="+r.matchId}>
      <small>{r.day}</small><span>vs {r.opponent}</span>
      <b>{kind==="Batting" ? r.runs+(r.out?"":"*")+" ("+r.ballsFaced+")" : kind==="Bowling" ?
        r.wickets+"/"+r.conceded : r.catches+" C · "+r.drops+" D · "+r.runOuts+" RO"}</b><ArrowUpRight size={15}/>
    </Link>)}
  </div>;
}

export default function Profile({p,role,columns,rating}) {
  const teams = new Set(p.history.map(r=>r.teamId)).size;
  const metrics = role==="Fielder" ? ["catches","runOuts","drops"] :
    role==="Batter" ? ["runs"] : role==="Bowler" ? ["wickets"] : ["runs","wickets"];
  return <article className="card playerStats">
    <strong className="ratingBadge">{rating ? (rating.rank?"#"+rating.rank:"Provisional")+" · "+rating.score+" / 1,000" : "Unrated"}</strong>
    <div><h2>{p.name}</h2><span>{roles[p.role]} · {p.matches} {p.matches===1?"match":"matches"} · {teams} {teams===1?"team":"teams"}</span></div>
    <div className="flex flex-wrap gap-2 my-3">
      {Object.entries({"Player of the Match":p.awards,Ducks:p.ducks,"Golden ducks":p.goldenDucks}).map(([label,count])=>
        <span key={label} className="rounded-full bg-indigo-400/15 px-3 py-2 text-sm">{label} <b>{count}</b></span>)}
    </div>
    <div className="profileBody">
      <Trend p={p} metrics={metrics}/>
      <dl>{Object.entries(columns).map(([k,label])=><div key={k}><dt>{label}</dt><dd>{display(p,k)}</dd></div>)}</dl>
    </div>
    <div className="statRecentGrid">
      {metrics.includes("runs") && <Recent p={p} kind="Batting"/>}
      {metrics.includes("wickets") && <Recent p={p} kind="Bowling"/>}
      {role==="Fielder" && <Recent p={p} kind="Fielding"/>}
    </div>
  </article>;
}
