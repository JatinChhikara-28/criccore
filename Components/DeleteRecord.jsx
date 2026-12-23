"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import {useAdminFetch} from "./AdminVerification";

async function request(send,body,signal) {
  const res=await send("/api/admin",{signal,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}

function Review({kind,id,close}) {
  const send=useAdminFetch();
  const dialog=useRef(null);
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    let alive=true;
    const controller=new AbortController();
    request(send,{kind,id,action:"preview"},controller.signal).then(r=>{if(alive) setPreview(r.preview);})
      .catch(e=>{if(alive) setError(e.message);});
    return ()=>{alive=false;controller.abort();element.close();};
  },[send,kind,id]);
  async function submit(event) {
    event.preventDefault();
    if (!preview || busy) return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const result=await request(send,{kind,id,version:preview.version,action:sent?"delete":"send",...fields});
      if (result.deleted) {
        location.reload();
        return;
      }
      setSent(true);
    } catch (e) {setError(e.message || "Check the record before trying again.");}
    setBusy(false);
  }
  return <dialog ref={dialog} className="card deleteReview" aria-label={"Delete "+kind}
    onCancel={e=>{e.preventDefault();if(!busy) close();}}>
    <form onSubmit={submit}>
      <h2>Delete {kind} permanently?</h2>
      {preview ? <>
        <div><strong>{preview.title}</strong>
          <p>#{id} · Scorer #{preview.ownerId} · {new Date(preview.date).toLocaleDateString()}</p>
        </div>
        <div className="deleteWarning">
          <b>This cannot be undone.</b>
          <p>{preview.total} records will be permanently removed, including {preview.counts.match} match records,
            {" "}{preview.counts.delivery??0} deliveries and {preview.counts.shareLink??0} spectator links.</p>
          <p>Scores, awards and history will be lost. Teams and player profiles will remain.</p>
          {preview.reopen && <p>Fixture #{preview.number} will reopen for replay.</p>}
        </div>
        {sent ? <>
          <label>Email code<input required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}/></label>
          <label>Type DELETE to confirm<input name="confirm" autoComplete="off" required pattern="DELETE"/></label>
        </> : <p>Request a one-time code at your verified administrator email before deleting.</p>}
      </> : !error && <p>Checking affected records…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} className="rounded-full px-4 py-2 bg-indigo-400/15" onClick={close}>Cancel</button>
        {preview && <button type="submit" disabled={busy} className={sent?"deleteFinal":"primary"}>
          {busy?"Please wait…":sent?"Delete permanently":"Send email code"}
        </button>}
      </div>
    </form>
  </dialog>;
}

export default function DeleteRecord({kind,id,locked}) {
  const [open,setOpen]=useState(false);
  return locked ? <small>Locked by a later round</small> : <>
    <button type="button" className="deleteRecord" onClick={()=>setOpen(true)}>
      <Trash2 size={16} aria-hidden/> Delete {kind}
    </button>
    {open && <Review kind={kind} id={id} close={()=>setOpen(false)}/>}
  </>;
}
