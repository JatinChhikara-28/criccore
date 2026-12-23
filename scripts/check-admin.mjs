import { createHash, randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { blank } from "../lib/scoring.mjs";

export async function checkAdmin({page,base,browser,db,admin,inbox,match,password,email}) {
  const digest=s=>createHash("sha256").update(s).digest("hex");
  const root=await browser.newPage({viewport:{width:390,height:850}});
  const endpoint=base+"/api/admin";
  const headers={Origin:base};
  const target={id:match.id,kind:"match"};
  const post=(data,client=root)=>client.request.post(endpoint,{headers,data});
  const preview={...target,action:"preview"};
  expect((await post(preview)).status()).toBe(403);
  expect((await post(preview,page)).status()).toBe(403);
  expect((await page.request.get(endpoint+"?kind=match")).status()).toBe(403);
  await page.goto(base+"/matches");
  await expect(page.getByRole("link",{name:"Start match"})).toBeVisible();
  await expect(page.locator(".deleteRecord")).toHaveCount(0);

  const token=randomUUID(), tokenHash=digest(token);
  await db.session.create({data:{userId:admin.id,device:"Test",tokenHash,
    createdAt:new Date(Date.now()-3600000),expiresAt:new Date(Date.now()+3600000)}});
  await root.context().addCookies([{url:base,name:"criccore-session",value:token}]);
  expect((await post(preview)).status()).toBe(403);
  expect((await post({action:"verificationCode"},page)).status()).toBe(403);
  await root.goto(base+"/admin");
  await root.getByRole("button",{name:"CSV",exact:true}).click();
  await root.getByText("Send verification code").click();
  await expect(root.getByLabel("Admin code")).toBeVisible();
  const otp=inbox.get(admin.email);
  await root.getByLabel("Admin code").fill(otp==="000000"?"000001":"000000");
  await root.getByText("Verify and continue").click();
  await expect(root.getByText(/Invalid or expired code/)).toBeVisible();
  expect((await post(preview)).status()).toBe(403);
  await root.getByLabel("Admin code").fill(otp);
  const download=root.waitForEvent("download",{timeout:10000});
  await root.getByText("Verify and continue").click();
  expect((await download).suggestedFilename()).toContain(".csv");
  expect((await post({action:"verifyAccess",code:otp})).status()).toBe(400);
  inbox.delete(admin.email);
  const {id,ownerId,teams}=match;
  const [a,b]=teams;
  const get=async kind=>root.request.get(endpoint+"?kind="+kind);
  expect((await page.request.get(endpoint+"?kind=user&format=csv")).status()).toBe(403);
  expect((await post({action:"suspend",id:ownerId},page)).status()).toBe(403);
  expect((await post({action:"suspend",id:admin.id})).status()).toBe(403);
  const usage=await (await get("overview")).json();
  expect(usage.bytes).toBeGreaterThan(0);
  expect(usage.sizes.length).toBeGreaterThanOrEqual(24);
  const accounts=await (await get("user&q="+encodeURIComponent(email))).json();
  expect(accounts.rows).toHaveLength(1);
  expect(JSON.stringify(accounts)).not.toMatch(/passwordHash|googleId|tokenHash/);
  const sessions=await (await get("session&q="+encodeURIComponent(email))).json();
  expect(sessions.rows[0].ownerId).toBe(ownerId);
  expect(JSON.stringify(sessions)).not.toContain("tokenHash");
  const csv=await (await get("user&format=csv")).text();
  expect(csv).toContain(email);
  expect(csv).not.toContain(password);
  const excel=await get("player&format=xlsx");
  expect(excel.status()).toBe(200);
  expect((await excel.body()).subarray(0,2).toString()).toBe("PK");
  const ball={...blank,innings:1,striker:a.players[0].playerId,partner:a.players[1].playerId,
    bowler:b.players[0].playerId,dismissal:"CAUGHT",fielder:b.players[1].playerId};
  const score=await page.request.post(base+"/api/score",{headers,data:{id,revision:0,command:{type:"add",ball}}});
  expect(score.status()).toBe(200);
  await db.shareLink.create({data:{ownerId,matchId:id,tokenHash:digest(randomUUID())}});
  async function competition(format) {
    const c=await db.competition.create({data:{ownerId,name:"Demo "+format,format,matchCount:1,overs:8,playersPerSide:2}});
    const competitionId=c.id;
    const group=await db.tournamentGroup.create({data:{competitionId,name:"Test group"}});
    await db.competitionTeam.createMany({data:teams.map(t=>({competitionId,ownerId,teamId:t.teamId,groupId:group.id}))});
    await db.fixture.create({data:{competitionId,number:1,homeId:a.teamId,awayId:b.teamId,scheduledAt:new Date(),venue:"",format:"CUSTOM",overs:8}});
    return competitionId;
  }
  const series=await competition("SERIES"), tournament=await competition("GROUPS");
  const first=(await (await post(preview)).json()).preview;
  await db.match.update({where:{id},data:{competitionId:series,number:1,locked:true}});
  expect((await post(preview)).status()).toBe(409);
  await db.match.update({where:{id},data:{locked:false}});
  expect((await post({...target,action:"send",version:first.version})).status()).toBe(409);
  const {version}= (await (await post(preview)).json()).preview;
  await root.goto(base+"/admin");
  await expect(root.getByText("Backup status")).toBeVisible();
  await root.getByRole("button",{name:"Teams",exact:true}).click();
  await root.locator("article").filter({hasText:"Stars"}).getByText("Edit team").first().click();
  await expect(root.locator(".adminRoster input")).toHaveCount(5);
  await root.locator(".adminRoster input").first().uncheck();
  await root.getByText("Save changes").click();
  await expect(root.getByText("Changes saved.")).toBeVisible();
  expect(await db.teamPlayer.count({where:{teamId:a.teamId}})).toBe(2);
  expect(await db.matchPlayer.count({where:{matchId:id}})).toBe(5);
  const foreign=await db.player.create({data:{ownerId:admin.id,name:"Other scorer"}});
  expect((await post({action:"team",id:a.teamId,ownerId,name:"Changed",players:[foreign.id]})).status()).toBe(400);
  const playerId=a.players[0].playerId;
  expect((await post({action:"player",id:playerId,ownerId,name:"Alex R",role:"BOWLER"})).status()).toBe(200);
  expect((await db.player.findUnique({where:{id:playerId}})).name).toBe("Alex R");
  await expect(root.getByText("Backup status")).toBeVisible();
  await root.getByRole("button",{name:"Glass Cobalt"}).click();
  for (const width of [320,390,1024,1280]) {
    await root.setViewportSize({width,height:850});
    expect(await root.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await root.screenshot({path:".next-postgres/admin-demo.png",fullPage:true});
  await root.getByRole("button",{name:"Light",exact:true}).click();
  await root.screenshot({path:".next-postgres/admin-light.png",fullPage:true});
  await root.getByRole("button",{name:"Matches",exact:true}).click();
  await root.locator("article").filter({hasText:"Scorer #"+ownerId+" "}).getByText("Delete match").click({timeout:8000});
  await expect(root.getByText(/cannot be undone/)).toBeVisible();
  await root.getByText("Send email code").click();
  await expect(root.getByLabel("Email code")).toBeVisible();
  const code=inbox.get(admin.email);
  const deletion={...target,action:"delete",confirm:"DELETE",code,version};
  expect((await post(deletion,page)).status()).toBe(403);
  expect((await post({...deletion,confirm:""})).status()).toBe(400);
  expect((await post({...deletion,code:code==="123456"?"654321":"123456"})).status()).toBe(400);
  await root.getByLabel("Email code").fill(code);
  await root.getByLabel("Type DELETE").fill("DELETE");
  const saved=root.waitForResponse(r=>r.url()===endpoint && r.request().method()==="POST");
  await root.getByText("Delete permanently").click();
  expect((await saved).status()).toBe(200);
  expect((await post(deletion)).status()).toBe(404);
  expect(await db.fixture.findFirst({where:{competitionId:series}})).toMatchObject({revision:1,abandoned:false});
  for (const model of ["delivery","dismissal","fieldingEvent","scoreChange","matchPlayer","playerMatchStats","shareLink"])
    expect(await db[model].count({where:{matchId:id}})).toBe(0);
  for (const [kind,competitionId] of [["series",series],["tournament",tournament]]) {
    // Clear only this disposable email's one-minute cooldown between tests.
    const key=digest("send:"+admin.email+":60:"+Math.floor(Date.now()/60000));
    await db.authLimit.deleteMany({where:{key}});
    const game=await db.match.create({data:{competitionId,ownerId,number:1,overs:8,locked:true}});
    const body={id:competitionId,kind};
    const info=(await (await post({...body,action:"preview"})).json()).preview;
    inbox.delete(admin.email);
    expect((await post({...body,action:"send",version:info.version})).status()).toBe(200);
    await expect.poll(()=>inbox.has(admin.email)).toBe(true);
    expect((await post({...deletion,...body,version:info.version,code:inbox.get(admin.email)})).status()).toBe(200);
    expect(await db.match.count({where:{id:game.id}})).toBe(0);
    for(const model of ["fixture","competitionTeam","tournamentGroup"])
      expect(await db[model].count({where:{competitionId}})).toBe(0);
  }
  expect(await db.team.count({where:{ownerId}})).toBe(2);
  expect(await db.player.count({where:{ownerId}})).toBe(5);
  const login=()=>page.request.post(base+"/api/library",{headers,form:{action:"login",email,password}});
  expect((await post({action:"revoke",id:sessions.rows[0].id,ownerId})).status()).toBe(200);
  expect((await (await page.request.get(base+"/api/library")).json()).user).toBeNull();
  expect((await login()).status()).toBe(200);
  expect((await post({action:"suspend",id:ownerId})).status()).toBe(200);
  expect(await db.session.count({where:{userId:ownerId}})).toBe(0);
  expect((await login()).status()).toBe(403);
  expect((await post({action:"reactivate",id:ownerId})).status()).toBe(200);
  expect((await login()).status()).toBe(200);
  console.log("Usage, roster isolation, profiles, exports, revocation, suspension and reactivation passed.");
  console.log("Admin scope, freshness, OTP, deletion, fixture replay, locks and preserved library passed.");
}
