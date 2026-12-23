"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Play, Plus, Trophy } from "lucide-react";
import Navbar from "@/Components/Navbar";
import DeleteRecord from "@/Components/DeleteRecord";
import MatchForm from "@/Components/MatchForm";
import { battingSide } from "@/lib/matchSetup";
import "../dashboard.css";
import "../library/library.css";
import "./matches.css";

const matchButton = "glass rounded-full inline-flex gap-2 items-center px-5 py-3";

function Saved({match:m,admin}) {
  const completed = ["FINISHED","ABANDONED"].includes(m.status);
  const Icon = completed ? ClipboardList : Play;
  const team = side => m.teams.find(t => t.side === side)?.name;
  return <article className="card"><details>
    <summary><b>{team(1)} vs {team(2)}</b>
      {m.teams.some(t=>t.score && t.score!=="—") && <span className="archiveScore">
        {m.teams.map(t=><span key={t.side}>{t.name} <strong>{t.score}</strong></span>)}
      </span>}
      <small>{new Date(m.scheduledAt).toLocaleDateString()} · {m.format} · {m.overs} overs · {m.status}</small>
    </summary>
    {m.tossSide && <p>{m.virtualToss ? "Coin flip" : "Manual toss"} · {team(m.tossSide)} chose to {m.decision.toLowerCase()}. {team(battingSide(m))} bat first.</p>}
    <p>{m.ballsPerOver} balls per over · Wide +{m.widePenalty} · No-ball +{m.noBallPenalty} · Bowler limit {m.bowlerLimit ?? "off"} · Free hit {m.freeHit ? "on":"off"} · Last man {m.lastMan ? "on":"off"}</p>
    {m.teams.map(t => <p key={t.side}><b>{t.name} ({t.players.length})</b> · {t.players.map(p => p.name).join(", ")}</p>)}
  </details>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Link className={matchButton} href={"/score?id="+m.id}>
        <Icon size={17} aria-hidden="true"/>
        {completed ? "View scorecard" : m.status === "SCHEDULED" ? "Start match" : "Resume scoring"}
      </Link>
      {m.result && <p>{m.result}</p>}
      {admin && <DeleteRecord kind="match" id={m.id} locked={m.locked}/>}
    </div>
  </article>;
}

export default function Matches() {
  const [admin,setAdmin]=useState(false);
  const [data,setData] = useState(null);
  const [creating,setCreating] = useState(false);
  const [saved,setSaved] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/matches",{cache:"no-store",signal:controller.signal})
      .then(r => r.json()).then(value => {
        setData(value);
        setCreating(location.hash === "#new");
      }).catch(() => {if (!controller.signal.aborted) setData({error:"Unable to load matches. Reload to retry."});});
    return () => controller.abort();
  },[]);
  function show(create) {
    history.replaceState(null,"",create ? "#new" : "/matches");
    setCreating(create);
    window.scrollTo(0,0);
  }
  return <div className="dashboard library matches">
    <Navbar active="Match" onAdmin={setAdmin}/>
    <main>
      <section className="ribbed flex items-center justify-between flex-wrap gap-4">
        <div><span className="label">Match centre</span><h1>{creating ? "New match" : "My matches"}</h1></div>
        {data?.matches && <button className={matchButton} onClick={() => {setSaved(null);show(!creating);}}>
          {creating ? <><Trophy size={17}/> My matches</> : <><Plus size={17}/> New match</>}
        </button>}
      </section>
      {!data ? <p>Loading matches…</p> : data.error ? <section className="card">
        <h2>{data.error}</h2><a href={creating ? "/library#new-match" : "/library#matches"} className="text-link">Sign in or create account</a>
      </section> : creating ? <MatchForm data={data} cancel={() => show(false)} done={match => {
        setSaved(match.id);
        setData({...data,matches:[match,...data.matches]});
        show(false);
        fetch("/api/matches",{cache:"no-store"}).then(r => r.json()).then(setData).catch(() => {});
      }}/> : <>
        {saved && <p role="status">Match saved. Expand the fixture to review both squads and rules.</p>}
        {!data.matches.length && <section className="card"><h2>No matches yet</h2><p>Create your first fixture to see it here.</p></section>}
        {data.matches.map(match => <Saved match={match} admin={admin} key={match.id}/>)}
      </>}
    </main>
  </div>;
}
