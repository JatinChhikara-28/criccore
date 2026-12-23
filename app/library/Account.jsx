import Image from "next/image";
import {useState,useEffect} from "react";
import { Settings, ShieldCheck } from "lucide-react";
import "./account.css";

async function request(data,path="/api/account"){
  const response=await fetch(path,data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{cache:"no-store"});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error || "Please sign in again.");
  return result;
}

export function GoogleNotice(){
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const status=new URLSearchParams(location.search).get("google");
    const text={failed:"Google sign-in could not be verified. Try again.",existing:"Sign in with your password first, then link Google under Account settings.",
      session:"Your sign-in session changed or expired. Allow cookies and try again in one tab on the same site.",
      denied:"Google sign-in was cancelled or access was denied.",
      provider:"CricCore couldn’t complete the request with Google. Please try again shortly.",
      configuration:"Google rejected CricCore’s OAuth configuration. Check the client credentials and redirect URI.",
      expired:"Google rejected the sign-in code. Start a new sign-in from this page.",
      identity:"CricCore couldn’t confirm your Google identity. Try again with a verified Google account.",
      account:"CricCore couldn’t save your session. Please try signing in again.",
      mismatch:"Choose the Google account matching your verified CricCore email.",verify:"Register with email first, then link your Google account.",
      linked:"Google linked successfully.","signed-in":"Signed in with Google."}[status];
    if(text) {
      history.replaceState(null,"","/library");
      queueMicrotask(()=>setMessage(text));
    }
  },[]);
  return message && <p className="accountNotice" role="status">{message}</p>;
}

export function Code(){
  return <label>Six-digit code<input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6}/>
    <small>Check your inbox. This code expires in 10 minutes.</small></label>;
}
function Password({fresh=false}){
  return <label>{fresh?"New password":"Current password"}<input type="password" name={fresh?"newPassword":"password"}
    autoComplete={fresh?"new-password":"current-password"} required minLength={10} maxLength={128}/></label>;
}

function GoogleLabel({children}){
  return <>
    <span className="googleIcon"><Image src="/google-g.svg" width={22} height={22} alt="" unoptimized/></span>
    <span>{children}</span>
  </>;
}

export function Access({submit,register,setRegister,error,busy,clear,google,challenge,resetChallenge}){
  const [forgot,change]=useState(false);
  const [sent,setSent]=useState(false);
  const [note,setNote]=useState("");
  const [waiting,wait]=useState(false);
  async function recover(e){
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    try {
      await request({...data,action:sent?"reset":"forgot"});
      if(sent){change(false);setSent(false);setNote("Password saved. Sign in again.");}
      else {setSent(true);setNote("If an account exists, check your email for a code.");}
    }catch(e){setNote(e.message);}
    finally{wait(false);}
  }
  function toggle(mode){
    change(mode==="forgot");setRegister(mode==="register");clear();setSent(false);setNote("");resetChallenge();
  }
  async function signIn(){
    wait(true);
    try{location.assign((await request({link:false},"/api/google")).url);}
    catch(e){setNote(e.message);wait(false);}
  }
  return <form key={forgot?"forgot":register?"register":"login"} className="card editor" onSubmit={forgot?recover:submit}>
    <h2>{forgot?"Reset password":challenge?"Verify your email":register?"Create account":"Sign in"}</h2>
    <input name="action" type="hidden" value={register?"register":"login"}/>
    <label>Email<input required readOnly={sent||challenge} name="email" type="email" maxLength={254} autoComplete="email"/></label>
    {!forgot && <label hidden={challenge}>Password<input required name="password" type="password" minLength={10} maxLength={128}
      autoComplete={register?"new-password":"current-password"}/><small>10–128 characters</small></label>}
    {(sent||challenge) && <Code/>}
    {sent && <Password fresh/>}
    {note && <p role="status">{note}</p>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy||waiting} className="primary">{forgot?(sent?"Reset password":"Send reset code"):challenge?"Verify email":register?"Register":"Sign in"}</button>
    {(sent||challenge) && <button type="button" disabled={busy||waiting} onClick={()=>{resetChallenge();setSent(false);clear();setNote("You can request another code after one minute.");}}>Request another code</button>}
    {!forgot && !challenge && <button type="button" className="googleAction" disabled={!google||waiting||busy} onClick={signIn}>
      <GoogleLabel>{register?"Sign up with Google":"Sign in with Google"}{!google && <small>Requires Google setup</small>}</GoogleLabel>
    </button>}
    {!forgot && !register && !challenge && <button type="button" onClick={()=>toggle("forgot")}>Forgot password?</button>}
    <button type="button" disabled={busy||waiting} onClick={()=>toggle(forgot||register||challenge?"login":"register")}>
      {register||forgot||challenge?"Back to sign in":"Create account"}
    </button>
  </form>;
}

function Devices({run,busy}){
  const [info,set]=useState(null);
  useEffect(()=>{request().then(set).catch(()=>set({error:true}));},[]);
  if(!info||info.error) return <p>{info?"Unable to load sessions. Sign in again.":"Loading sessions…"}</p>;
  const date=s=>new Date(s).toLocaleString();
  return <>
    <h3>Active sessions</h3>
    {info.sessions.map(s=><div key={s.id} className="line">
      <span className="grow">{s.device}<small>Signed in {date(s.createdAt)} · Expires {date(s.expiresAt)}</small></span>
      {s.current?<strong>This device</strong>:<button type="button" disabled={busy} onClick={()=>run({action:"revoke",id:s.id})}>Sign out device</button>}
    </div>)}
    <button disabled={busy} onClick={()=>run({action:"logoutAll"})}>Sign out everywhere</button>
    <h3>Recent sign-ins</h3>
    {info.history.map(h=><div className="line" key={h.id}>{h.method} · {h.device}<small>{date(h.createdAt)}</small></div>)}
  </>;
}

export function SettingsPanel({user,google,submit,busy,error,clear}){
  const [tab,choose]=useState("");
  const [stage,next]=useState(false);
  const [message,say]=useState("");
  const [saving,save]=useState(false);
  const [revision,refresh]=useState(0);
  function open(t){choose(t);next(false);say("");clear();}
  async function run(data){
    save(true);say("");
    try{
      if(data.action==="link"){
        const flow=await request({...data,link:true},"/api/google");
        location.assign(flow.url);return;
      }
      await request(data);
      if(["emailCode","removeCode"].includes(data.action)){next(true);say("Verification code sent.");}
      else if(data.action==="revoke"){refresh(v=>v+1);say("Device signed out.");}
      else location.replace("/library");
    }catch(e){say(e.message);}
    finally{save(false);}
  }
  const pass=user.hasPassword;
  const actions={profile:"Profile",devices:"Devices & history",...(pass?{password:"Change password",email:"Change email",
    [user.linked?"unlink":"link"]:user.linked?"Unlink Google":"Link Google"}:{}),remove:"Delete account"};
  const action=tab==="email"&&!stage?"emailCode":tab==="remove"&&!pass&&!stage?"removeCode":tab;
  return <section className="card accountBox">
    <div className="flex items-center gap-3 flex-wrap">
      {user.avatar?<Image unoptimized src={user.avatar} width={48} height={48} alt="" className="rounded-full"/>:<ShieldCheck size={23}/>}
      <div className="grow"><b>{user.displayName||"Scorer"}</b><small>{user.verified?"Verified email":"Verification pending"}{user.linked?" · Google connected":""}</small></div>
      <button type="button" className="flex gap-2 items-center" aria-expanded={!!tab} onClick={()=>open(tab?"":"profile")}><Settings size={16}/>Account settings</button>
    </div>
    {tab && <>
      <div className="accountTabs">{Object.entries(actions).map(([k,v])=>
        <button disabled={saving||busy} aria-pressed={tab===k} type="button" key={k} onClick={()=>open(k)}>{v}</button>)}</div>
      {!pass && <p>To add a password, sign out and choose Forgot password. You can then change email or unlink Google.</p>}
      {tab==="devices"?<Devices key={revision} run={run} busy={saving}/>:
      <form key={tab} onSubmit={async e=>{
        e.preventDefault();
        if(tab==="profile"){if(await submit(e)) say("Profile saved.");return;}
        await run({...Object.fromEntries(new FormData(e.currentTarget)),action});
      }}>
        {tab==="profile"?<>
          <input type="hidden" name="action" value="profile"/>
          <label>Display name<input name="displayName" defaultValue={user.displayName??""} maxLength={80}/></label>
          <label>Profile photo<input name="avatar" type="file" accept="image/jpeg,image/webp,image/png"/><small>JPG, PNG or WebP · 2 MB maximum</small></label>
          {user.avatar && <label><input name="remove" type="checkbox"/> Remove profile photo</label>}
        </>:<>
          {tab==="email"&&<><p>Confirm the new address to change it. This signs out all devices and unlinks Google.</p>
            <label>New email<input required type="email" name="email" readOnly={stage}/></label></>}
          {tab==="link" && <p>{google?"Confirm your password, then choose the Google account with the same email.":"Google sign-in needs configuration."}</p>}
          {tab==="remove" && <p role="alert">Permanent deletion removes your account, teams, player profiles, matches, competitions and spectator links immediately. No recovery period. Existing local backups expire on the seven-day rotation.</p>}
          {pass && <Password/>}
          {tab==="password"&&<Password fresh/>}
          {stage && <Code/>}
          {action==="remove" && <label>Type DELETE to confirm<input required pattern="DELETE" name="confirm" autoComplete="off"/></label>}
          {["password","unlink"].includes(tab)&&<small>This signs you out on every device.</small>}
        </>}
        <button disabled={busy||saving||(tab==="link"&&!google)} className={tab==="link"?"googleAction":"primary "+(tab==="remove"?"danger":"")}>
          {({profile:"Save profile",password:"Save password",emailCode:"Send verification code",email:"Confirm new email",link:<GoogleLabel>Continue with Google</GoogleLabel>,
            unlink:"Confirm unlink",removeCode:"Send deletion code",remove:"Permanently delete account"})[action]}</button>
      </form>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}
