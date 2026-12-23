"use client";

import { Access, SettingsPanel, GoogleNotice } from "./Account";
import Image from "next/image";
import { useEffect, useState } from "react";
import { LogOut, Pencil, Plus, UsersRound } from "lucide-react";
import Navbar from "@/Components/Navbar";
import CricketBall from "@/Components/CricketBall";
import { roles } from "@/lib/roles";
import "../dashboard.css";
import "./library.css";

function Avatar({player}) {
  if (player.avatar) return <Image unoptimized width={40} height={40} className="rounded-full" alt="" src={player.avatar}/>;
  const initials = player.name.split(/\s+/).slice(0,2).map(n => n[0]).join("");
  return <span className="initials" style={{"--tone":player.id * 67 % 360}}>{initials}</span>;
}

function PlayerLabel({player}) {
  return <><Avatar player={player}/><span className="grow">
    <b>{player.name}</b><small>{roles[player.role]} · #{player.id}</small>
  </span></>;
}

function Editor({mode,record,players,submit,busy,error,cancel}) {
  const team = mode === "team";
  const bulk = mode === "bulk";
  const [query,setQuery] = useState("");
  const [name,setName] = useState(record?.name ?? "");
  const duplicate = players.some(p => p.id !== record?.id && p.name.toLowerCase() === name.trim().toLowerCase());
  return <form className="card editor" onSubmit={submit}>
    <h2>{bulk ? "Add players in bulk" : (record ? "Edit " : "New ") + mode}</h2>
    <input type="hidden" name="action" value={mode}/>
    {record && <input type="hidden" name="id" value={record.id}/>}
    {bulk ? <label>Player names
      <textarea required rows={5} name="names" placeholder="One per line or separated by commas"/>
      <small>Up to 100 new players. You can edit each role and photo later.</small>
    </label> :
      <label>{team ? "Team name" : "Player name"}
        <input required name="name" maxLength={80} value={name} onChange={e => setName(e.target.value)}/>
      </label>}
    {team ? <>
      <label>Choose players
        <input type="search" placeholder="Search library" value={query} onChange={e => setQuery(e.target.value)}/>
      </label>
      {!players.length && <small>Save your team, add players to the library, then edit the roster.</small>}
      <div className="roster">
        {players.map(p => <label className="line" key={p.id} hidden={!p.name.toLowerCase().includes(query.trim().toLowerCase())}>
          <PlayerLabel player={p}/>
          <input type="checkbox" value={p.id} name="player" defaultChecked={record?.roster.some(r => r.playerId === p.id)}/>
        </label>)}
      </div>
    </> : <>
      <label>Playing role
        <select name="role" defaultValue={record?.role ?? "ALL_ROUNDER"}>
          {Object.entries(roles).map(([key,value]) => <option key={key} value={key}>{value}</option>)}
        </select>
      </label>
      {!bulk && <>
        <label>Photo (optional)
          <input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"/>
          <small>JPG, PNG or WebP · 2 MB maximum. Initials appear by default.</small>
        </label>
        {record?.avatar && <label><input type="checkbox" name="remove"/> Remove current photo</label>}
        {duplicate && <label><input type="checkbox" required name="distinct"/> A player with this name already exists. This is a different person.</label>}
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="flex gap-4">
      <button disabled={busy} type="button" onClick={cancel}>Cancel</button>
      <button disabled={busy} className="primary grow">{bulk ? "Add players" : "Save " + mode}</button>
    </div>
  </form>;
}

export default function Library() {
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [challenge,setChallenge]=useState(false);
  const [register,setRegister] = useState(false);
  const [editing,setEditing] = useState(null);
  const [search,setSearch] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/library",{signal:controller.signal,cache:"no-store"})
      .then(r => r.json()).then(result => result.error ? setError(result.error) : setData(result))
      .catch(() => { if (!controller.signal.aborted) setError("Could not connect. Reload to retry."); });
    return () => controller.abort();
  },[]);

  async function submit(event) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/library",{method:"POST",body});
      const result = await response.json();
      if(result.challenge){setChallenge(true);return;}
      if (response.status === 401 && data?.user) {
        setData({user:null});
        setEditing(null);
      }
      if (result.error) setError(result.error);
      else {
        if (result.user && !data.user && ["#new-tournaments","#tournaments"].includes(location.hash)) {
          location.replace(location.hash === "#new-tournaments" ? "/tournaments#new" : "/tournaments");
          return;
        }
        if (result.user && !data.user && ["#new-series","#series"].includes(location.hash)) {
          location.replace(location.hash === "#new-series" ? "/series#new" : "/series");
          return;
        }
        if (result.user && !data.user && ["#new-match","#matches"].includes(location.hash)) {
          location.replace(location.hash === "#new-match" ? "/matches#new" : "/matches");
          return;
        }
        setChallenge(false);
        setData(result);
        setEditing(null);
        setRegister(false);
        setSearch("");
        return true;
      }
    } catch { setError("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }

  function edit(mode,record) {
    setError("");
    setEditing({mode,record});
    window.scrollTo(0,0);
  }

  const {user,teams,players} = data ?? {};
  return <div className="dashboard library">
    <Navbar accountId={data?.user?.id}/>
    <GoogleNotice/>
    {!data ? <p role="status">{error || "Loading your library…"}</p> :
      !user ? <main className="access">
        <section className="ribbed relative overflow-hidden">
          <CricketBall/>
          <div className="relative"><span className="label">Scorer account</span>
          <h1>Your teams,<br/>one <em className="accent">library.</em></h1>
          <p>Keep one player profile across every team they play for.</p></div>
        </section>
        <Access {...{submit,register,setRegister,error,busy,challenge}} google={data.google}
          resetChallenge={()=>setChallenge(false)} clear={()=>setError("")}/>
      </main> :
      <main>
        <section className="ribbed flex items-center justify-between flex-wrap gap-4">
          <div><h1>Teams &amp; players</h1><p>{user.email}</p></div>
          <form onSubmit={submit}><input type="hidden" name="action" value="logout"/>
            <button className="glass line rounded-full px-4" disabled={busy}><LogOut size={16}/> Sign out</button>
          </form>
        </section>
        {!editing && <SettingsPanel {...{user,submit,busy,error}} google={data.google} clear={()=>setError("")}/>}
        {editing ? <Editor {...editing} players={players} error={error} busy={busy} submit={submit}
          cancel={() => { setEditing(null); setError(""); }}/> :
          <>
            {error && <p role="alert">{error}</p>}
            <div className="columns-grid">
              <section className="card">
                <div className="panel-head"><h2>Teams · {teams.length}</h2>
                  <button className="primary" onClick={() => edit("team")}><Plus size={16}/> New team</button>
                </div>
                {!teams.length && <p className="meta">Create a team and choose players from your library.</p>}
                {teams.map(t => <button className="line" key={t.id} onClick={() => edit("team",t)}>
                  <span className="icon-tile"><UsersRound size={18}/></span>
                  <span className="grow"><b>{t.name}</b><small>Players · {t.roster.length}</small></span><Pencil size={16}/>
                </button>)}
              </section>
              <section className="card">
                <div className="panel-head"><h2>Players · {players.length}</h2>
                  <button onClick={() => edit("bulk")}>Bulk add</button>
                  <button className="primary" onClick={() => edit("player")}><Plus size={16}/> New player</button>
                </div>
                <input type="search" aria-label="Find player" placeholder="Find a player" value={search} onChange={e => setSearch(e.target.value)}/>
                {!players.length && <p className="meta">Add one player or paste a list of names.</p>}
                {players.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase())).map(p =>
                  <button className="line" key={p.id} onClick={() => edit("player",p)}>
                    <PlayerLabel player={p}/>
                    <small>{teams.filter(t => t.roster.some(r => r.playerId === p.id)).map(t => t.name).join(", ")}</small>
                    <Pencil size={16}/>
                  </button>)}
              </section>
            </div>
          </>}
      </main>}
  </div>;
}
