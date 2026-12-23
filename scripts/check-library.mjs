import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { checkMatches } from "./check-matches.mjs";
import { checkScoring } from "./check-scoring.mjs";
import { checkLive } from "./check-live.mjs";
import { checkSeries } from "./check-series.mjs";
import { checkTournament } from "./check-tournament.mjs";
import { checkRankings } from "./check-rankings.mjs";
import { db, testUrl } from "./test-db.mjs";
const emails = [randomUUID()+"@example.invalid",randomUUID()+"@example.invalid"];
const password = randomUUID();
const base = "http://127.0.0.1:3422";
const browser = await chromium.launch({channel:"msedge"});
const inbox=new Map();
const admin=process.argv.includes("--admin") ? await db.user.create({data:{email:emails[1],verifiedAt:new Date()}}) : null;
const server = spawn(process.execPath,["--require","./scripts/test-providers.cjs","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3422"],{
  stdio:["ignore","inherit","inherit","ipc"],windowsHide:true,env:{...process.env,
    CRICCORE_TEST_DB:"1",ADMIN_USER_ID:admin ? String(admin.id) : "",CLOUDINARY_URL:"cloudinary://123:fixture@criccore-test",
    POSTGRES_URL:testUrl,RESEND_API_KEY:"test-only",RESEND_FROM:"test@example.invalid",APP_URL:base,GOOGLE_CLIENT_ID:"test-client",
    GOOGLE_CLIENT_SECRET:"test",AUTH_CODE_SECRET:randomUUID()}});
server.on("message",m=>{if(m.email) inbox.set(m.email,m.code);});
try {
  await expect.poll(async () => fetch(base).then(r => r.status).catch(() => 0),{timeout:30000}).toBe(200);
  const scorer = await browser.newContext();
  const page = await scorer.newPage();
  const errors = [];
  page.on("console",entry=>{
    if(entry.type()==="error" && /content security policy/i.test(entry.text())) errors.push("Page CSP violation");
  });
  const home=await page.request.get(base);
  const headers=home.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["permissions-policy"]).toContain("camera=()");
  const csp=headers["content-security-policy"];
  const nonce=csp.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  expect((await home.text()).includes('nonce="'+nonce+'"')).toBe(true);
  expect((await page.request.get(base)).headers()["content-security-policy"]).not.toEqual(csp);
  page.on("pageerror",e => errors.push(e.message));
  const click = name => page.getByRole("button",{name,exact:true}).click();
  const field = name => page.locator('[name="'+name+'"]');
  const state = async () => (await page.request.get(base+"/api/library")).json();
  const post = form => page.request.post(base+"/api/library",{form,headers:{Origin:base}});
  async function account(email,register) {
    if (register) {
      await expect(page.getByRole("button",{name:"Sign in with Google"})).toBeVisible();
      await click("Create account");
      const google=page.getByRole("button",{name:"Sign up with Google"});
      await expect(google).toBeVisible();
      await expect(google.locator("img")).toHaveJSProperty("naturalWidth",24);
    }
    await field("email").fill(email);
    await field("password").fill(password);
    await click(register ? "Register" : "Sign in");
    if(register){
      await expect.poll(()=>inbox.get(email),{timeout:12000}).toBeTruthy();
      await field("code").fill(inbox.get(email));
      await click("Verify email");
    }
    await expect(page.getByText(email)).toBeVisible({timeout:15000});
  }
  async function layout(name) {
    for (const width of [1280,1024,768,390,320]) {
      await page.setViewportSize({width,height:850});
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width !== 320) await page.screenshot({path:".next-postgres/"+name+width+".png",fullPage:true});
      if(width===1280 || width===390) {
        await click("Glass Cobalt");
        await expect(page.locator("html")).toHaveClass(/dark/);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
        await page.screenshot({path:".next-postgres/"+name+"Dark"+width+".png",fullPage:true});
        await click("Light");
        await expect(page.locator("html")).toHaveClass(/light/);
      }
    }
  }
  page.on("pageerror",e => console.error(e.message));
  if (admin || ["--scoring","--live","--series","--tournament","--rankings","--accounts","--concurrent"].some(flag => process.argv.includes(flag))) {
    await page.goto(base+"/library");
    await account(emails[0],true);
    const payload = {
      sides:[["Stars","Alex,Chris,Dylan"],["Rangers","Jordan,Quinn"]].map(([name,list]) =>
        ({teamId:null,name,ids:[],names:list.split(",")})),
      format:"CUSTOM",overs:8,ballsPerOver:5,widePenalty:2,noBallPenalty:3,freeHit:false,lastMan:true,bowlerLimit:4,tossSide:2,decision:"BOWL",virtualToss:false,
    };
    const response = await page.request.post(base+"/api/matches",{headers:{Origin:base},data:payload});
    expect(response.status()).toBe(201);
    if (admin) {
      const {checkAdmin}=await import("./check-admin.mjs");
      await checkAdmin({page,base,browser,db,admin,inbox,match:await response.json(),password,email:emails[0]});
    } else if (process.argv.includes("--concurrent")) {
      const {checkConcurrent}=await import("./check-concurrent.mjs");
      await checkConcurrent({page,base,match:await response.json()});
    } else if (process.argv.includes("--accounts")) {
      const {checkAccounts}=await import("./check-accounts.mjs");
      await checkAccounts({page,base,layout,browser,db,emails,password,click,inbox,state,post});
    } else if (process.argv.includes("--rankings")) await checkRankings({page,base,layout,payload,match:await response.json()});
    else if (process.argv.includes("--tournament")) await checkTournament({page,base,layout,emails,account,click,payload});
    else if (process.argv.includes("--series")) await checkSeries({page,base,layout,emails,password,account,click});
    else if (process.argv.includes("--live")) await checkLive({page,base,browser,match:await response.json(),layout,fixture:payload});
    else await checkScoring({page,base,db,match:await response.json(),layout});
  } else {
  await page.goto(base);
  await click("Profile");
  await expect(field("email")).toBeVisible();
  await layout("account");
  expect((await post({action:"team",name:"No session"})).status()).toBe(401);
  await account(emails[0],true);
  await click("New player");
  await field("name").fill("Alex Lee");
  await field("role").selectOption("BATTER");
  const buffer = await sharp({create:{width:80,height:60,channels:3,background:"#1f4fff"}}).png().toBuffer();
  await field("avatar").setInputFiles({name:"sample.png",mimeType:"image/png",buffer});
  await click("Save player");
  await expect(page.locator(".columns-grid img")).toHaveCount(1);
  await click("Bulk add");
  await field("names").fill("Alex Lee, Sam");
  await click("Add players");
  await expect(page.locator(".editor").getByRole("alert")).toContainText("already exists");
  await field("names").fill("Sam Rao, Jo Kim\nMax Jones");
  await click("Add players");
  await expect(page.locator(".initials")).toHaveCount(3);
  for (const team of ["Falcons","Royals"]) {
    await click("New team");
    await field("name").fill(team);
    await page.getByText("Alex Lee",{exact:true}).click();
    await click("Save team");
    await expect(page.getByText(team,{exact:true}).first()).toBeVisible({timeout:20000});
  }
  await layout("library");
  const {players,teams} = await state();
  expect(players).toHaveLength(4);
  const alex = players.find(p => p.name === "Alex Lee");
  expect(alex.avatar).toMatch(/^\/api\/avatar\?id=/);
  expect((await page.request.get(base+alex.avatar)).status()).toBe(200);
  const outsider=await browser.newContext();
  expect((await outsider.request.get(base+alex.avatar)).status()).toBe(401);
  await outsider.close();
  expect(teams.map(t => t.roster[0].playerId)).toEqual([alex.id,alex.id]);
  await page.getByText("Alex Lee",{exact:true}).click();
  await field("remove").check();
  await field("role").selectOption("BOWLER");
  await click("Save player");
  await expect(page.locator(".initials")).toHaveCount(4);
  expect((await page.request.get(base+alex.avatar)).status()).toBe(404);
  await page.getByText("Falcons",{exact:true}).first().click();
  await page.getByText("Alex Lee",{exact:true}).click();
  await click("Save team");
  await expect(page.getByText("Players · 0",{exact:true})).toBeVisible();
  await click("Sign out");
  await expect(field("email")).toBeVisible();
  expect((await state()).user).toBeNull();
  await account(emails[1],true);
  expect((await state()).players).toHaveLength(0);
  expect((await post({action:"player",id:alex.id,name:"Changed",role:"BATTER"})).status()).toBe(404);
  expect((await post({action:"team",name:"Invalid",player:alex.id})).status()).toBe(404);
  expect((await state()).teams).toHaveLength(0);
  await click("Sign out");
  await account(emails[0],false);
  await page.reload();
  await expect(page.getByText("Alex Lee")).toBeVisible();
  expect((await state()).players.find(p => p.id === alex.id).role).toBe("BOWLER");
  await checkMatches({page,click,base,db,emails,password,layout});
  }
  expect(errors).toEqual([]);
  console.log("Browser checks passed.");
} finally {
  await browser.close();
  server.kill();
  const where = {owner:{email:{in:emails}}};
  const matches = await db.match.findMany({where,select:{id:true}});
  const scored = {matchId:{in:matches.map(m => m.id)}};
  await db.$transaction([
    db.emailChallenge.deleteMany({where:{userId:{in:admin?[admin.id]:[]}}}),
    db.shareLink.deleteMany({where:scored}),
    db.scoreChange.deleteMany({where:scored}),
    db.playerMatchStats.deleteMany({where:scored}),
    db.fieldingEvent.deleteMany({where:scored}),
    db.dismissal.deleteMany({where:scored}),
    db.delivery.deleteMany({where:scored}),
    db.innings.deleteMany({where:{match:where}}),
    db.matchPlayer.deleteMany({where:{team:{team:where}}}),
    db.matchTeam.deleteMany({where:{team:where}}),
    db.match.deleteMany({where}),
    db.fixture.deleteMany({where:{competition:where}}),
    db.competitionTeam.deleteMany({where:{competition:where}}),
    db.tournamentGroup.deleteMany({where:{competition:where}}),
    db.competition.deleteMany({where}),
    db.teamPlayer.deleteMany({where:{team:where}}),
    db.team.deleteMany({where}),db.player.deleteMany({where}),
    db.user.deleteMany({where:{email:{in:emails}}}),
  ]);
  await db.$disconnect();
}

