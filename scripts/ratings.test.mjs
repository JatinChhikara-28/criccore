import {it,expect} from "vitest";
import {rate,standings,performance} from "../lib/ratings.mjs";
const perfect={runs:60,ballsFaced:30,batted:true,bowled:true,ballsBowled:18,conceded:10,wickets:4,catches:2,drops:0,runOuts:1};
const zero={...perfect,runs:0};
function player(n,count=5) {
  return {name:"Player "+n,playerId:n,history:Array.from({length:count},(_,i)=>({...perfect,matchId:count-i,date:"2026-12-21"}))};
}
it("bounds each discipline at 1,000 and counts all four weighted components",()=>{
  for(const role of ["Batter","Bowler","Fielder","All-rounder"]) {
    const points=rate(player(1,21).history,role);
    expect(points.at(-1).score).toBe(1000);
    expect(points[4].parts).toEqual({Career:400,"Recent form":400,Consistency:100,Experience:25});
    expect(points[0].score).toBe(805);
  }
});
it("uses the last five opportunities and ignores a did-not-bat",()=>{
  const row=rate([{...zero,batted:false},zero,zero,zero,zero,zero,perfect],"Batter").at(-1);
  expect(row.parts["Recent form"]).toBe(0);
  expect(row.parts.Career).toBeCloseTo(400/6);
  expect(row.parts.Consistency).toBe(0);
  expect(row.score).toBe(102);
});
it("does not invent a fielding opportunity or a second discipline",()=>{
  expect(performance({catches:0,drops:0,runOuts:0},"Fielder")).toBeNull();
  expect(performance({catches:0,drops:1,runOuts:0},"Fielder")).toBe(0);
  expect(rate([{...perfect,bowled:false}],"All-rounder")).toEqual([]);
  expect(rate([{...perfect,bowled:false},{...perfect,batted:false}],"All-rounder")).toHaveLength(1);
});
it("separates provisional players, shares tied ranks and recalculates movement",()=>{
  const a=player(1,6),b=player(2,6),c=player(3,6),d=player(4,4);
  a.history[0].runs=0;
  const table=standings([a,b,c,d],"Batter");
  expect(table.map(r=>r.rank)).toEqual([1,1,3,undefined]);
  expect(table[2].change).toBe(-2);
  expect(table[3].provisional).toBe(true);
  a.history[0].runs=60;
  expect(standings([a,b,c,d],"Batter")[2].rank).toBe(1);
});
