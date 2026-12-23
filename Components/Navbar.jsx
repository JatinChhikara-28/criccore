import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, ShieldCheck, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import ThemeSwitch from "./ThemeSwitch";

export function Brand() {
  return <Link href="/#home" className="brand">
    <Image src="/icon.svg" width={40} height={40} alt="" /> CricCore
  </Link>;
}

const paths = {Overview:"/",Series:"/series",Tournament:"/tournaments",Match:"/matches",Stats:"/stats",Rankings:"/rankings"};

export default function Navbar({ active, navigate, profile, onAdmin, accountId }) {
  const router=useRouter();
  const [admin,setAdmin]=useState(false);
  useEffect(()=>{
    let controller;
    function refresh(){
      controller?.abort();
      controller=new AbortController();
      const {signal}=controller;
      fetch("/api/admin?status",{cache:"no-store",signal}).then(r=>r.json()).catch(()=>({})).then(data=>{
        if (signal.aborted) return;
        const allowed=data.admin===true;
        setAdmin(allowed);
        onAdmin?.(allowed);
      });
    }
    refresh();
    window.addEventListener("focus",refresh);
    return ()=>{controller.abort();window.removeEventListener("focus",refresh);};
  },[accountId,onAdmin]);
  const [open, setOpen] = useState(false);
  return (
    <header id="home" onKeyDown={event => {
      if (event.key === "Escape") setOpen(false);
    }}>
      <Brand />
      <nav id="sections" aria-label="Main" className={open ? "expanded" : ""}>
        {["Overview","Series","Tournament","Match","Stats","Rankings"].map(item =>
          <button key={item} aria-current={active === item ? "page" : undefined}
            onClick={() => { setOpen(false); if(navigate) navigate(item); else router.push(paths[item]); }}>{item}</button>
        )}
      </nav>
      <div className="tools">
        <ThemeSwitch />
        {admin && <Link href="/admin" aria-label="Admin dashboard" title="Admin dashboard" className="round"><ShieldCheck size={19}/></Link>}
        <button aria-label="Profile" className="round" onClick={() => {setOpen(false); if(profile) profile(); else router.push("/library");}}>
          <UserRound size={19}/>
        </button>
        <button className="round menu" aria-label="Menu" aria-controls="sections"
          aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={20}/> : <Menu size={20}/>}
        </button>
      </div>
    </header>
  );
}
