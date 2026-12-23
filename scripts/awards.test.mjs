import { expect, it } from "vitest";
import { contenders, duck, winners, awardPlayers } from "../lib/awards.mjs";
import { history } from "../lib/scoring.mjs";
import { summarize } from "../lib/statistics.mjs";

const base = {playerId:1,runs:0,ballsFaced:0,batted:true,out:false,fours:0,sixes:0,
  wickets:0,catches:0,runOuts:0,drops:0,maidens:0,ballsBowled:0,conceded:0,bpo:6};
it("counts dismissed zeros, including zero balls, and tracks golden ducks separately",()=>{
  const rows = [base,{...base,hurt:true},{...base,out:true},{...base,out:true,ballsFaced:1},
    {...base,runs:4,out:true,playerOfMatch:true}];
  expect(rows.filter(duck)).toHaveLength(2);
  expect(summarize(rows)).toMatchObject({awards:1,ducks:2,goldenDucks:1});
});
it("excludes idle players and uses opportunity-adjusted impact with distinct overrides",()=>{
  const players = contenders([base,{...base,playerId:2,drops:1},{...base,playerId:3,out:true,ballsFaced:12},
    {...base,playerId:4,runs:6,sixes:1,ballsFaced:1}]);
  expect(players).toHaveLength(3);
  expect(winners(players)).toMatchObject({best:{playerId:4,points:10.5}});
  expect(winners(players).suar).toBeFalsy();
  expect(winners(players,{fun:true}).suar.playerId).toBe(2);
  expect(winners(players,{best:2,fun:true,suar:2}).suar.playerId).toBe(3);
});
it("counts only completed regulation maidens",()=>{
  const dot = {bowler:1,batRuns:0,wides:0,noBalls:0,legal:true};
  const cards = [[dot,dot],[dot],[dot,dot]].map(events=>({events}));
  expect(awardPlayers({cards,stats:{1:{...base,bowled:true,ballsBowled:3}}},2)[0].maidens).toBe(1);
});
it("keeps awards outside delivery undo and invalidates choices on a correction",()=>{
  const choice = {type:"awards",best:1,fun:true,suar:2};
  const log = [{type:"add",ball:{}},choice];
  expect(history(log)).toMatchObject({undo:1,awards:choice});
  expect(history([...log,{type:"undo"}])).toMatchObject({balls:[],redo:1,awards:null});
});
