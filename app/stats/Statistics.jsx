"use client";

import { useState, useMemo, useSyncExternalStore, useEffect } from "react";
import { standings } from "../../lib/ratings.mjs";
import { useLive } from "../../lib/useLive";
import Board from "../rankings/Board";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar,{ Brand } from "../../Components/Navbar";
import { careers } from "../../lib/statistics.mjs";
import Profile,{ disciplines, display } from "./Profile";
import "../dashboard.css";
import "./stats.css";

const subscribe = () => () => {};
const defaults = {Batter:"runs",Bowler:"wickets","All-rounder":"runs",Fielder:"catches"};
function day(date,local) {
  const d = new Date(date);
  if (local) d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
  return d.toISOString().slice(0,10);
}

function Filters({rows,f,set}) {
  const choices = useMemo(()=>{
    const options={team:new Map(),format:new Map(),series:new Map(),tournament:new Map()};
    for(const r of rows) {
      options.team.set(r.teamId,r.team);
      options.format.set(r.format,r.format);
      const c=r.competition;
      if(c) options[c.format==="SERIES"?"series":"tournament"].set(c.id,c.name);
    }
    return options;
  },[rows]);
  function change(key,value) {
    const next={...f,[key]:value};
    if (key==="series") next.tournament="";
    if (key==="tournament") next.series="";
    set(next);
  }
  return <div className="statFilters">
    {Object.entries(choices).map(([k,map])=><label key={k}>{k}
      <select value={f[k]||""} onChange={e=>change(k,e.target.value)}>
        <option value="">All</option>
        {[...map].map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>)}
    {["from","to"].map(k=><label key={k}>{k}<input type="date" value={f[k]||""}
      onChange={e=>change(k,e.target.value)}/></label>)}
    <button onClick={()=>set({})}>Reset filters</button>
  </div>;
}

function compare(a,b,key) {
  if (a[key]==null || b[key]==null) return 0;
  if (key==="best") {
    const [w,r]=a.best.split("/").map(Number), [x,y]=b.best.split("/").map(Number);
    return w-x || y-r;
  }
  return key==="name" ? a.name.localeCompare(b.name) : a[key]-b[key];
}

function Refresh({version}) {
  const live=useLive(false,true);
  const router=useRouter();
  useEffect(()=>{
    if(live.closed || (live.version && live.version!==version)) router.refresh();
  },[live,router,version]);
  return live.offline ? <p role="status">Reconnecting to match updates…</p> : null;
}

export default function Statistics({rows,signedIn,rankings,version}) {
  const local=useSyncExternalStore(subscribe,()=>true,()=>false);
  const [role,setRole]=useState("Batter");
  const [filters,setFilters]=useState({});
  const [query,search]=useState("");
  const [first,pick]=useState("");
  const [second,pair]=useState("");
  const [sort,order]=useState({key:"runs",dir:-1});
  const players=useMemo(()=>careers(rows.map(r=>({...r,day:day(r.date,local)})),filters)
    .sort((a,b)=>a.name.localeCompare(b.name)),[rows,filters,local]);
  const ratings=useMemo(()=>standings(players,role),[players,role]);
  const sorted=players.toSorted((a,b)=>Number(a[sort.key]==null)-Number(b[sort.key]==null) ||
    sort.dir*compare(a,b,sort.key));
  const list=sorted.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const a=players.find(p=>String(p.playerId)===first) ?? sorted[0];
  const b=players.find(p=>String(p.playerId)===second && p!==a);
  const columns=disciplines[role];
  const options=players.map(p=><option key={p.playerId} value={p.playerId}>{p.name} · #{p.playerId}</option>);
  function select(id) {
    if(id===second) pair("");
    pick(id);
  }
  return <div className="dashboard statistics">
    <Navbar active={rankings?"Rankings":"Stats"}/>
    <main>
      {signedIn && <Refresh version={version}/>}
      <section className="card">
        <div className="statRow">
          <h1>Player <em className="accent">{rankings?"rankings":"stats"}</em></h1>
          <div className="statTabs">{Object.keys(disciplines).map(k=><button key={k} aria-pressed={role===k}
            onClick={()=>{setRole(k);order({key:defaults[k],dir:-1});}}>{k}</button>)}</div>
        </div>
        {!!rows.length && <Filters rows={rows} f={filters} set={setFilters}/>}
      </section>
      {!a ? <section className="card"><h2>{!signedIn?"Sign in to view your players":!rows.length?"No completed matches yet":
        filters.from>filters.to?"Choose an end date on or after the start date":"No players match these filters"}</h2>
        {!rows.length && <Link className="text-link" href={signedIn?"/matches":"/library"}>{signedIn?"Browse matches":"Sign in"}</Link>}</section> :
      rankings ? <Board ratings={ratings} role={role}/> : <>
        <div className="statPicks">
          <label>Player<select value={a.playerId} onChange={e=>select(e.target.value)}>{options}</select></label>
          <label>Compare with<select value={b?.playerId??""} onChange={e=>{pick(String(a.playerId));pair(e.target.value);}}>
            <option value="">No comparison</option>{options.filter(o=>o.props.value!==a.playerId)}</select></label>
        </div>
        <div id="profiles" className={b?"paired":"solo"}>
          {[a,b].filter(Boolean).map(p=><Profile key={p.playerId+role} {...{p,role,columns}} rating={ratings.find(r=>r.playerId===p.playerId)}/>)}
        </div>
        <section className="card">
          <div className="statRow"><h2>All players · {list.length}</h2>
            <input type="search" aria-label="Search players" placeholder="Search players" value={query} onChange={e=>search(e.target.value)}/></div>
          <div className="statScroll"><table><thead><tr>
            {Object.entries({name:"Player",matches:"Matches",...columns}).map(([k,title])=>
              <th key={k} aria-sort={sort.key===k?(sort.dir===1?"ascending":"descending"):"none"}>
                <button onClick={()=>order({key:k,dir:sort.key===k?-sort.dir:k==="name"?1:-1})}>
                  {title}{sort.key===k?(sort.dir===1?" ↑":" ↓"):""}</button></th>)}
          </tr></thead><tbody>{list.map(p=><tr key={p.playerId} data-chosen={a===p||b===p}>
            <td><button onClick={()=>{select(String(p.playerId));document.getElementById("profiles").scrollIntoView();}}>{p.name}</button></td>
            <td>{p.matches}</td>{Object.keys(columns).map(k=><td key={k}>{display(p,k)}</td>)}
          </tr>)}</tbody></table></div>
          {!list.length && <p>No matching names.</p>}
          <details><summary>How stats are counted</summary>
            <p>Completed matches only, excluding Super Overs. Dates use local match start dates. Recent innings appear newest first. * means not out. A dash means no qualifying innings or a zero denominator.</p>
            <p>Batting dots count balls faced without bat runs. Bowling dots count legal balls with no team runs. A maiden is a full over with no runs charged to the bowler. Mixed over lengths use decimal over equivalents (eq).</p>
            <p>Catch % counts catches out of catches and drops. Overall % includes run-outs as successful chances. C, D and RO stand for catches, drops and run-outs.</p>
          </details>
        </section>
      </>}
    </main>
    <footer><Brand/><Link href="/library">Player library</Link></footer>
  </div>;
}
