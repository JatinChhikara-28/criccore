import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Share2 } from "lucide-react";

async function manage(matchId,action,token) {
  const response = await fetch("/api/share",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({matchId,action,token})});
  if (!response.ok) throw new Error();
  return response.json();
}

export default function Share({matchId}) {
  const key = "criccore-watch-"+matchId;
  const [link,setLink] = useState("");
  const [active,setActive] = useState(false);
  const [busy,setBusy] = useState(true);
  const [message,setMessage] = useState("");
  useEffect(() => {
    let ignore = false;
    let token;
    try { token = sessionStorage.getItem(key); } catch { /* Optional. */ }
    manage(matchId,"status",token).then(status => {
      if (ignore) return;
      setActive(status.active);
      setLink(status.known ? location.origin+"/watch#"+token : "");
      setBusy(false);
    }).catch(() => {if (!ignore) setMessage("Sharing unavailable. Reload to retry.");});
    return () => {ignore = true;};
  },[key,matchId]);

  async function change(action) {
    setBusy(true);
    try {
      const result = await manage(matchId,action);
      setActive(result.active);
      setLink(result.token ? location.origin+"/watch#"+result.token : "");
      try {
        if (result.token) sessionStorage.setItem(key,result.token);
        else sessionStorage.removeItem(key);
      } catch { /* The link is still usable on this page. */ }
      setMessage(result.active ? "Link ready" : "Access revoked");
    } catch { setMessage("Could not update sharing. Reload and try again."); }
    finally { setBusy(false); }
  }

  return <section className="card">
    <div className="panel-head flex-wrap">
      <h2>Spectator access</h2>
      <button className="primary" disabled={busy} onClick={() => change(active ? "revoke":"create")}>
        <Share2 size={16}/>{active ? "Revoke link":"Create spectator link"}
      </button>
    </div>
    <p className="meta">Anyone with the link can view player names, scores and commentary until you revoke access.</p>
    {active && !link && <p>Sharing is active. To issue a fresh link, revoke the existing one first.</p>}
    {link && <div className="flex gap-5 items-center flex-wrap">
      <QRCodeSVG title="Spectator QR code" value={link} size={160} marginSize={4}/>
      <div className="flex-1 min-w-44">
        <label>Spectator link<input value={link} readOnly onFocus={e => e.target.select()}/></label>
        <div className="choices">
          <button onClick={async () => {
            try { await navigator.clipboard.writeText(link); setMessage("Link copied"); }
            catch { setMessage("Select the link above to copy it manually."); }
          }}>Copy link</button>
          <a className="text-link" href={link} target="_blank" rel="noreferrer">Open spectator view</a>
        </div>
        {["localhost","127.0.0.1","[::1]"].includes(location.hostname) &&
          <small>This address only works on this computer. For another device, open CricCore using a reachable network address before sharing.</small>}
      </div>
    </div>}
    {message && <p className="meta" aria-live="polite">{message}</p>}
  </section>;
}
