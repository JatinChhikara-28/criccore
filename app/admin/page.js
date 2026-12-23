"use client";

import {useEffect,useState} from "react";
import {Activity,Database,HardDrive,RefreshCw,ShieldCheck,UsersRound} from "lucide-react";
import Navbar from "@/Components/Navbar";
import Records from "./Records";
import "../dashboard.css";
import "../library/library.css";
import "../matches/matches.css";
import "./admin.css";

const sections={match:"Matches",series:"Series",tournament:"Tournaments",user:"Users",player:"Players",team:"Teams",session:"Sessions"};
const bytes=n=>n<1048576?Math.round(n/1024)+" KB":(n/1048576).toFixed(1)+" MB";

function Overview({stats:s,choose}) {
  if (!s) return <p role="status">Measuring database usage…</p>;
  if (s.error) return <p role="alert">{s.error}</p>;
  return <>
    <strong className="adminDatabase block rounded-full px-4 py-2 text-center bg-haze text-deep">
      {s.local?"Local PostgreSQL · Development":"Supabase · Live database"}
    </strong>
    <section className="adminMetrics">
      {[[UsersRound,"Users",s.users,s.suspended+" suspended","user"],[ShieldCheck,"Active sessions",s.sessions,"Review devices","session"],
        [Activity,"Matches",s.matches,s.live+" in progress","match"],[Database,"Players",s.players,s.teams+" teams","player"]]
        .map(([Icon,label,total,detail,key])=><button className="card" key={key} onClick={()=>choose(key)}>
          <span className="icon-tile"><Icon size={18}/></span><span>{label}</span>
          <strong>{total.toLocaleString()}</strong><small>{detail}</small>
        </button>)}
    </section>
    <div className="adminHealth">
      <section className="card">
        <div className="panel-head"><h2>Storage</h2><b>{bytes(s.bytes)}</b></div>
        <small>{s.local?"Local PostgreSQL":"Supabase"} · Tables and indexes · {s.deliveries.toLocaleString()} deliveries</small>
        {s.sizes.slice(0,4).map(t=><div className="usage" key={t.name}><span>{t.name}</span>
          <meter min="0" max={s.bytes||1} value={t.bytes}/><b>{bytes(t.bytes)}</b></div>)}
      </section>
      <section className="card">
        <div className="panel-head"><h2>Backup status</h2><HardDrive size={20}/></div>
        {["backup","verify"].map(key=>{
          const r=s.backups.find(b=>b.operation===key);
          return <div key={key} className="adminBackup">
            <b>{key==="backup"?"Encrypted snapshot":"Restore test"}</b>
            <span className={"badge "+(r?r.succeeded?"ok":"warn":"")}>{r?r.succeeded?"Passed":"Failed":"No report"}</span>
            {r && <small>{new Date(r.completedAt).toLocaleString()} {r.snapshotAt && " · Snapshot "+new Date(r.snapshotAt).toLocaleString()}</small>}
          </div>;
        })}
        <small>{s.local?"The Windows backup job covers Supabase. Check the hosted dashboard for its reports.":"Last reported by the Windows job. Check the timestamp to spot missed runs."}</small>
      </section>
    </div>
  </>;
}

function Summary({choose}) {
  const [stats,setStats]=useState(null);
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/admin?kind=overview",{cache:"no-store",signal:abort.signal})
      .then(r=>r.json()).then(setStats).catch(()=>{if(!abort.signal.aborted)setStats({error:"Could not load database usage."});});
    return ()=>abort.abort();
  },[]);
  return <Overview stats={stats} choose={choose}/>;
}

export default function Admin() {
  const [kind,choose]=useState("match");
  const [allowed,setAllowed]=useState(null);
  const [version,setVersion]=useState(0);
  const refresh=()=>setVersion(v=>v+1);
  return <div className="dashboard library matches adminPage">
    <Navbar onAdmin={setAllowed}/>
    <main>
      {allowed ? <>
        <section className="ribbed flex justify-between items-center flex-wrap gap-3">
          <div><span className="label">Administrator · All scorers</span><h1>Admin dashboard</h1>
            <p>Manage access, squads and match history across CricCore.</p></div>
          <button className="glass rounded-full inline-flex items-center gap-2 px-5 py-3" onClick={refresh}><RefreshCw size={16}/> Refresh</button>
        </section>
        <Summary key={version} choose={choose}/>
        <section className="card">
          <div className="choices adminTabs">{Object.entries(sections).map(([k,label])=>
            <button key={k} aria-pressed={kind===k} onClick={()=>choose(k)}>{label}</button>)}</div>
          <Records key={kind} kind={kind} title={sections[kind]} version={version} refresh={refresh}/>
        </section>
      </> : <p role="status">{allowed===null?"Checking access…":"Administrator access required."}</p>}
    </main>
  </div>;
}
