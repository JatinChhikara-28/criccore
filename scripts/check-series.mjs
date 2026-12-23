import { expect } from "@playwright/test";
import { blank } from "../lib/scoring.mjs";

export async function checkSeries({page,base,layout,emails,password,account,click}) {
  const post = (path,data) => page.request.post(base+"/api/"+path,{headers:{Origin:base},data});
  const get = async () => (await (await page.request.get(base+"/api/series")).json()).series[0];
  const wait = {timeout:20000};
  await page.goto(base+"/");
  await click("New series");
  await page.getByLabel("Series name").fill("Summer Shield");
  for (const name of ["Stars","Rangers"]) await page.locator(".squads label").filter({hasText:name}).first().click();
  await page.getByLabel("Matches",{exact:true}).fill("3");
  await page.getByLabel("Venue",{exact:true}).fill("North Ground");
  await click("Generate fixtures");
  const row = page.locator(".fixture-row").first();
  await row.getByLabel("Format").selectOption("CUSTOM");
  await row.getByLabel("Overs").fill("1");
  await click("Save series");
  await expect(page.getByText("Fixtures & results")).toBeVisible(wait);
  const series = await get();
  expect(series.fixtures.map(f => f.overs)).toEqual([1,20,20]);
  const second = page.locator(".fixture-row").nth(1);
  await second.getByText("Edit fixture").click();
  await second.getByLabel("Venue").fill("East Ground");
  await second.getByLabel("Date & time").fill("2027-02-10T14:30");
  await second.getByLabel("Format").selectOption("ODI");
  await click("Save changes");
  await expect(second).toContainText("East Ground",wait);
  await expect(second).toContainText("50 overs");
  page.once("dialog",dialog => dialog.accept());
  await page.locator(".fixture-row").last().getByText("Abandon").click();
  await expect(page.locator(".fixture-row").last()).toContainText("ABANDONED",wait);
  await row.getByText("Set lineup & toss").click();
  for (const block of await page.locator(".squad").all()) {
    await block.getByRole("checkbox").nth(0).check();
    await block.getByRole("checkbox").nth(1).check();
  }
  await page.getByLabel("Balls per over").fill("1");
  await click("Stars"); await click("Bat first"); await click("Save match");
  await expect(page.locator("#pad")).toBeVisible(wait);
  const id = Number(new URL(page.url()).searchParams.get("id"));
  const match = (await (await page.request.get(base+"/api/score?id="+id)).json()).match;
  expect(match.teams.map(t => t.players.length)).toEqual([2,2]);
  for (const i of [0,1]) {
    const [a,b] = match.teams[i].players;
    const ball = {...blank,innings:i+1,striker:a.playerId,partner:b.playerId,
      bowler:match.teams[1-i].players[0].playerId,runs:i ? 1:4};
    expect((await post("score",{id,revision:i,command:{type:"add",ball}})).status()).toBe(200);
  }
  const edited = await get();
  const f = edited.fixtures[1];
  const play = {action:"play",...f,ballsPerOver:6,widePenalty:1,noBallPenalty:1,freeHit:true,lastMan:false,
    bowlerLimit:null,tossSide:1,decision:"BOWL",virtualToss:false,sides:[f.homeId,f.awayId].map(teamId =>
      ({teamId,name:"",ids:edited.teams.find(t => t.teamId === teamId).squad.slice(-2),names:[]}))};
  expect((await post("series",play)).status()).toBe(200);
  expect((await post("series",play)).status()).toBe(409);
  const current = (await get()).fixtures[1];
  expect((await post("series",{action:"abandon",...current})).status()).toBe(200);
  await page.goto(base+"/series#"+edited.id);
  await expect(page.getByText(/Winner · Stars/)).toBeVisible(wait);
  await expect(page.getByText(/won by 3 runs/)).toBeVisible();
  await layout("series");
  const result = await get();
  expect(result.awards).toHaveLength(1);
  expect(result.standings[0].points).toBe(4);
  await page.goto(base+"/library");
  await click("Sign out");
  await account(emails[1],true);
  expect(await get()).toBeUndefined();
  expect((await post("series",{action:"edit",...f,fixture:f})).status()).toBe(409);
  console.log("Series setup, edits, mixed formats, scoring, abandonment, awards, isolation and layouts passed.");
}
