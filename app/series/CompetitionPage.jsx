"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Navbar from "@/Components/Navbar";
import DeleteRecord from "@/Components/DeleteRecord";
import { Standings } from "../tournaments/Options";
import { modes } from "@/lib/tournament.mjs";
import MatchForm from "@/Components/MatchForm";
import Planner, { FixtureFields } from "./Planner";
import "../dashboard.css";
import "../library/library.css";
import "../matches/matches.css";
import "./series.css";

function Summary({series:s,tournament}) {
  const {records:r,individuals:people} = s;
  const [metric,setMetric] = useState("score");
  const columns = {score:"Award points",runs:"Runs",wickets:"Wickets",catches:"Catches",runOuts:"Run-outs"};
  const leaders = [["Most runs","runs"],["Most wickets","wickets"],["Most catches","catches"]].map(([label,key]) => {
    const best = people.reduce((max,p) => Math.max(max,p[key]),0);
    return [label,best ? people.filter(p => p[key] === best).map(p => p.name).join(", ")+" · "+best : "—"];
  });
  return <>
    {!tournament && <section className="card">
      <h2>Standings</h2>
      <p className="meta">Win {s.points.win} · Tie {s.points.tie} · Loss {s.points.loss} · Abandoned {s.points.abandoned} · Tiebreak {s.points.nrr ? "NRR, then wins" : "wins"}</p>
      <div className="scroll"><table>
        <thead><tr>{["Team","P","W","L","T","Abn","NRR","Pts"].map(key => <th key={key}>{key}</th>)}</tr></thead>
        <tbody>{s.standings.map(t => <tr key={t.id}><td>{t.name}</td>
          {[t.played,t.win,t.loss,t.tie,t.abandoned,t.nrr.toFixed(3),t.points].map((v,i) => <td key={i}>{v}</td>)}
        </tr>)}</tbody>
      </table></div>
    </section>}
    <section className="card">
      <h2>{tournament ? "Tournament":"Series"} records</h2>
      <p className="meta">Completed games only. Abandoned games earn points but do not affect net run rate or awards.</p>
      <div className="squads">
        {[...leaders,["Highest score",r.bat && r.bat.name+" · "+r.bat.runs+" (#"+r.bat.number+")"],
          ["Best bowling",r.bowl && r.bowl.name+" · "+r.bowl.wickets+"/"+r.bowl.conceded+" (#"+r.bowl.number+")"],
          ["Highest total",r.team && r.team.name+" · "+r.team.runs+" (#"+r.team.number+")"]].map(([title,value]) =>
          <div key={title}><small>{title}</small><b>{value ?? "—"}</b></div>)}
      </div>
      <h3>Player of the {tournament ? "Tournament":"Series"}</h3>
      <p>{s.awards.join(" & ") || (s.finished ? "No completed games" : "Awarded after the final match")}</p>
      <small>1 point per run, 25 per wicket and 10 per catch or run-out. Equal leaders share the award.</small>
      <div className="panel-head">
        <h3>Player performances</h3>
        {tournament && <select aria-label="Leaderboard" value={metric} onChange={e => setMetric(e.target.value)}>
          {Object.entries(columns).map(([key,label]) => <option value={key} key={key}>{label}</option>)}
        </select>}
      </div>
      {!people.length && <p className="meta">Individual results appear when a match finishes.</p>}
      {people.toSorted((a,b) => b[metric]-a[metric]).map(p => <details key={p.id}>
        <summary>{p.name} · {p.runs} {p.runs === 1 ? "run":"runs"} · {p.wickets} {p.wickets === 1 ? "wicket":"wickets"} · {p.score} {p.score === 1 ? "point":"points"}
          {["catches","runOuts"].includes(metric) && " · "+columns[metric]+" "+p[metric]}</summary>
        <p>{p.played} matches · {p.ballsFaced} balls faced · {p.ballsBowled} balls bowled · {p.conceded} conceded · {p.catches} catches · {p.drops} drops · {p.runOuts} run-outs</p>
        {p.performances.map(g => <small key={g.number}>#{g.number} · Bat {g.runs === null ? "DNB" : g.runs+" ("+g.balls+")"} · Bowl {g.bowling ?? "—"} · Catches {g.catches} · Run-outs {g.runOuts}</small>)}
      </details>)}
    </section>
  </>;
}

function Series({series:s,data,submit,error,busy}) {
  const tournament = s.format !== "SERIES";
  const router = useRouter();
  const [edit,setEdit] = useState(null);
  const [playing,play] = useState(null);
  const teams = s.teams.map(e => ({id:e.teamId,name:e.team.name,roster:e.squad.map(playerId => ({playerId}))}));
  if (playing) return <>
    <section className="card"><h2>Match {playing.number} · Select playing lineups</h2>
      <p>{playing.home} vs {playing.away} · {playing.format} · {playing.overs} overs</p></section>
    <MatchForm data={{teams:[playing.homeId,playing.awayId].map(id => teams.find(t => t.id === id)),
      fixture:playing,players:data.players}} cancel={() => play(null)} done={m => {
        play(null);
        router.push("/score?id="+m.matchId);
      }}/>
  </>;
  return <>
    {tournament && <Standings series={s} submit={submit} busy={busy}/>}
    <section className="card">
      <h2>Fixtures &amp; results</h2>
      {s.fixtures.map(f => <article className="fixture-row" id={"fixture-"+f.number} key={f.number}>
        <small>{f.label && f.label+" · "}Match {f.number} · {f.format} · {f.overs} {f.overs === 1 ? "over":"overs"} · {f.status}</small>
        <h3>{f.home} vs {f.away}</h3>
        <p>{new Date(f.scheduledAt).toLocaleString()} {f.venue && " · "+f.venue}</p>
        <p>{f.scores?.join(" · ")}</p>
        <b>{f.result}</b>
        {edit?.number === f.number ? <form onSubmit={async event => {
          event.preventDefault();
          if (await submit({action:"edit",...f,fixture:edit})) setEdit(null);
        }}>
          <FixtureFields fixed={tournament} value={edit} teams={teams} update={patch => setEdit({...edit,...patch})}/>
          <div className="choices"><button type="button" onClick={() => setEdit(null)}>Cancel</button>
            <button disabled={busy}>Save changes</button></div>
        </form> : <div className="choices">
          {f.matchId && <Link className="primary" href={"/score?id="+f.matchId}>
            {["FINISHED","ABANDONED"].includes(f.status) ? "Scorecard":"Open scoring"}</Link>}
          {f.status === "PLANNED" && <>
            <button className="primary" onClick={() => {play(f);window.scrollTo(0,0);}}>Set lineup &amp; toss</button>
            <button onClick={() => setEdit(f)}>Edit fixture</button>
          </>}
          {!f.stage && !["FINISHED","ABANDONED"].includes(f.status) && <button disabled={busy} onClick={() => {
            if (confirm("Abandon match "+f.number+"? This closes scoring and awards abandonment points. This cannot be undone."))
              submit({action:"abandon",...f});
          }}>Abandon</button>}
        </div>}
      </article>)}
      {error && <p role="alert">{error}</p>}
    </section>
    <Summary series={s} tournament={tournament}/>
  </>;
}

async function load(tournament) {
  const response = await fetch(tournament ? "/api/series?kind=tournament" : "/api/series",{cache:"no-store"});
  return response.json();
}

export default function CompetitionPage({tournament=false}) {
  const title = tournament ? "Tournament":"Series";
  const collection = tournament ? "tournaments":"series";
  const [data,setData] = useState(null);
  const [view,setView] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const change = () => { setView(location.hash.slice(1)); setError(""); };
    const refresh = () => load(tournament).then(d => {if (active) setData(d);}).catch(() => {
      if (active) setData({error:"Could not load competitions. Reload to retry."});
    });
    change();
    refresh();
    window.addEventListener("hashchange",change);
    window.addEventListener("focus",refresh);
    return () => {
      active = false;
      window.removeEventListener("hashchange",change);
      window.removeEventListener("focus",refresh);
    };
  },[tournament]);
  async function submit(body) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/series",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result = await res.json();
      if (!res.ok) {setError(result.error);return false;}
      setData(await load(tournament));
      if (["create","tournament"].includes(body.action)) {location.hash = String(result.id);window.scrollTo(0,0);}
      return true;
    } catch {setError("Reload to check whether the change was saved.");return false;}
    finally {setBusy(false);}
  }
  const [admin,setAdmin]=useState(false);
  const kind=tournament?"tournament":"series";
  const current = data?.series?.find(s => s.id === Number(view));
  const creating = view === "new";
  return <div className="dashboard library matches series">
    <Navbar active={tournament?"Tournament":"Series"} onAdmin={setAdmin}/>
    <main>
      <section className="ribbed flex justify-between items-center flex-wrap gap-4">
        <div><span className="label">{title} centre</span><h1>{current?.name ?? (creating ? "New "+title.toLowerCase() : "My "+collection)}</h1>
          {current && <p>{tournament && modes[current.format]+" · "}{current.complete}/{current.matchCount} resolved · {current.winner ? "Winner · "+current.winner : current.finished ? "No result" : current.teams.length+" teams"}</p>}
        </div>
        {data?.series && <a href={creating || current ? "#browse" : "#new"} className="glass rounded-full flex gap-2 items-center px-5 py-3">
          {creating || current ? "Browse "+collection : <><Plus size={16}/> New {title.toLowerCase()}</>}
        </a>}
      </section>
      {admin && current && <div><DeleteRecord kind={kind} id={current.id}/></div>}
      {!data ? <p>Loading {collection}…</p> : data.error ? <section className="card">
        <h2>{data.error}</h2><a className="text-link" href={"/library#"+(creating ? "new-" : "")+collection}>Sign in or create account</a>
      </section> : creating ? <Planner {...{data,submit,error,busy,tournament}}/> :
      current ? <Series key={current.id} series={current} {...{data,submit,error,busy}}/> : <>
        {!data.series.length && <section className="card"><h2>No {collection} yet</h2><p>Choose teams and schedule your first {title.toLowerCase()}.</p></section>}
        {data.series.map(s => <article className="card" key={s.id}><a className="block" href={"#"+s.id}>
          <h2>{s.name}</h2>
          <p>{s.teams.map(t => t.team.name).join(" · ")}</p>
          <p className="meta">{new Date(s.createdAt).toLocaleDateString()} · {s.complete}/{s.matchCount} resolved · {s.winner ?? (s.finished ? "No result" : "In progress")}</p>
          {s.fixtures.filter(f => f.scores).slice(-3).map(f => <p key={f.number}>#{f.number} · {f.scores.join(" · ")} · {f.result ?? f.status}</p>)}
        </a>{admin && <div className="mt-3"><DeleteRecord kind={kind} id={s.id}/></div>}</article>)}
      </>}
    </main>
  </div>;
}
