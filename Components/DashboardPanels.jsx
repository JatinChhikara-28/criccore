import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";

function Picker({name,value,onChange,items}) {
  return <label className="picker">
    <select aria-label={name} value={value} onChange={e => onChange(e.target.value)}>
      {items.map(item => <option key={item}>{item}</option>)}
    </select><ChevronDown size={14}/>
  </label>;
}

export function History({filter,onFilter,fixtures}) {
  const [all,setAll] = useState(false);
  const rows = fixtures.filter(m => filter === "All" || m.type === filter);
  return <section className="card history" id="matches">
    <div className="panel-head">
      <h2>Recent matches</h2>
      <Picker name="Match type" value={filter} onChange={onFilter} items={["All","Match","Series","Tournament"]}/>
    </div>
    {!rows.length && <p className="meta mt-5">No matches in this view yet.</p>}
    {rows.slice(0,all ? rows.length : 3).map(m =>
      <Link href={"/score?id="+m.id} key={m.id} className="fixture">
        <div className="meta">{new Date(m.scheduledAt).toLocaleDateString(undefined,{day:"numeric",month:"short"})}<br/>{m.event}</div>
        <div className="teams">{m.teams.map(t => <p key={t.name}>{t.name} <b>{t.score}</b></p>)}</div>
        <span className="result">{m.result || m.status}</span>
      </Link>
    )}
    {rows.length > 3 && <button className="text-link" onClick={() => setAll(!all)}>
      {all ? "Show less" : "View all matches"} <ArrowUpRight size={15}/>
    </button>}
  </section>;
}

const categories = {
  Batters:{discipline:"BATTING",metric:"Runs",eligible:r => r.batted,value:r => r.runs},
  Bowlers:{discipline:"BOWLING",metric:"Wickets",eligible:r => r.bowled,value:r => r.wickets},
  "All-rounders":{discipline:"ALL_ROUNDER",metric:"Runs",eligible:r => r.batted && r.bowled,value:r => r.runs},
  Fielders:{discipline:"FIELDING",metric:"Catches and run-outs",eligible:() => true,value:r => r.catches+r.runOuts},
};

function leaders(people,category) {
  const {metric,eligible,value,discipline} = categories[category];
  return people.map(p => {
    const values = p.records.filter(eligible).map(value);
    const rating = p.rankings.find(r => r.discipline === discipline)?.score;
    return {id:p.id,name:p.name,values,metric,total:values.reduce((a,b)=>a+b,0),rating};
  }).filter(p => p.values.length).sort((a,b) => (b.rating ?? -1)-(a.rating ?? -1) || b.total-a.total || a.name.localeCompare(b.name));
}

export function Rankings({people}) {
  const [role,setRole] = useState("Batters");
  const rows = people.flatMap(p => p.rankings.filter(r=>r.discipline===categories[role].discipline)
    .map(r=>({...r,name:p.name,id:p.id}))).sort((a,b)=>
      (a.rank??Infinity)-(b.rank??Infinity)||b.score-a.score||a.name.localeCompare(b.name));
  return <section className="card" id="rankings">
    <div className="panel-head">
      <h2><Link href="/rankings">Rankings ↗</Link></h2>
      <Picker name="Ranking category" value={role} onChange={setRole} items={Object.keys(categories)}/>
    </div>
    {rows.slice(0,3).map(p =>
      <div className="person" key={p.id}>
        <span className="label">{p.rank?"#"+p.rank:"P"}</span>
        <span className="icon-tile">{p.name.split(/\s+/).slice(0,2).map(word => word[0]).join("")}</span>
        <b className="grow">{p.name}</b><b>{p.score}</b>
      </div>)}
    <p className="meta mt-4">{!rows.length ? "No qualifying performances yet." : "Out of 1,000 · P = provisional"}</p>
  </section>;
}

export function Performance({people}) {
  const [role,setRole] = useState("Batters");
  const player = leaders(people,role)[0];
  const values = player?.values.slice(0,5).reverse() ?? [];
  return <section className="card" id="stats">
    <div className="panel-head">
      <h2>Top performers</h2>
      <Picker name="Performance category" value={role} onChange={setRole} items={Object.keys(categories)}/>
    </div>
    {!player ? <p className="meta mt-5">No performances recorded yet.</p> : <>
      <p className="font-semibold mt-5">{player.name}</p>
      <p className="meta">{player.metric} · Recent performances</p>
      <div className="bars">
        {values.map((value,i) => <div key={i}>
          <b>{value}</b><span style={{height:Math.max(2,value/Math.max(1,...values)*86)}}/>
          <small>{i === values.length-1 ? "Latest" : "M"+(i+1)}</small>
        </div>)}
      </div>
    </>}
  </section>;
}
