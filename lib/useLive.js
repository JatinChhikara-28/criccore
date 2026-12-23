"use client";
import { useState, useEffect } from "react";

// Fetch the event stream so spectator credentials stay out of request URLs.
export function useLive(spectator=false,ratings=false) {
  const [view,setView] = useState({loading:true});
  useEffect(() => {
    let controller, timer;
    function connect() {
      controller?.abort();
      clearTimeout(timer);
      controller = new AbortController();
      const {signal} = controller;
      const token = location.hash.slice(1);
      if (spectator && !/^[\w-]{43}$/.test(token)) return setView({closed:true});
      async function read() {
        let delay=2500,renew=false;
        try {
          const response = await fetch(ratings?"/api/live?ratings":"/api/live",{signal,cache:"no-store",
            headers:spectator ? {Authorization:"Bearer "+token} : {}});
          if (signal.aborted) return;
          if (response.status === 403) return setView({closed:true});
          if (response.status === 429) delay=10000+Math.floor(Math.random()*3000);
          if (!response.ok) throw new Error();
          const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
          let text = "";
          while (!signal.aborted) {
            const {done,value} = await reader.read();
            if (signal.aborted) return;
            if (done) break;
            text += value;
            const frames = text.split("\n\n");
            text = frames.pop();
            for (const frame of frames) {
              if (frame===": renew") {renew=true;continue;}
              if (!frame.startsWith("data: ")) continue;
              const data = JSON.parse(frame.slice(6));
              setView(data);
              if (data.closed) return;
            }
          }
        } catch { /* Reconnect after a transport failure. */ }
        if (!signal.aborted) {
          if (!renew) setView({offline:true});
          timer = setTimeout(connect,renew ? 100 : delay);
        }
      }
      read();
    }
    connect();
    if (spectator) window.addEventListener("hashchange",connect);
    else window.addEventListener("focus",connect);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("hashchange",connect);
      window.removeEventListener("focus",connect);
    };
  },[spectator,ratings]);
  return view;
}
