import {useCallback,useEffect,useRef,useState} from "react";
import {useAdminFetch} from "@/Components/AdminVerification";
import {Download,Search} from "lucide-react";
import DeleteRecord from "@/Components/DeleteRecord";
import {roles} from "@/lib/roles";

function useApi() {
  const send=useAdminFetch();
  return useCallback(async(path,options)=>{
    const response=await send("/api/admin"+path,{cache:"no-store",...options});
    if (!response.ok) throw new Error((await response.json()).error);
    return response;
  },[send]);
}

function Editor({row,kind,close,done}) {
  const api=useApi();
  const ref=useRef(null);
  const [players,setPlayers]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const edit=kind==="team"||kind==="player";
  const action=kind==="session"?"revoke":kind==="user"?row.status==="Suspended"?"reactivate":"suspend":kind;
  const label={team:"Edit team",player:"Edit player",suspend:"Suspend user",reactivate:"Reactivate user",revoke:"Revoke session"}[action];
  useEffect(()=>{
    const el=ref.current;
    el.showModal();
    const controller=new AbortController();
    if (kind==="team") api("?kind=roster&owner="+row.ownerId,{signal:controller.signal})
      .then(r=>r.json()).then(setPlayers).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>{controller.abort();el.close();};
  },[api,kind,row.ownerId]);
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    const form=new FormData(e.currentTarget);
    const data={action,id:row.id,ownerId:row.ownerId};
    if (edit) data.name=form.get("name");
    if (kind==="team") data.players=form.getAll("players").map(Number);
    if (kind==="player") data.role=form.get("role");
    setBusy(true);
    try {
      await api("",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      done();
    } catch (e) {setError(e.message);setBusy(false);}
  }
  return <dialog className="card deleteReview" ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form onSubmit={save}>
      <h2>{label}</h2>
      <p>{row.title} · Scorer #{row.ownerId??row.id} {row.email && row.email!==row.title && " · "+row.email}</p>
      {edit && <label>Name<input name="name" defaultValue={row.title} maxLength={80} required/></label>}
      {kind==="player" && <label>Role<select name="role" defaultValue={row.status}>
        {Object.entries(roles).map(([value,label])=><option value={value} key={value}>{label}</option>)}
      </select></label>}
      {kind==="team" && <>
        <p>Current roster · Saved lineups and competition squads stay unchanged.</p>
        <div className="adminRoster">{players?players.map(p=><label key={p.id}>
          <input name="players" type="checkbox" value={p.id} defaultChecked={row.players.includes(p.id)}/>{p.name} · #{p.id}
        </label>):"Loading players…"}</div>
      </>}
      {action==="suspend" && <p className="deleteWarning">This signs the scorer out everywhere and blocks new sign-ins. Their cricket records and existing spectator links stay intact.</p>}
      {action==="reactivate" && <p>This restores sign-in access. Old sessions stay revoked.</p>}
      {action==="revoke" && <p>The scorer must sign in again on this device.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-3 flex-wrap">
        <button type="button" className="adminAction" onClick={close} disabled={busy}>Cancel</button>
        <button className={["revoke","suspend"].includes(action)?"deleteFinal":"primary"} disabled={busy||(kind==="team"&&!players)}>
          {busy?"Saving…":edit?"Save changes":label}
        </button>
      </div>
    </form>
  </dialog>;
}

function Record({row:r,kind,edit}) {
  const cricket=["match","series","tournament"].includes(kind);
  const action={user:r.status==="Suspended"?"Reactivate":"Suspend",team:"Edit team",player:"Edit player",session:"Revoke session"}[kind];
  return <article className="adminRow">
    <div>
      <h3>{r.title}</h3>
      <small>{kind!=="session" && "#"+r.id+" · "}{r.ownerId && "Scorer #"+r.ownerId+" · "}{roles[r.status]??r.status}
        {r.date && " · "+new Date(r.date).toLocaleDateString()}</small>
      {r.email && r.email!==r.title && <p>{r.email}</p>}
      {kind==="session" && <small>Signed in {new Date(r.date).toLocaleString()} · Expires {new Date(r.expires).toLocaleString()}</small>}
      {kind==="user" && <p>{r.matches} matches · {r.players} players · {r.teams} teams · {r.sessions} active sessions</p>}
      {kind==="team" && <p>{r.names||"No players yet"}</p>}
      {kind==="player" && <p>{r.teams||"No team yet"}</p>}
      {r.competitionId && <p>Competition #{r.competitionId} · Fixture #{r.number}</p>}
      {r.result && <p>{r.result}</p>}
    </div>
    {cricket?<DeleteRecord {...r}/>:r.self?<span className="badge">You</span>:
      <button className="adminAction" onClick={()=>edit(r)}>{action}</button>}
  </article>;
}

export default function Records({kind,title,version,refresh}) {
  const api=useApi();
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [data,setData]=useState(null);
  const [editing,edit]=useState(null);
  const [message,notice]=useState("");
  const [exporting,setExporting]=useState(false);
  const path="?"+new URLSearchParams({kind,q:query,page});
  useEffect(()=>{
    const controller=new AbortController();
    api(path,{signal:controller.signal}).then(r=>r.json()).then(result=>{
      if (!controller.signal.aborted) setData({path,version,...result});
    }).catch(e=>{if (!controller.signal.aborted) setData({path,version,error:e.message});});
    return ()=>controller.abort();
  },[api,path,version]);
  const listing=data?.path===path && data.version===version?data:null;
  async function download(format) {
    setExporting(true);
    notice("");
    try {
      const response=await api(path+"&format="+format);
      const a=document.createElement("a");
      a.href=URL.createObjectURL(await response.blob());
      a.download="criccore-"+kind+"."+format;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    } catch (e) { notice(e.message); }
    finally {setExporting(false);}
  }
  return <>
    <div className="adminTools">
      <form onSubmit={e=>{e.preventDefault();setPage(0);setQuery(new FormData(e.currentTarget).get("query").trim());notice("");}}>
        <input name="query" type="search" maxLength={80} aria-label={"Search "+title} placeholder={"Search "+title.toLowerCase()+" or scorer ID"}/>
        <button className="round" aria-label="Search"><Search size={17}/></button>
      </form>
      {["csv","xlsx"].map(f=><button key={f} className="adminAction" disabled={exporting||!listing?.rows?.length} onClick={()=>download(f)}>
        <Download size={15}/>{f==="csv"?"CSV":"Excel"}
      </button>)}
    </div>
    <small>Exports include all matching rows, up to 5,000. {query && "Filter · "+query}</small>
    {message && <p role="status">{message}</p>}
    {!listing?<p role="status">Loading…</p>:listing.error?<p role="alert">{listing.error}</p>:<>
      {!listing.rows.length && <p className="py-5">No matching records.</p>}
      {listing.rows.map(r=><Record key={r.id} row={r} kind={kind} edit={edit}/>)}
      {(page>0||listing.more) && <div className="adminTools">
        <button className="adminAction" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
        Page {page+1}
        <button className="adminAction" disabled={!listing.more} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </>}
    {editing && <Editor row={editing} kind={kind} close={()=>edit(null)} done={()=>{edit(null);notice("Changes saved.");refresh();}}/>}
  </>;
}
