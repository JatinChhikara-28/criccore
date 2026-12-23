import { createHash, randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { blank } from "../lib/scoring.mjs";

export async function checkAdmin({page,base,browser,db,admin,inbox,match}) {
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
  await db.session.update({where:{tokenHash},data:{createdAt:new Date()}});
  const {id,ownerId,teams}=match;
  const [a,b]=teams;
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
  console.log("Admin scope, freshness, OTP, deletion, fixture replay, locks and preserved library passed.");
}
