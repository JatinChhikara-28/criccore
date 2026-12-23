import { createHash } from "node:crypto";

export const digest = token => createHash("sha256").update(token).digest("hex");
const watchers = globalThis.criccoreWatchers ??= new Map();
const reads = new Map();

// Only simultaneous readers of the same spectator token and revision share work.
// A later poll always validates access again, including after revocation.
export function sharedRead(key,read) {
  if(!reads.has(key)) reads.set(key,Promise.resolve().then(read).finally(()=>reads.delete(key)));
  return reads.get(key);
}

export function notify(ownerId) {
  for (const wake of watchers.get(ownerId) ?? []) wake();
}

// Push local commits immediately. A periodic check also catches commits from
// another server process and closes revoked or expired streams.
export function stream(request, ownerId, read) {
  let timer, renewal, stopped = false, running = false, pending = false;
  let previous, lastSent = 0;
  const listeners = watchers.get(ownerId) ?? new Set();
  if(listeners.size>=128) return new Response(null,{status:429,headers:{"Retry-After":"10"}});
  const encoder = new TextEncoder();
  let controller;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    clearTimeout(renewal);
    request.signal.removeEventListener("abort",stop);
    listeners.delete(wake);
    if (!listeners.size) watchers.delete(ownerId);
    try { controller.close(); } catch { /* Browser disconnected. */ }
  }
  async function wake() {
    if (stopped) return;
    if (running) { pending = true; return; }
    if(controller.desiredSize<=0) return stop();
    running = true;
    clearTimeout(timer);
    try {
      const update = await read(previous);
      if (stopped) return;
      if (update) {
        controller.enqueue(encoder.encode("data: "+JSON.stringify(update.data)+"\n\n"));
        lastSent = Date.now();
        previous = update.version;
        if (update.data.closed) return stop();
      } else if (Date.now()-lastSent > 12000) {
        controller.enqueue(encoder.encode(": keep-alive\n\n"));
        lastSent = Date.now();
      }
    } catch {
      stop();
    } finally {
      running = false;
      if (!stopped) timer = setTimeout(wake,pending ? 0 : 3000);
      pending = false;
    }
  }
  const body = new ReadableStream({
    start(c) {
      controller = c;
      watchers.set(ownerId,listeners);
      listeners.add(wake);
      request.signal.addEventListener("abort",stop,{once:true});
      // Give the browser time to open a fresh request before the function deadline.
      if (process.env.VERCEL==="1") renewal=setTimeout(()=>{
        if (!stopped && controller.desiredSize>0) controller.enqueue(encoder.encode(": renew\n\n"));
        stop();
      },240000);
      if (request.signal.aborted) stop();
      else wake();
    },
    cancel:stop,
  });
  return new Response(body,{headers:{
    "Content-Type":"text/event-stream; charset=utf-8",
    "Cache-Control":"private, no-store, no-transform",
    "X-Accel-Buffering":"no",
  }});
}
