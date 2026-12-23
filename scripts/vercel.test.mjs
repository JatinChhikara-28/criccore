import { it,expect,vi } from "vitest";
import { poolOptions } from "../lib/poolOptions.mjs";
import { stream } from "../lib/live.js";

const cloud="postgresql://criccore_app.demo:fixture@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt";
const local="postgresql://localhost:55432/criccore_test";

it("uses the transaction endpoint on Vercel and preserves the original TLS settings",()=>{
  const expected=cloud.replace(":5432",":6543");
  for (const connection of [cloud,expected]) {
    expect(poolOptions(connection,true)).toMatchObject({
      schema:"criccore",pool:{connectionString:expected,max:2,allowExitOnIdle:true},
    });
  }
  expect(poolOptions(cloud,false).pool.connectionString).toBe(cloud);
  expect(()=>poolOptions(local,false)).toThrow();
  expect(()=>poolOptions(cloud,false,true)).toThrow();
  const fixture="postgresql://criccore_app:fixture@127.0.0.1:55432/criccore_test";
  expect(poolOptions(fixture,false,true)).toMatchObject({schema:"public",pool:{max:5}});
  expect(()=>poolOptions(fixture,true,true)).toThrow();
  expect(()=>poolOptions(fixture,false)).toThrow();
});

it("rejects local, privileged and unverified connections on Vercel",()=>{
  for(const value of [undefined,local,cloud.replace("criccore_app.demo","postgres.demo"),
    cloud.replace("verify-full","disable"),cloud.split("&")[0],cloud+"&sslmode=disable"]) {
    expect(()=>poolOptions(value,true)).toThrow();
  }
});

it("closes Vercel streams cleanly before the platform deadline and releases timers",async()=>{
  vi.useFakeTimers();
  vi.stubEnv("VERCEL","1");
  try {
    const response=stream(new Request("https://example.invalid"),42,async()=>null);
    const body=response.text();
    await vi.advanceTimersByTimeAsync(240000);
    expect(await body).toMatch(/: renew\n\n$/);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  }
});
