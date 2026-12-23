import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const action=process.argv[2];
const file=join(process.env.LOCALAPPDATA || "", "CricCore", "postgres17", "local.env");
if (process.platform!=="win32" || !existsSync(file)) {
  if (action==="auto") process.exit(0);
  throw new Error("Local CricCore PostgreSQL is not configured on this machine.");
}
function run(command,args) {
  const result=spawnSync(command,args,{stdio:"inherit",windowsHide:true});
  if(result.error) throw result.error;
  if(result.status!==0) process.exit(result.status??1);
}
run("powershell.exe",["-NoProfile","-File","scripts/ensure-postgres.ps1"]);
if(action==="studio") {
  run(process.execPath,["node_modules/prisma/build/index.js","studio","--config","scripts/postgres-studio.config.mjs","--port","5555"]);
}
if(action==="dbeaver") {
  run(join(process.env.LOCALAPPDATA,"DBeaver","dbeaver.exe"),["-con","driver=postgresql|host=127.0.0.1|port=55432|database=criccore|user=criccore_app|name=CricCore Local|save=false"]);
}
