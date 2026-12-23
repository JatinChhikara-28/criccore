import { useState } from "react";
import Link from "next/link";
import { formats } from "@/lib/matchSetup";
import { defaultPoints, generate } from "@/lib/series.mjs";
import { Options, allocation } from "../tournaments/Options";
import { distribute } from "@/lib/tournament.mjs";

function local(iso) {
  const date = new Date(iso);
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

function Format({value,onChange}) {
  return <>
    <label>Format<select value={value.format} onChange={e => onChange({
      format:e.target.value,overs:formats[e.target.value] ?? value.overs,
    })}>{Object.keys(formats).map(f => <option key={f}>{f}</option>)}</select></label>
    <label>Overs<input type="number" min="1" max="65535" required readOnly={value.format !== "CUSTOM"}
      value={value.overs || ""} onChange={e => onChange({overs:Number(e.target.value)})}/></label>
  </>;
}

export function FixtureFields({value,teams,update,fixed=false}) {
  return <div className="settings fixture-fields">
    {["homeId","awayId"].map((key,i) => <label key={key}>Team {i+1}
      <select disabled={fixed} value={value[key]} onChange={e => {
        const id = Number(e.target.value), other = i ? "homeId":"awayId";
        update({[key]:id,...(id === value[other] && {[other]:value[key]})});
      }}>
        {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </label>)}
    <label>Date &amp; time<input type="datetime-local" required value={value.scheduledAt ? local(value.scheduledAt) : ""}
      onChange={e => update({scheduledAt:e.target.value ? new Date(e.target.value).toISOString() : ""})}/></label>
    <label>Venue<input maxLength="191" value={value.venue} placeholder="Optional" onChange={e => update({venue:e.target.value})}/></label>
    <Format value={value} onChange={update}/>
  </div>;
}

export default function Planner({data,submit,busy,error,tournament=false}) {
  const [config,setConfig] = useState({format:"ROUND_ROBIN",method:"Seeded",count:2,priority:["points","win","nrr","head"],
    qualify:2,playoff:"CLASSIC",superOver:false});
  const [squads,setSquads] = useState([]);
  const [fixtures,setFixtures] = useState([]);
  const [points,setPoints] = useState(defaultPoints);
  const [name,setName] = useState("");
  const [settings,setSettings] = useState(() => ({count:3,interval:1,format:"T20",overs:20,venue:"",start:local(new Date())}));
  const change = patch => setSettings({...settings,...patch});
  const teams = data.teams.filter(t => squads.some(s => s.teamId === t.id));
  const players = new Map(data.players.map(p => [p.id,p]));
  const ready = squads.length >= 2 && squads.every(s => s.ids.length >= 2);
  function schedule() {
    const {count,start,interval,format,overs,venue} = settings;
    setFixtures(generate(squads.map(s => s.teamId),count,start,interval,format,overs,venue));
  }
  function toggle(t,selected) {
    setFixtures([]);
    const next = selected ? squads.filter(s => s.teamId !== t.id) :
      [...squads,{teamId:t.id,ids:t.roster.map(r => r.playerId)}];
    setSquads(next);
    const ids = next.map(s => s.teamId);
    setConfig({...config,seeds:ids,groups:config.method === "Random" ?
      distribute(ids,config.format === "GROUPS" ? Math.max(2,Math.min(config.count,ids.length)):1,"Random") : null});
  }
  return <form onSubmit={e => {
    e.preventDefault();
    if (tournament) return submit({action:"tournament",name,squads,points,format:config.format,
      rules:{...config,...settings,start:new Date(settings.start).toISOString(),seeds:config.seeds,
        groups:allocation(config,squads.map(s => s.teamId))}});
    if (!fixtures.length) schedule();
    else submit({action:"create",name,squads,points,fixtures});
  }}>
    <fieldset disabled={busy}>
      <section className="card">
        <h2>{tournament ? "Tournament":"Series"} details</h2>
        <label>{tournament ? "Tournament":"Series"} name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Summer Cup"/></label>
        <h3>Squads</h3>
        <p className="meta">Choose at least two teams with two or more players each. Pick the playing lineup before each match.</p>
        <Link className="text-link" href="/library">Manage teams and players</Link>
        <div className="squads">
          {data.teams.map(t => {
            const squad = squads.find(s => s.teamId === t.id);
            return <div key={t.id}>
              <label className="line"><input type="checkbox" checked={!!squad} disabled={t.roster.length < 2}
                onChange={() => toggle(t,squad)}/><b>{t.name}</b><small>{squad ? squad.ids.length+" selected" : t.roster.length+" players"}</small></label>
              {squad && <div className="roster">{t.roster.map(({playerId:id}) =>
                <label key={id} className="line">
                  <input type="checkbox" checked={squad.ids.includes(id)}
                    onChange={e => setSquads(squads.map(s => s !== squad ? s : {...s,
                      ids:e.target.checked ? [...s.ids,id] : s.ids.filter(p => p !== id)}))}/>
                  {players.get(id)?.name} · #{id}
                </label>)}</div>}
            </div>;
          })}
        </div>
      </section>
      {(!tournament || config.format !== "KNOCKOUT") && <section className="card">
        <h2>Points &amp; standings</h2>
        <div className="settings">{["win","tie","loss","abandoned"].map(key =>
          <label key={key} className="capitalize">{key}<input type="number" min="0" max="1000" required value={points[key]}
            onChange={e => setPoints({...points,[key]:e.target.value === "" ? "" : Number(e.target.value)})}/></label>)}</div>
        {!tournament && <label className="line"><input type="checkbox" checked={points.nrr} onChange={e => setPoints({...points,nrr:e.target.checked})}/> Break points ties by net run rate before wins</label>}
      </section>}
      {tournament ? <Options {...{squads,teams,settings,change,config,setConfig}}/> : <section className="card">
        <h2>Schedule</h2>
        <p className="meta">Each pairing plays once before the cycle repeats. Change individual formats for a mixed series.</p>
        {!fixtures.length && <div className="settings">
          <label>Matches<input type="number" min={Math.max(1,Math.ceil(teams.length/2))} max="65535" required value={settings.count || ""}
            onChange={e => change({count:Number(e.target.value)})}/></label>
          <label>First match<input type="datetime-local" required value={settings.start} onChange={e => change({start:e.target.value})}/></label>
          <label>Days apart<input type="number" min="0" max="365" required value={settings.interval} onChange={e => change({interval:Number(e.target.value)})}/></label>
          <label>Venue<input maxLength="191" value={settings.venue} onChange={e => change({venue:e.target.value})}/></label>
          <Format value={settings} onChange={change}/>
        </div>}
        {fixtures.map((f,i) => <div className="fixture-row" key={i}>
          <h3>Match {i+1}</h3>
          <FixtureFields value={f} teams={teams} update={patch => setFixtures(fixtures.map(row => row === f ? {...f,...patch} : row))}/>
        </div>)}
        {!!fixtures.length && <button className="text-link" type="button" onClick={() => setFixtures([])}>Reset schedule</button>}
      </section>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!ready}>{tournament ? "Save tournament" : fixtures.length ? "Save series" : "Generate fixtures"}</button>
    </fieldset>
  </form>;
}
