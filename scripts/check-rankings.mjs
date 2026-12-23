import { expect } from "@playwright/test";
import { blank } from "../lib/scoring.mjs";

export async function checkRankings({page,base,layout,payload,match}) {
  const post=async (path,data)=>{
    const res=await page.request.post(base+"/api/"+path,{headers:{Origin:base},data});
    expect(res.ok(),await res.text()).toBe(true);
    return res.json();
  };
  const sides=match.teams.map(t=>({teamId:t.teamId,name:t.name,names:[],ids:t.players.map(p=>p.playerId)}));
  const play=async ()=>{
    const {id}=await post("matches",{...payload,sides,overs:1,ballsPerOver:1,bowlerLimit:null});
    for(const [i,t] of sides.entries()) {
      const ball={...blank,innings:i+1,striker:t.ids[0],partner:t.ids[1],bowler:sides[1-i].ids[0],runs:i?2:6};
      await post("score",{id,revision:i,command:{type:"add",ball}});
    }
    return id;
  };
  for(let i=0;i<4;i++) await play();
  await page.goto(base);
  await page.locator("header").getByText("Rankings",{exact:true}).click();
  const wait={timeout:18000};
  const badge=page.locator(".rankDetail .ratingBadge");
  await expect(badge).toContainText("4/5",wait);
  const id=await play();
  await expect(badge).toContainText("Rank #1",wait);
  const rating=page.locator(".rankList button strong").first();
  const original=await rating.textContent();
  await post("score",{id,revision:2,command:{type:"edit",at:0,ball:{...blank,runs:1}}});
  await expect(rating).not.toHaveText(original,wait);
  await post("score",{id,revision:3,command:{type:"undo"}});
  await expect(rating).toHaveText(original,wait);
  await post("score",{id,revision:4,command:{type:"undo"}});
  await expect(badge).toContainText("4/5",wait);
  await post("score",{id,revision:5,command:{type:"redo"}});
  await expect(badge).toContainText("Rank #1",wait);
  await play();
  await expect(page.locator(".rankDetail .statBars button")).toHaveCount(6,wait);
  await page.locator(".rankDetail .statBars button").last().click();
  await expect(page.locator(".ratingPart")).toHaveCount(4);
  await page.locator(".rankList button").last().click();
  await expect(badge).toContainText("Rank #2");
  await page.locator(".podium button").first().click();
  await layout("rankings");
  await page.getByRole("combobox",{name:/^team$/i}).selectOption({index:1});
  await expect(page.locator(".rankList button")).toHaveCount(1);
  await page.getByRole("button",{name:"Reset filters"}).click();
  for(const name of ["Bowler","All-rounder","Fielder"]) {
    await page.getByRole("button",{name,exact:true}).click();
    await expect(page.locator(".rankList button")).toHaveCount(name==="Fielder"?0:2);
  }
  await page.goto(base+"/stats");
  await expect(page.locator(".ratingBadge")).toContainText("#1",wait);
  await page.goto(base);
  await expect(page.locator("#rankings .person").first()).toContainText("#1",wait);
  console.log("Rankings, live qualification, corrections, undo, requalification, history, filters and profiles passed.");
}
