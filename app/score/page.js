"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Redo2, Undo2 } from "lucide-react";
import { Brand } from "@/Components/Navbar";
import ThemeSwitch from "@/Components/ThemeSwitch";
import { replay, rate, overs } from "@/lib/scoring.mjs";
import Keypad from "./Keypad";
import Share from "./Share";
import Awards from "./Awards";
import Scorecard, { Figures, notation } from "./Scorecard";
import "../dashboard.css";
import "../library/library.css";
import "../matches/matches.css";
import "./score.css";

function Console({data,setData}) {
  const {match,balls} = data;
  const state = useMemo(()=>replay(match,balls),[match,balls]);
  const abandoned = match.status === "ABANDONED";
  const readOnly = abandoned || match.locked;
  const {active:s} = state;
  const result=abandoned?"Match abandoned":state.result;
  const stats = s.figures ?? state.stats;
  const [editing,setEditing] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [uncertain,setUncertain] = useState(false);
  const size = match.ballsPerOver;
  const remaining = (s.superRound ? 1 : match.overs)*size - s.legal;
  const needed = s.target-s.total;
  const recent = s.events.filter(e => e.over === s.events.at(-1)?.over);
  function edit(event) {
    setEditing(event);
    setError("");
    if (event) document.getElementById("pad").scrollIntoView({block:"start"});
  }
  async function send(command) {
    if (busy || uncertain) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/score",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:match.id,revision:match.revision,command})});
      const next = await response.json();
      if (!response.ok) {
        setError(next.error);
        setUncertain(response.status===409 || response.status===401 || response.status>=500);
      }
      else {setData(next);setEditing(null);}
    } catch {
      setUncertain(true);
      setError("Save could not be confirmed. Reload before continuing.");
    } finally {setBusy(false);}
  }
  return <main>
    <div className="console">
      <div className="left">
        <section className="ribbed" aria-live="polite">
          <span className="label">{s.superRound ? "Super Over "+s.superRound+" · "+(s.target ? "Chase":"Batting first") : "Innings "+s.number+" · "+match.overs+" overs"}</span>
          <h1>{s.batting.name} <em className="accent">vs</em> {s.fielding.name}</h1>
          <p className="score">{s.total}<span className="text-haze">/{s.wickets}</span><small>{overs(s.legal,size)} overs</small></p>
          <p>{result || (s.target ? "Need "+needed+" from "+remaining+" balls" : remaining+" balls left")}</p>
          <div className="glass strip">
            <span>CRR <b>{rate(s.total,s.legal,size)}</b></span>
            {s.target && <span>Target <b>{s.target}</b></span>}
            {s.target && !result && <span>RRR <b>{rate(needed,remaining,size)}</b></span>}
            {s.free && !result && <b>Free hit</b>}
          </div>
        </section>
        <section className="card">
          <div className="strip"><span className="label">Over {(recent[0]?.over ?? 0)+1}</span>
            {recent.map(e => <span key={e.index} className={"chip "+(e.victim ? "out" : e.boundary ? "boundary" : "")}>{notation(e)}</span>)}
          </div>
          {!!s.events.length && <Figures card={s} match={match} stats={stats} current/>}
        </section>
      </div>
      {readOnly ? <section className="card">{result} · Read only</section> : <section id="pad" className="card pad">
        <div className="strip">
          <button disabled={!data.undo || busy || uncertain} onClick={() => send({type:"undo"})}><Undo2 size={16}/> Undo</button>
          <button disabled={!data.redo || busy || uncertain} onClick={() => send({type:"redo"})}><Redo2 size={16}/> Redo</button>
          <span className="meta ml-auto" role="status">{uncertain?"Check latest score":busy ? "Saving…" : "Saved · "+match.revision}</span>
        </div>
        {uncertain ? <button className="primary mt-4" onClick={()=>location.reload()}>Reload score</button> : <Keypad key={match.revision+"-"+(editing?.index ?? "live")}
          {...{state,match,editing,send,busy}} cancel={() => edit(null)}/>}
        {error && <p role="alert">{error}</p>}
      </section>}
    </div>
    {match.competitionId && <Link className="text-link" href={(match.tournament ? "/tournaments#" : "/series#")+match.competitionId}>Back to {match.tournament ? "tournament":"series"} · Match {match.number}</Link>}
    <Share matchId={match.id}/>
    {match.status==="FINISHED" && <Awards key={match.revision} {...{state,match,send}} busy={busy || uncertain || !!editing} awards={data.awards}/>}
    {readOnly && error && <p role="alert">{error}</p>}
    {readOnly && uncertain && <button className="primary" onClick={()=>location.reload()}>Reload score</button>}
    <Scorecard {...{state,match,busy}} edit={readOnly || uncertain ? null : edit}/>
  </main>;
}

function MatchScore({id}) {
  const [data,setData] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/score?id="+encodeURIComponent(id),{cache:"no-store",signal:controller.signal})
      .then(r => r.json()).then(setData)
      .catch(() => {if (!controller.signal.aborted) setData({error:"Unable to load the score. Please reload."});});
    return () => controller.abort();
  },[id]);
  return !data || data.error ? <p>{data?.error ?? "Loading score…"}</p> : <Console data={data} setData={setData}/>;
}

function SelectedMatch() {
  const id = useSearchParams().get("id");
  return <MatchScore key={id} id={id}/>;
}

export default function Score() {
  return <div className="dashboard library matches scoring">
    <header><Brand/><Link className="text-link" href="/matches">My matches</Link><ThemeSwitch/></header>
    <Suspense fallback={<p>Loading score…</p>}><SelectedMatch/></Suspense>
  </div>;
}
