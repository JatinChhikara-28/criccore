"use client";

import { useEffect, useState } from "react";
import Navbar from "@/Components/Navbar";
import DeleteRecord from "@/Components/DeleteRecord";
import "../dashboard.css";
import "../library/library.css";
import "../matches/matches.css";

function Records({kind}) {
  const [cursor,setCursor]=useState([]);
  const [listing,setListing]=useState(null);
  const before=cursor.at(-1);
  useEffect(()=>{
    let alive=true;
    fetch("/api/admin?kind="+kind+(before?"&before="+before:""),{cache:"no-store"})
      .then(r=>r.json()).then(data=>{if(alive) setListing(data);})
      .catch(()=>{if(alive) setListing({error:"Could not load the admin dashboard."});});
    return ()=>{alive=false;};
  },[kind,before]);
  function go(next) {setListing(null); setCursor(next);}
  if (!listing) return <p>Checking access…</p>;
  if (listing.error) return <p role="alert">{listing.error}</p>;
  return <>
    {listing.rows.length===0 && <p>No records on this page.</p>}
    {listing.rows.map(row=><article key={row.id} className="card flex items-center justify-between flex-wrap gap-4">
      <div className="min-w-0 wrap-anywhere">
        <h2>{row.title}</h2>
        <p className="meta">#{row.id} · Scorer #{row.ownerId} · {new Date(row.date).toLocaleDateString()} · {row.status}</p>
        {row.competitionId && <p>Competition #{row.competitionId} · Fixture #{row.number}</p>}
      </div>
      <DeleteRecord {...row}/>
    </article>)}
    <div className="choices">
      {before && <button onClick={()=>go(cursor.slice(0,-1))}>Previous</button>}
      {listing.more && <button onClick={()=>go([...cursor,listing.rows.at(-1).id])}>Next</button>}
    </div>
  </>;
}

export default function Admin() {
  const [kind,choose]=useState("match");
  const [allowed,setAllowed]=useState(null);
  return <div className="dashboard library matches">
    <Navbar onAdmin={setAllowed}/>
    <main>
      {allowed ? <>
        <section className="ribbed"><span className="label">Administrator · All scorers</span><h1>Manage records</h1>
          <p>Review the scorer and record number carefully. Deletion is permanent.</p>
        </section>
        <div className="choices">{Object.entries({match:"Matches",series:"Series",tournament:"Tournaments"}).map(([k,label])=>
          <button key={k} aria-pressed={kind===k} onClick={()=>choose(k)}>{label}</button>)}</div>
        <Records key={kind} kind={kind}/>
      </> : <p role="status">{allowed===null?"Checking access…":"Administrator access required."}</p>}
    </main>
  </div>;
}
