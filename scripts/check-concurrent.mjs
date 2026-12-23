import {blank} from "../lib/scoring.mjs";
import {expect} from "@playwright/test";
import {performance} from "node:perf_hooks";

// Invoked by the local fixture runner only, after creating a temporary match.
export async function checkConcurrent({page,base,match}){
  if(base!=="http://127.0.0.1:3422") throw Error("Isolated test server required");
  const post=(path,data)=>page.request.post(base+"/api/"+path,{headers:{Origin:base},data});
  const share=action=>post("share",{action,matchId:match.id});
  const {token}=await (await share("create")).json();
  expect(Boolean(token)).toBe(true);
  const controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(90000)]);
  const clients=24;
  async function viewer(){
    const response=await fetch(base+"/api/live",{signal,headers:{Authorization:"Bearer "+token}});
    expect(response.status).toBe(200);
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer="";
    return async()=>{
      while(true){
        const end=buffer.indexOf("\n\n");
        if(end>=0){
          const frame=buffer.slice(0,end);
          buffer=buffer.slice(end+2);
          if(frame.startsWith("data: "))return JSON.parse(frame.slice(6));
          continue;
        }
        const {value,done}=await reader.read();
        if(done) throw Error("Unexpected disconnect");
        buffer+=value;
      }
    };
  }
  try {
    const viewers=await Promise.all(Array.from({length:clients},viewer));
    async function allAt(revision){
      const frames=await Promise.all(viewers.map(next=>next()));
      for(const frame of frames) {
        if(revision===null) expect(frame.closed).toBe(true);
        else expect(frame.match.revision).toBe(revision);
      }
    }
    await allAt(0);
    const [a,b]=match.teams;
    const ball={...blank,innings:1,striker:a.players[0].playerId,partner:a.players[1].playerId,bowler:b.players[0].playerId,runs:0};
    const times=[];
    for(let revision=0;revision<5;revision++){
      const send=()=>post("score",{id:match.id,revision,command:{type:"add",ball}});
      const start=performance.now();
      if(!revision){
        const writes=await Promise.all([send(),send()]);
        expect(writes.map(w=>w.status()).sort()).toEqual([200,409]);
      }else expect((await send()).status()).toBe(200);
      await allAt(revision+1);
      times.push(Math.round(performance.now()-start));
    }
    expect((await share("revoke")).ok()).toBe(true);
    await allAt(null);
    console.log(clients,"concurrent viewers, write conflict and revocation passed. All-viewer delivery times (ms)",times);
  } finally { controller.abort(); }
}
