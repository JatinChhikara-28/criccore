"use client";
import { useState } from "react";
import { Coins } from "lucide-react";
import { formats, defaults, newSide, issue, battingSide } from "@/lib/matchSetup";
import { roles } from "@/lib/roles";

function Squad({number,side,other,update,teams,players,fixture}) {
  const team = teams.find(t => t.id === side.teamId);
  const [search,setSearch] = useState("");
  const available = players.filter(p => (!team || team.roster.some(r => r.playerId === p.id))
    && p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="card squad">
    <div className="panel-head"><h2>Team {number}</h2><span className="count">{side.ids.length + side.names.length} selected</span></div>
    <select disabled={!!fixture} aria-label={"Team " + number} value={side.teamId ?? ""} onChange={e => {
      const t = teams.find(t => t.id === Number(e.target.value));
      setSearch("");
      update(t ? {teamId:t.id,name:t.name,names:[],ids:t.roster.map(r => r.playerId).filter(id => !other.ids.includes(id))} : newSide());
    }}>
      <option value="">Create new team</option>
      {teams.map(t => <option key={t.id} disabled={other.teamId === t.id} value={t.id}>{t.name}</option>)}
    </select>
    {!team && <>
      <label>Team name<input required maxLength={80} value={side.name} onChange={e => update({...side,name:e.target.value})}/></label>
      <label>New players
        <textarea rows={2} placeholder="Separate new names with commas or line breaks" value={side.text ?? ""}
          onChange={e => update({...side,text:e.target.value,names:e.target.value.split(/[,\n]/).map(n => n.trim()).filter(Boolean)})}/>
      </label>
      <small>New profiles are saved as all-rounders. Select existing players below.</small>
    </>}
    {players.length > 0 && <>
      <input type="search" aria-label={"Search team " + number} placeholder={team ? "Search roster" : "Search player library"} value={search} onChange={e => setSearch(e.target.value)}/>
      <div className="roster">
        {available.map(p => <label className="line" key={p.id}>
          <input type="checkbox" checked={side.ids.includes(p.id)} disabled={other.ids.includes(p.id)}
            onChange={e => update({...side,ids:e.target.checked ? [...side.ids,p.id] : side.ids.filter(id => id !== p.id)})}/>
          <span>{p.name}<small>{roles[p.role]} · #{p.id}{other.ids.includes(p.id) && " · On other team"}</small></span>
        </label>)}
        {!available.length && <small>No matching players.</small>}
      </div>
    </>}
  </section>;
}

export default function MatchForm({data,done,cancel}) {
  const {fixture} = data;
  const [sides,setSides] = useState(() => fixture ? data.teams.map(t => ({
    ...newSide(),teamId:t.id,name:t.name,ids:[],
  })) : [newSide(),newSide()]);
  const [rules,setRules] = useState(fixture ? {...defaults,format:fixture.format,overs:fixture.overs} : defaults);
  const [toss,setToss] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const change = changes => setRules({...rules,...changes});
  const label = number => sides[number-1].name.trim() || "Team " + number;
  function choose(side,virtualToss=false) {
    setError("");
    setToss({tossSide:side,virtualToss,decision:null});
  }
  async function submit(event) {
    event.preventDefault();
    const input = {...(fixture && {action:"play",competitionId:fixture.competitionId,number:fixture.number,revision:fixture.revision}),...rules,...toss,sides:sides.map(s => ({...s,name:s.name.trim()}))};
    const problem = issue(input);
    if (problem) return setError(problem);
    if (!toss?.decision) return setError("Choose the toss winner and their decision.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(fixture ? "/api/series" : "/api/matches",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
      const result = await res.json();
      if (!res.ok) setError(result.error);
      else done(result);
    } catch {setError("Could not confirm the save. Check your match list before retrying.");}
    finally {setBusy(false);}
  }
  return <form onSubmit={submit} onChange={() => setError("")}>
    <fieldset disabled={busy}>
      <div className="pair">
        {sides.map((side,i) => <Squad key={i} side={side} number={i+1} other={sides[1-i]} {...data}
          update={next => {
            if (side.teamId !== next.teamId || side.name !== next.name) setToss(null);
            setSides(sides.map((s,j) => j === i ? next : s));
          }}/>)}
      </div>
      <section className="card">
        <h2>Match rules</h2>
        <div className="choices">
          {Object.entries(formats).map(([format,overs]) => <button disabled={!!fixture} key={format} type="button"
            aria-pressed={rules.format === format} onClick={() => {setError(""); change({format,overs:overs ?? rules.overs});}}>
            {overs ? format : "Custom"}</button>)}
        </div>
        <div className="settings">
          {[["overs","Overs per innings"],["ballsPerOver","Balls per over"],["widePenalty","Wide penalty"],
            ["noBallPenalty","No-ball penalty"],["bowlerLimit","Overs per bowler"]].map(([key,title]) =>
            <label key={key}>{title}
              <input type="number" min={1} max={key === "overs" ? 65535 : key === "bowlerLimit" ? rules.overs : 255}
                readOnly={key === "overs" && (!!fixture || rules.format !== "CUSTOM")} required={key !== "bowlerLimit"}
                placeholder="Unlimited" value={rules[key] ?? ""} onChange={e => change({[key]:e.target.value ? Number(e.target.value) : null})}/>
            </label>)}
        </div>
        <div className="choices">
          {[["freeHit","Free hit after a no-ball"],["lastMan","Last man standing"]].map(([key,title]) =>
            <label key={key}><input type="checkbox" checked={rules[key]} onChange={e => change({[key]:e.target.checked})}/> {title}</label>)}
        </div>
      </section>
      <section className="card">
        <h2>Toss</h2>
        <p className="meta">Select the winner or flip a virtual coin. Team 1 calls heads.</p>
        <div className="choices">
          {[1,2].map(n => <button type="button" key={n} aria-pressed={toss?.tossSide === n}
            onClick={() => choose(n)}>{label(n)}</button>)}
          <button type="button" onClick={() => choose(1 + crypto.getRandomValues(new Uint8Array(1))[0] % 2,true)}>
            <Coins size={18}/> Flip coin</button>
        </div>
        {toss && <div aria-live="polite">
          <b>{toss.virtualToss && (toss.tossSide === 1 ? "Heads · " : "Tails · ")}{label(toss.tossSide)} won the toss</b>
          <div className="choices">
            {["BAT","BOWL"].map(d => <button type="button" key={d} aria-pressed={toss.decision === d}
              onClick={() => {setError(""); setToss({...toss,decision:d});}}>{d === "BAT" ? "Bat first" : "Bowl first"}</button>)}
          </div>
          {toss.decision && <p>{label(battingSide(toss))} will bat first · {rules.overs} overs per innings</p>}
        </div>}
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="flex justify-end items-center gap-6">
        <button type="button" onClick={cancel}>Cancel</button>
        <button className="primary">{busy ? "Saving…" : "Save match"}</button>
      </div>
    </fieldset>
  </form>;
}
