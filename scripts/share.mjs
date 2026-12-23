import { createServer } from "node:net";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// ngrok http 3000 may use either IPv4 or IPv6 for localhost.
// Check both before rebuilding so we never replace a running server's assets.
for (const host of ["127.0.0.1", "::1"]) {
  const probe = createServer();
  try {
    await new Promise((resolve, reject) => {
      probe.once("error", reject);
      probe.listen(3000, host, () => probe.close(resolve));
    });
  } catch (error) {
    if (host === "::1" && ["EAFNOSUPPORT","EADDRNOTAVAIL"].includes(error.code)) continue;
    console.error("Cannot use port 3000 on %s (%s). Stop the existing app before running npm run share.",host,error.code);
    process.exit(1);
  }
}

const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const generate=spawnSync(process.execPath,["node_modules/prisma/build/index.js","generate"],{stdio:"inherit"});
if(generate.status!==0) process.exit(generate.status??1);
for (const args of [["build"], ["start", "-H", "127.0.0.1", "-p", "3000"]]) {
  const result = spawnSync(process.execPath, [next, ...args], {stdio:"inherit"});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
