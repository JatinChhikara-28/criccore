"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ChartNoAxesColumn, Layers, Plus, Trophy, UsersRound, Swords } from "lucide-react";
import CricketBall from "@/Components/CricketBall";
import Navbar, { Brand } from "@/Components/Navbar";
import { History, Rankings, Performance } from "@/Components/DashboardPanels";
import { useLive } from "@/lib/useLive";
import "./dashboard.css";

const overview = [[Swords,"Matches"],[Layers,"Series"],[Trophy,"Tournaments"],[UsersRound,"Players"],[ChartNoAxesColumn,"Runs"]];

function Hero({live,fixture:m,choices,choose}) {
  return <section className="ribbed relative isolate overflow-hidden home-hero">
    <CricketBall/>
    <div className="relative">
      {choices.length > 1 ? <select className="glass rounded-full px-4 py-2" value={m.id}
        aria-label="Choose match" onChange={e => choose(Number(e.target.value))}>
        {choices.map(f => <option key={f.id} value={f.id}>{f.teams.map(t => t.name).join(" vs ")} · #{f.id}</option>)}
      </select> : <span className="label glass inline-flex items-center gap-2 rounded-full px-4 py-2">
        <span className="size-2 rounded-full bg-mint"/> {m?.status ?? "CricCore"}
      </span>}
      {m ? <div aria-live="polite">
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{m.batting} <em className="accent mx-1">vs</em> {m.fielding}</h1>
        <p className="score">{m.total}<span className="text-haze">/{m.wickets}</span><small>{m.overs} overs</small></p>
        <p className="mt-2 text-lg">{m.result || (m.target ? "Need "+(m.target-m.total)+" runs from "+m.remaining+" balls" : m.limit+" overs · "+m.status.toLowerCase())}</p>
        <Link className="glass mt-5 inline-flex items-center gap-3 rounded-full px-5 py-3" href={"/score?id="+m.id}>
          {m.result ? "View scorecard" : m.status === "SCHEDULED" ? "Start scoring" : "Resume scoring"} <ArrowUpRight size={16}/>
        </Link>
      </div> : <>
        <h1 className="mt-7 text-4xl font-semibold tracking-tight">Every ball <em className="accent">counts.</em></h1>
        <p className="mt-3">{live.loading ? "Loading matches…" : live.offline ? "Reconnecting…" :
          live.closed ? "Sign in to score matches and track your teams." : "Create your first match to start scoring."}</p>
        <Link href={live.closed ? "/library" : "/matches#new"} className="glass inline-flex mt-6 gap-3 rounded-full px-5 py-3">
          {live.closed ? "Sign in or register" : "New match"} <ArrowUpRight size={18}/>
        </Link>
      </>}
    </div>
  </section>;
}

export default function Home() {
  const router = useRouter();
  const live = useLive();
  const {fixtures=[],people=[],counts=[]} = live;
  const [current,choose] = useState(null);
  const ongoing = fixtures.filter(m => ["LIVE","INTERVAL"].includes(m.status));
  const choices = ongoing.length ? ongoing : fixtures;
  const fixture = choices.find(m => m.id === current) ?? choices[0];
  const [active,setActive] = useState("Overview");
  const filter = ["Match","Series","Tournament"].includes(active) ? active : "All";

  function navigate(item) {
    if (item === "Rankings") return router.push("/rankings");
    if (item === "Stats") return router.push("/stats");
    if (item === "Tournament") return router.push("/tournaments");
    if (item === "Series") return router.push("/series");
    if (item === "Match") return router.push("/matches");
    setActive(item);
    const section = {Overview:"home", Rankings:"rankings"}[item] ?? "matches";
    document.getElementById(section).scrollIntoView({block:"start"});
  }

  return <div className="dashboard home">
    <Navbar active={active} navigate={navigate} profile={() => router.push("/library")}/>
    <main>
      <div className="feature">
        <Hero {...{live,fixture,choices,choose}}/>
        <section className="card actions">
          <h2>Quick actions</h2>
          <button className="primary" onClick={() => router.push("/matches#new")}><Plus size={19}/> New match</button>
          {[[Layers,"Series"], [Trophy,"Tournament"], [Swords,"Matches"]].map(([Icon,type]) =>
            <button key={type} className="action" onClick={() => router.push(type === "Tournament" ? "/tournaments#new" : type === "Matches" ? "/matches" : "/series#new")}>
              <span className="icon-tile"><Icon size={18}/></span>
              {type === "Matches" ? "My matches" : "New " + type.toLowerCase()}
              <ArrowUpRight size={17} className="ml-auto"/>
            </button>
          )}
          <Link className="text-link" href="/library"><UsersRound size={17}/> Teams &amp; players <ArrowUpRight size={16}/></Link>
        </section>
      </div>
      <section aria-label="Overview" className="overview">
        {overview.map(([Icon,label],i) => <article className="card" key={label}>
          <span className="icon-tile"><Icon size={19}/></span>
          <div><span className="meta">{label}</span><p>{counts[i]?.toLocaleString() ?? "—"}</p></div>
        </article>)}
      </section>
      <div className="analytics">
        <History fixtures={fixtures} filter={filter} onFilter={value => setActive(value === "All" ? "Overview" : value)}/>
        <Performance people={people}/>
        <Rankings people={people}/>
      </div>
    </main>
    <footer>
      <Brand/>
      <span className="meta">© 2026 CricCore</span>
      <nav aria-label="Footer">
        {["Overview","Match","Stats","Rankings"].map(item =>
          <button key={item} onClick={() => navigate(item)}>{item}</button>)}
      </nav>
    </footer>
  </div>;
}
