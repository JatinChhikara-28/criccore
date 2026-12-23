import { useState } from "react";
import { blank, exits, options } from "@/lib/scoring.mjs";

function Pick({label,list,value,choose,stats}) {
  return <label>{label}
    <select value={value ?? ""} onChange={e => choose(Number(e.target.value) || null)}>
      <option value="">Choose player</option>
      {list.map(p => <option key={p.playerId} value={p.playerId}>
        {p.name} · #{p.playerId}{stats[p.playerId].hurt ? " · Return" : ""}
      </option>)}
    </select>
  </label>;
}

export default function Keypad({state,match,editing,send,cancel,busy}) {
  const s = editing ? state.cards[editing.ball.innings-1] : state.active;
  const stats = s.figures ?? state.stats;
  const {batters,bowlers,solo} = options(match,s,stats);
  const [picks,setPicks] = useState({});
  const [ball,setBall] = useState(editing?.ball ?? blank);
  const [advanced,setAdvanced] = useState(!!editing);
  const [dropped,setDropped] = useState(!!ball.drop);
  const striker = editing?.striker ?? s.striker ?? picks.striker;
  const partner = editing ? editing.partner : s.partner ?? picks.partner ?? null;
  const bowler = editing?.bowler ?? s.bowler ?? picks.bowler;
  const ready = editing || (striker && (solo || partner) && bowler);
  const retired = ball.dismissal.startsWith("RETIRED");
  const fielders = s.fielding.players;
  const field = ["CAUGHT","RUN_OUT"].includes(ball.dismissal);
  const free = editing ? editing.free : s.free;
  const limited = free || ball.extra === "noBall";
  const update = patch => {setAdvanced(true);setBall({...ball,...patch});};
  function save(outcome) {
    if (editing) send({type:"edit",at:editing.index,ball:outcome});
    else send({type:"add",ball:{...outcome,innings:s.number,striker,partner,bowler}});
  }
  if (state.result && !editing) return <div className="finished">
    <span className="label">Final result</span><h2>{state.result}</h2>
    <p>Review the scorecard or edit a delivery below.</p>
  </div>;
  const participants = [["striker","Striker",striker],["partner","Non-striker",partner],["bowler","Bowler",bowler]];
  return <>
    <h2>{editing ? "Edit delivery " + editing.label : ready ? "Score delivery" : "Select players"}</h2>
    <fieldset disabled={busy}>
      {!editing && participants.map(([key,label,id]) => {
        if (s[key] || (key === "partner" && solo)) return null;
        return <Pick key={key} label={label} list={key === "bowler" ? bowlers :
          batters.filter(p => p.playerId !== (key === "striker" ? partner : striker))}
          value={id} stats={stats} choose={value => setPicks({...picks,[key]:value})}/>;
      })}
      {!ready && <p className="meta">Choose the players above to unlock the keypad. Selections save with the next delivery.</p>}
      {ready && <>
        <p className="meta">{stats[bowler].name} to {stats[striker].name} {free && " · Free hit"}</p>
        {!advanced && <button className="text-link" onClick={() => setAdvanced(true)}>Combine outcomes</button>}
        {!retired && <>
          <div className="runpad">
            {[0,1,2,3,4,5,6].map(n => <button key={n} aria-pressed={advanced && ball.runs === n}
              onClick={() => advanced ? update({runs:n}) : save({...blank,runs:n})}>{n}</button>)}
          </div>
          <p className="meta">{advanced ? "Select runs in addition to any penalty." : "Tap runs to save instantly. For combinations, select an option below first."}</p>
          <div className="choices">
            {[["extra","wide","Wide"],["extra","noBall","No-ball"],["bye","bye","Bye"],["bye","legBye","Leg bye"]].map(([key,value,title]) =>
              <button key={value} aria-pressed={ball[key] === value}
                disabled={(key === "bye" && (ball.extra === "wide" || dropped)) || (value === "wide" && (ball.bye || dropped))}
                onClick={() => update({[key]:ball[key] === value ? "" : value})}>{title}</button>)}
            <button aria-pressed={dropped} disabled={!!ball.bye || ball.extra === "wide"}
              onClick={() => {setDropped(!dropped);update({drop:null});}}>Dropped</button>
          </div>
          {dropped && <Pick label="Dropped by" list={fielders} stats={stats} value={ball.drop} choose={drop => update({drop})}/>}
        </>}
        <label>Wicket or retirement
          <select value={ball.dismissal} onChange={e => {
            const dismissal = e.target.value;
            if (dismissal.startsWith("RETIRED")) {setDropped(false); update({...blank,dismissal});}
            else update({dismissal,fielder:null,end:"striker"});
          }}>
            <option value="">No wicket</option>
            {Object.entries(exits).map(([key,label]) => <option key={key} value={key}
              disabled={!key.startsWith("RETIRED") && key !== "RUN_OUT" &&
                (limited || dropped || !!ball.bye || (ball.extra === "wide" && key !== "HIT_WICKET"))}>{label}</option>)}
          </select>
        </label>
        {partner && (retired || ball.dismissal === "RUN_OUT") && <label>Departing batter
          <select value={ball.end} onChange={e => update({end:e.target.value})}>
            <option value="striker">{stats[striker].name} · Striker</option>
            <option value="partner">{stats[partner].name} · Non-striker</option>
          </select>
        </label>}
        {field && <Pick label="Fielder" stats={stats} list={fielders} value={ball.fielder} choose={fielder => update({fielder})}/>}
        {advanced && <div className="flex items-center gap-4">
          <button onClick={() => {
            if (editing) cancel();
            else {setAdvanced(false);setDropped(false);setBall(blank);cancel();}
          }}>Cancel</button>
          <button className="primary grow" disabled={(dropped && !ball.drop) || (field && !ball.fielder)}
            onClick={() => save(ball)}>{editing ? "Save correction" : retired ? "Record retirement" : "Confirm ball"}</button>
        </div>}
      </>}
    </fieldset>
  </>;
}
