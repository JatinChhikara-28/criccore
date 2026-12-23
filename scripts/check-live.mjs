import { expect } from "@playwright/test";
import { blank } from "../lib/scoring.mjs";

export async function checkLive({page,base,browser,match,layout,fixture}) {
  const viewer = await browser.newPage();
  const dashboard = await page.context().newPage();
  const wait = {timeout:20000};
  const origin = {Origin:base};
  const errors = [];
  for (const tab of [viewer,dashboard]) tab.on("pageerror",e => errors.push(e.message));
  const add = async (m,runs,revision=0) => {
    const [a,b] = m.teams;
    const ball = {...blank,innings:1,striker:a.players[0].playerId,partner:a.players[1].playerId,bowler:b.players[0].playerId,runs};
    const response = await page.request.post(base+"/api/score",{headers:origin,data:{id:m.id,revision,command:{type:"add",ball}}});
    expect(response.status()).toBe(200);
  };
  try {
    await dashboard.goto(base);
    await expect(dashboard.locator(".home-hero")).toContainText("Stars",wait);
    await page.goto(base+"/score?id="+match.id);
    const button = name => page.getByRole("button",{name,exact:true});
    await button("Create spectator link").click();
    const link = page.getByLabel("Spectator link",{exact:true});
    await expect(link).toBeVisible(wait);
    const address = await link.inputValue();
    expect(address.startsWith(base+"/watch#")).toBe(true);
    await expect(page.locator("svg").filter({hasText:"Spectator QR code"})).toHaveCount(1);
    await page.reload();
    await expect(link).toHaveValue(address,wait);
    // Simulate a Vercel renewal, then let the real endpoint authorize the next request.
    await viewer.route("**/api/live",route=>route.fulfill({
      contentType:"text/event-stream",body:": renew\n\n",headers:{"x-test-renew":"1"},
    }),{times:1});
    const stream = viewer.waitForResponse(r => r.url().endsWith("/api/live") && !r.headers()["x-test-renew"]);
    await viewer.goto(address);
    expect((await stream).headers()["content-type"]).toContain("text/event-stream");
    await expect(viewer.locator(".score")).toContainText("0/0",wait);
    await expect(viewer.locator("#pad")).toHaveCount(0);
    await expect(viewer.getByText("Waiting for the first delivery.")).toBeVisible(wait);
    console.log("Spectator link and QR active");
    await add(match,4);
    await expect(viewer.locator(".score")).toContainText("4/0",wait);
    await expect(viewer.getByText(/Four!/)).toBeVisible(wait);
    await expect(viewer.getByRole("button",{name:/Edit delivery/})).toHaveCount(0);
    await expect(dashboard.locator(".score")).toContainText("4/0",wait);
    await expect(dashboard.locator(".overview article").last()).toContainText("4",wait);
    const other = await page.request.post(base+"/api/matches",{headers:origin,data:{...fixture,
      sides:match.teams.map(t => ({teamId:t.teamId,name:t.name,names:[],ids:t.players.map(p => p.playerId)}))}});
    expect(other.status()).toBe(201);
    const next = await other.json();
    await add(next,6);
    await dashboard.getByLabel("Choose match").selectOption(String(next.id));
    await expect(dashboard.locator(".score")).toContainText("6/0",wait);
    await dashboard.getByLabel("Choose match").selectOption(String(match.id));
    await expect(dashboard.locator(".score")).toContainText("4/0",wait);
    await expect(dashboard.locator(".overview article").last()).toContainText("10",wait);
    console.log("Dashboard switching and live totals passed");
    await add(match,2,1);
    await expect(viewer.locator(".score")).toContainText("6/0",wait);
    const undo = await page.request.post(base+"/api/score",{headers:origin,data:{id:match.id,revision:2,command:{type:"undo"}}});
    expect(undo.status()).toBe(200);
    await expect(viewer.locator(".score")).toContainText("4/0",wait);
    await expect(viewer.getByText(/2 runs/)).toHaveCount(0);
    expect((await viewer.request.post(base+"/api/score",{headers:origin,data:{id:match.id,revision:3,command:{type:"undo"}}})).status()).toBe(401);
    expect((await viewer.request.post(base+"/api/share",{headers:origin,data:{matchId:match.id,action:"revoke"}})).status()).toBe(401);
    for (const [tab,name] of [[viewer,"watch"],[dashboard,"live"]]) {
      for (const width of [1280,1024,768,390,320]) {
        await tab.setViewportSize({width,height:850});
        await tab.evaluate(() => document.fonts.ready);
        expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        if (width !== 320) await tab.screenshot({path:".next-postgres/"+name+width+".png",fullPage:true});
        if(width===1280 || width===390) {
          await tab.getByRole("button",{name:"Glass Cobalt"}).click();
          await expect(tab.locator("html")).toHaveClass(/dark/);
          await tab.screenshot({path:".next-postgres/"+name+"Dark"+width+".png",fullPage:true});
          await tab.getByRole("button",{name:"Light",exact:true}).click();
        }
      }
    }
    await page.reload();
    await expect(link).toBeVisible(wait);
    await layout("share");
    await button("Revoke link").click();
    await expect(viewer.getByText(/has been revoked/)).toBeVisible(wait);
    await expect(viewer.locator(".scorecard")).toHaveCount(0);
    await viewer.reload();
    await expect(viewer.getByText(/has been revoked/)).toBeVisible(wait);
    await button("Create spectator link").click();
    await expect(link).toBeVisible(wait);
    expect(await link.inputValue()).not.toBe(address);
    await button("Revoke link").click();
    await expect(link).toHaveCount(0);
    expect(errors).toEqual([]);
    console.log("Read-only access, live commentary, undo, QR, revocation, rotation and layouts passed.");
  } finally {
    await viewer.close();
    await dashboard.close();
  }
}

