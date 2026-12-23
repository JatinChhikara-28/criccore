import { useState } from "react";
import { distribute, modes, priorities, initial } from "@/lib/tournament.mjs";
import { formats } from "@/lib/matchSetup";

export function Options({squads,teams,settings,change,config,setConfig}) {
  const names = new Map(teams.map(t => [t.id,t.name]));
  const ids = squads.map(s => s.teamId);
  const {format,method,count,priority,qualify,playoff,superOver} = config;
  const seeds = (config.seeds ?? ids).filter(id => ids.includes(id));
  for (const id of ids) if (!seeds.includes(id)) seeds.push(id);
  const grouped = format === "GROUPS", direct = format === "KNOCKOUT";
  function patch(values) {
    const next = {...config,...values};
    if (next.method === "Random" && !next.groups) {
      const size = next.format === "GROUPS" ? Math.max(2,Math.min(ids.length,next.count)) : 1;
      next.groups = distribute(seeds,size,"Random");
    }
    setConfig(next);
  }
  const groups = allocation(config,ids);
  const finalists = direct ? ids.length : qualify*groups.length;
  const valid = groups.every(g => g.length >= 2 && (direct || g.length >= qualify)) &&
    finalists >= 2 && (direct || playoff !== "PAGE" || finalists === 4);
  const pairCount = valid ? initial(format,{groups,format:settings.format,overs:settings.overs}).length : 0;
  function order(list,from,to) {
    const result = [...list];
    result.splice(to,0,...result.splice(from,1));
    return result;
  }
  return <>
    <section className="card">
      <h2>Format &amp; draw</h2>
      <div className="settings">
        <label>Tournament format<select value={format} onChange={e => patch({format:e.target.value,groups:null,
          qualify:e.target.value === "GROUPS" ? 1:2,playoff:"CLASSIC"})}>
          {Object.entries(modes).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
        {grouped && <label>Number of groups<input type="number" min="2" max={Math.max(2,Math.floor(ids.length/2))}
          value={count || ""} required onChange={e => patch({count:Number(e.target.value),groups:null})}/></label>}
        <label>Allocation<select value={method} onChange={e => patch({method:e.target.value,groups:null})}>
          {["Manual","Random","Seeded"].map(m => <option key={m}>{m}</option>)}
        </select></label>
      </div>
      <p className="meta">Order teams by seed. Seeded groups alternate direction each pass. A lower seed number breaks a remaining tie.</p>
      {method === "Random" && <button className="text-link" type="button" onClick={() => patch({groups:distribute(seeds,groups.length,"Random")})}>Shuffle draw</button>}
      <div className="squads">{seeds.map((id,i) =>
        <div key={id}><b>{names.get(id)}</b>
          <label>Seed<select value={i} onChange={e => patch({seeds:order(seeds,i,Number(e.target.value))})}>
            {seeds.map((v,j) => <option value={j} key={v}>{j+1}</option>)}
          </select></label>
          {grouped && method === "Manual" && <label>Group<select value={groups.findIndex(g => g.includes(id))}
            onChange={e => patch({groups:groups.map((g,n) => n === Number(e.target.value) ? [...g,id] : g.filter(x => x !== id))})}>
            {groups.map((g,j) => <option key={j} value={j}>Group {j+1}</option>)}
          </select></label>}
        </div>)}</div>
      {groups.map((g,i) => <p key={i}><b>{grouped ? "Group "+(i+1) : "Draw"}</b> · {g.map(id => names.get(id)).join(", ") || "Select teams above"}</p>)}
    </section>
    {!direct && <section className="card">
      <h2>Qualification</h2>
      <div className="settings">
        <label>{grouped ? "Qualifiers per group" : "Qualifiers"}<input required type="number" min={grouped ? 1:2}
          max={Math.min(...groups.map(g => g.length))} value={qualify || ""} onChange={e => patch({qualify:Number(e.target.value)})}/></label>
        <label>Playoffs<select value={playoff} onChange={e => patch({playoff:e.target.value})}>
          <option value="CLASSIC">Single elimination</option><option value="PAGE">Qualifier &amp; Eliminator · 4 teams</option>
        </select></label>
        <label>Tied league games<select value={String(superOver)} onChange={e => patch({superOver:e.target.value === "true"})}>
          <option value="false">Share points</option><option value="true">Super Over</option>
        </select></label>
      </div>
      <h3>Standings priority</h3>
      <div className="settings">{priority.map((key,i) => <label key={i}>Priority {i+1}
        <select value={key} onChange={e => patch({priority:order(priority,priority.indexOf(e.target.value),i)})}>
          {Object.entries(priorities).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>)}</div>
    </section>}
    <section className="card">
      <h2>Schedule</h2>
      <div className="settings">
        <label>First match<input required type="datetime-local" value={settings.start} onChange={e => change({start:e.target.value})}/></label>
        <label>Days apart<input required type="number" min="0" max="365" value={settings.interval} onChange={e => change({interval:Number(e.target.value)})}/></label>
        <label>Venue<input maxLength={191} value={settings.venue} onChange={e => change({venue:e.target.value})}/></label>
        <label>Match format<select value={settings.format} onChange={e => change({format:e.target.value,overs:formats[e.target.value] ?? settings.overs})}>
          {Object.keys(formats).map(f => <option key={f}>{f}</option>)}
        </select></label>
        <label>Overs<input type="number" min={1} max={65535} required readOnly={settings.format !== "CUSTOM"} value={settings.overs || ""}
          onChange={e => change({overs:Number(e.target.value)})}/></label>
      </div>
      <p>{valid ? (direct ? ids.length-1 : pairCount+(playoff === "PAGE" ? 4:finalists-1))+" matches including playoffs" :
        "Each group needs at least two teams. Qualifier playoffs need four qualifying teams."}</p>
      <small>Knockout ties use repeated Super Overs. The top seeds receive byes when needed.</small>
    </section>
  </>;
}

export function allocation(config,ids) {
  const seeds = [...(config.seeds ?? []).filter(id => ids.includes(id))];
  for (const id of ids) if (!seeds.includes(id)) seeds.push(id);
  const count = config.format === "GROUPS" ? Math.min(Math.max(config.count,2),Math.max(2,ids.length)) : 1;
  if (config.groups?.length === count && config.groups.flat().length === ids.length &&
    config.groups.flat().every(id => ids.includes(id))) return config.groups;
  return distribute(seeds,count,"Seeded");
}

export function Standings({series:s,submit,busy}) {
  const [filter,setFilter] = useState("All");
  const cfg = s.points.rules;
  const names = new Map(s.teams.map(t => [t.teamId,t.team.name]));
  const name = id => names.get(id);
  const current = s.bracket.at(-1);
  return <>
    {s.tables.length > 0 && <section className="card">
      <div className="panel-head"><h2>Standings</h2>
        <select aria-label="Group table" value={filter} onChange={e => setFilter(e.target.value)}>
          <option>All</option>{s.tables.map(g => <option key={g.name}>{g.name}</option>)}
        </select>
      </div>
      <small>{cfg.priority.map(k => priorities[k]).join(" → ")} → Seed</small>
      <p className="meta">Win {s.points.win} · Tie {s.points.tie} · Loss {s.points.loss} · Abandoned {s.points.abandoned}</p>
      {s.tables.filter(g => filter === "All" || filter === g.name).map(g => <div key={g.name}>
        <h3>{g.name}</h3><div className="scroll"><table>
          <thead><tr>{["Team","P","W","L","T","Abn","NRR","Pts"].map(k => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>{g.rows.map(t => <tr key={t.id}><td>{t.name}
            {s.qualified.includes(t.id) && <small className="result">{s.ready ? "Qualified":"In position"}</small>}</td>
            {[t.played,t.win,t.loss,t.tie,t.abandoned,t.nrr.toFixed(3),t.points].map((v,i) => <td key={i}>{v}</td>)}
          </tr>)}</tbody>
        </table></div>
      </div>)}
    </section>}
    <section className="card">
      <h2>Knockout bracket</h2>
      {!s.ready && <p className="meta">Complete the league fixtures to confirm the draw.</p>}
      <div className="bracket">{s.bracket.map(round => <div key={round.stage}>
        <h3>Round {round.stage}</h3>
        {round.games.map(f => <a href={"#fixture-"+f.number} key={f.number}
          onClick={e => {e.preventDefault(); document.getElementById("fixture-"+f.number)?.scrollIntoView();}}>
          <small>{f.label} · #{f.number}</small>
          {[f.homeId,f.awayId].map(id => <p key={id}>{name(id)} {f.winnerId === id && <b>✓</b>}</p>)}
        </a>)}
        {round.byes.map(id => <small key={id}>{name(id)} · Bye</small>)}
      </div>)}
      {s.winner && <div><h3>Champion</h3><b>{s.winner}</b></div>}
      </div>
      {s.next.length > 0 && <>
        <h3>Next round</h3>
        {s.next.map(f => <p key={f.homeId}>{f.label} · {name(f.homeId)} vs {name(f.awayId)}</p>)}
        {s.byes?.map(id => <small key={id}>{name(id)} · Bye</small>)}
        <p className="meta">Advancing locks all previous scores. Review the results before continuing.</p>
        <button disabled={busy} className="primary" onClick={() => {
          if (confirm("Lock completed scores and create the next round?")) submit({action:"advance",competitionId:s.id,expected:s.fixtures.length});
        }}>Advance to {current ? "next round":"playoffs"}</button>
      </>}
    </section>
  </>;
}
