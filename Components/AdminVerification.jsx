"use client";

import {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";

const AdminFetch=createContext(null);
export const useAdminFetch=()=>useContext(AdminFetch);

export default function AdminVerification({children}) {
  const path=usePathname();
  const pending=useRef(null);
  const [prompt,setPrompt]=useState(null);
  useEffect(()=>()=>pending.current?.(false),[path]);
  const send=useCallback(async(url,options)=>{
    const response=await fetch(url,options);
    if(response.status!==403 || !(await response.clone().json().catch(()=>null))?.verificationRequired)
      return response;
    if(options.signal?.aborted || pending.current) return response;
    const approved=await new Promise(resolve=>{
      const abort=()=>finish(false);
      function finish(ok) {
        options.signal?.removeEventListener("abort",abort);
        pending.current=null;
        setPrompt(null);
        resolve(ok);
      }
      pending.current=finish;
      options.signal?.addEventListener("abort",abort);
      setPrompt({finish});
    });
    if(!approved) throw new Error("Verification cancelled.");
    return fetch(url,options);
  },[]);
  return <AdminFetch.Provider value={send}>
    {children}
    {prompt && <Verification finish={prompt.finish}/>}
  </AdminFetch.Provider>;
}

function Verification({finish}) {
  const ref=useRef(null);
  const [sent,setSent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  async function submit(event) {
    event.preventDefault();
    if(busy) return;
    const form=event.currentTarget;
    const send=!sent || event.nativeEvent.submitter?.value==="resend";
    setBusy(true);
    setError("");
    try {
      const response=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(send?{action:"verificationCode"}:{action:"verifyAccess",code:form.elements.code.value})});
      const data=await response.json();
      if(!response.ok) return setError(data.error);
      if(send) {form.reset();setSent(true);}
      else if(data.verified) finish(true);
    } catch {setError("Could not verify access. Please try again.");}
    finally {setBusy(false);}
  }
  return <dialog ref={ref} className="adminVerify" aria-labelledby="verify-title"
    onCancel={e=>{e.preventDefault();if(!busy) finish(false);}}>
    <form onSubmit={submit} className="grid gap-4">
      <h2 id="verify-title" className="text-2xl font-semibold">Verify admin access</h2>
      <p>{sent?"Enter the six-digit code sent to your admin email. It expires in 10 minutes.":"Your 15-minute verification window has ended. Send a code to your admin email to continue."}</p>
      {sent && <label>Admin code<input name="code" autoFocus required autoComplete="one-time-code"
        inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>}
      <p className="text-sm">Verification resumes your pending action and grants 15 minutes of admin access.</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} type="button" onClick={()=>finish(false)}>Cancel</button>
        <button disabled={busy} className="bg-cobalt text-white">{sent?"Verify and continue":"Send verification code"}</button>
        {sent && <button disabled={busy} value="resend" formNoValidate>Resend code</button>}
      </div>
    </form>
  </dialog>;
}
