import {it,expect} from "vitest";
import {careers, performances} from "../lib/statistics.mjs";

const base = {playerId:7,name:"Kai",teamId:1,format:"T20",day:"2026-09-01",competition:{id:11},
  batted:true,runs:56,ballsFaced:40,out:false,fours:3,sixes:1,batDots:10,
  bowled:true,wickets:5,ballsBowled:12,bpo:6,conceded:12,bowlDots:6,maidens:1,
  catches:1,drops:1,runOuts:2};
const rows=[base,{...base,teamId:2,competition:{id:14},day:"2026-08-01",format:"T10",
  runs:101,out:true,ballsBowled:4,bpo:4,conceded:8}];
it("combines team appearances and weights averages, over equivalents and efficiencies",()=>{
  expect(careers(rows,{})[0]).toMatchObject({matches:2,runs:157,average:157,strike:196.25,highest:101,
    fifties:1,hundreds:1,notOuts:1,batDotPct:25,wickets:10,bowlAverage:2,bowlStrike:1.6,
    economy:20/3,oversLabel:"3.00 eq",best:"5/8",five:2,catchPct:50,efficiency:75});
});
it("filters the team represented, competition, format and inclusive dates",()=>{
  for(const f of [{team:"1"},{series:"11"},{format:"T20"},{from:base.day,to:base.day}])
    expect(careers(rows,f)[0]).toMatchObject({runs:56,average:null,unbeaten:true});
  expect(careers(rows,{tournament:"14"})[0].runs).toBe(101);
  expect(careers(rows,{team:"1",tournament:"14"})).toEqual([]);
});
it("keeps nonparticipants in the match count and avoids invalid rates",()=>{
  expect(careers([{...base,batted:false,bowled:false,ballsFaced:0,ballsBowled:0,
    catches:0,drops:0,runOuts:0,wickets:0}],{})[0]).toMatchObject({
      matches:1,best:null,highest:null,catchPct:null,efficiency:null,strike:null,economy:null,bowlAverage:null});
});
it("counts a full maiden with byes, skips illegal balls and distinguishes boundaries",()=>{
  const dot={strikerId:1,bowlerId:2,runs:0,byes:0,legByes:0,wides:0,noBalls:0};
  const [bat,bowl]=performances({scheduledAt:new Date(),ballsPerOver:2,
    teams:[1,2].map(id=>({teamId:id,team:{name:String(id)},players:[{player:{id},stats:{}}]})),
    innings:[{deliveries:[dot,{...dot,byes:1},{...dot,wides:1},dot,dot,
      {...dot,noBalls:1,boundary:true,runs:6},{...dot,runs:4},{...dot,runs:4,boundary:true},dot]}]});
  expect(bat).toMatchObject({fours:1,sixes:1,batDots:5});
  expect(bowl).toMatchObject({maidens:1,bowlDots:4,bowled:true});
});
