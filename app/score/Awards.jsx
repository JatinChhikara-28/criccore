import { useState } from "react";
import { awardPlayers, winners } from "@/lib/awards.mjs";

function Prize({player,team,fun=false}) {
  const summary = [
    player.batted && player.runs+" ("+player.ballsFaced+")",
    player.bowled && player.wickets+"/"+player.conceded+" bowling",
    player.catches && player.catches+" caught",
    player.runOuts && player.runOuts+" run out",
    player.drops && player.drops+" dropped",
  ].filter(Boolean);
  return <div className="glass prize">
    <span aria-hidden="true" className={"awardIcon "+(fun?"pig":"cup")}/>
    <div>
      <span className="label">{fun?"Suar of the Match":"Player of the Match"}</span>
      <strong>{player.name}</strong>
      <span>{team} · {summary.join(" · ")}</span>
    </div>
  </div>;
}

export default function Awards({state,match,awards,send,busy}) {
  const players = awardPlayers(state,match.ballsPerOver);
  const [draft,setDraft] = useState(awards ?? {type:"awards",best:null,fun:false,suar:null});
  const {best,suar} = winners(players,awards);
  if (!best) return null;
  const team = p => match.teams.find(t=>t.players.some(a=>a.playerId===p.playerId))?.name;
  const preview = winners(players,draft);
  const option = p => <option key={p.playerId} value={p.playerId}>{p.name} · {team(p)} · {p.points} pts</option>;
  return <section className="ribbed awards" aria-label="Match awards">
    <div className="prizes">
      <Prize player={best} team={team(best)}/>
      {suar && <Prize player={suar} team={team(suar)} fun/>}
    </div>
    {send && <details>
      <summary>Manage awards</summary>
      <fieldset disabled={busy}>
        <label>Player of the Match
          <select value={draft.best??""} onChange={e=>setDraft({...draft,best:Number(e.target.value)||null,suar:null})}>
            <option value="">Automatic · {players[0].name}</option>
            {players.map(option)}
          </select>
        </label>
        {players.length>1 && <label className="funToggle">
          <input type="checkbox" checked={draft.fun} onChange={e=>setDraft({...draft,fun:e.target.checked,suar:null})}/>
          Our group agrees to show Suar of the Match to everyone with the match link
        </label>}
        {draft.fun && <label>Suar of the Match
          <select value={draft.suar??""} onChange={e=>setDraft({...draft,suar:Number(e.target.value)||null})}>
            <option value="">Automatic · {winners(players,{...draft,suar:null}).suar.name}</option>
            {players.filter(p=>p!==preview.best).map(option)}
          </select>
        </label>}
        <p>Automatic picks use total points for Player of the Match and the lowest points per opportunity for Suar. Editing the score resets both choices.</p>
        <button className="glass rounded-full px-5 py-3" onClick={()=>send(draft)}>Save awards</button>
      </fieldset>
    </details>}
  </section>;
}
