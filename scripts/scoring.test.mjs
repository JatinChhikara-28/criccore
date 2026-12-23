import { test, expect } from "vitest";
import { blank, replay, history, options } from "../lib/scoring.mjs";

const teams = [[1,2,3,4],[5,6,7]].map((ids,i) => ({
  name:["Stars","Royals"][i],side:i+1,players:ids.map(playerId => ({playerId,name:"P"+playerId})),
}));
const game = {teams,tossSide:1,decision:"BAT",overs:5,ballsPerOver:6,freeHit:true,widePenalty:1,noBallPenalty:1};
const ball = (runs=0,patch={}) => ({...blank,runs,innings:1,striker:1,partner:2,bowler:5,...patch});
const play = (...balls) => replay(game,balls);

test("extra runs rotate strike without charging byes or counting illegal balls",() => {
  const {active:s,stats} = play(ball(1,{extra:"wide"}),ball(2,{extra:"noBall",bye:"legBye"}),ball(1,{bye:"bye"}),ball(6,{drop:7}));
  expect(s).toMatchObject({legal:2,total:12,striker:1,free:false,extras:{wides:2,noBalls:1,byes:1,legByes:2}});
  expect(stats[1]).toMatchObject({runs:6,ballsFaced:1,sixes:1});
  expect(stats[2].ballsFaced).toBe(2);
  expect(stats[5].conceded).toBe(9);
  expect(stats[7].drops).toBe(1);
  expect(s.stands[0]).toMatchObject({runs:12,balls:2});
});
test("custom penalties, free hit retained on a wide and consumed by a legal ball",() => {
  const events = [ball(4,{extra:"noBall"}),ball(0,{extra:"wide"})];
  expect(replay({...game,widePenalty:2,noBallPenalty:3},events).active.total).toBe(9);
  expect(() => play(...events,ball(0,{dismissal:"BOWLED"}))).toThrow();
  expect(play(...events,ball()).active.free).toBe(false);
  expect(replay({...game,freeHit:false},[events[0],ball(0,{dismissal:"LBW"})]).active.wickets).toBe(1);
});
test.each(["BOWLED","CAUGHT","HIT_WICKET","LBW"])("credits %s",dismissal => {
  const {stats,active} = play(ball(0,{dismissal,fielder:dismissal === "CAUGHT" ? 6:null}));
  expect(stats[5].wickets).toBe(1);
  expect(stats[6].catches).toBe(Number(dismissal === "CAUGHT"));
  expect(active.falls[0].player).toBe(1);
  expect(active.striker).toBeNull();
});
test("non-striker run out on a no-ball after a completed run",() => {
  const {stats,active} = play(ball(1,{extra:"noBall",dismissal:"RUN_OUT",end:"partner",fielder:6}));
  expect(active).toMatchObject({striker:null,partner:1,wickets:1,legal:0,total:2});
  expect(stats[5].wickets).toBe(0);
  expect(stats[6].runOuts).toBe(1);
});
test("retirement and return between balls",() => {
  const event = ball(0,{dismissal:"RETIRED_HURT"});
  expect(play(event).stats[1].hurt).toBe(true);
  const {stats,active} = play(event,ball(0,{striker:3,dismissal:"RETIRED_OUT"}),ball(2));
  expect(active).toMatchObject({legal:1,wickets:1});
  expect(stats[1]).toMatchObject({runs:2,hurt:false,ballsFaced:1});
  expect(stats[5].wickets).toBe(0);
});
test("custom over length, bowler limit and automatic strike",() => {
  const m = {...game,ballsPerOver:2,bowlerLimit:1};
  const {active,stats} = replay(m,[ball(4),ball(1)]);
  expect(active).toMatchObject({striker:1,bowler:null});
  expect(options(m,active,stats).bowlers.map(p => p.playerId)).toEqual([6,7]);
  expect(() => replay(m,[ball(),ball(),ball()])).toThrow();
});
test("last batter retains strike after odd runs and overs",() => {
  const events = [1,3,4].map(striker => ball(0,{striker,dismissal:"BOWLED"}));
  expect(play(...events).active.number).toBe(2);
  const solo = replay({...game,lastMan:true,ballsPerOver:4},[...events,ball(1,{striker:2,partner:null})]);
  expect(solo.active).toMatchObject({striker:2,partner:null,total:1,wickets:3});
});
test.each([[4,"Match tied"],[3,"Stars won by 1 run"],[6,"Royals won by 2 wickets"]])("chase %i", (runs,result) => {
  const {result:actual} = replay({...game,overs:1,ballsPerOver:1},[ball(4),ball(runs,{innings:2,striker:5,partner:6,bowler:1})]);
  expect(actual).toBe(result);
});
test("edits recalculate following strike, undo, redo, and branch",() => {
  const log = [ball(1),ball(4)].map(ball => ({type:"add",ball}));
  const edit = {type:"edit",at:0,ball:{...blank,runs:2}};
  const undo = {type:"undo"}, redo = {type:"redo"};
  expect(play(...history(log).balls).stats[2].runs).toBe(4);
  expect(play(...history([...log,edit]).balls).stats[1].runs).toBe(6);
  expect(history([...log,edit,undo]).balls).toEqual(history(log).balls);
  expect(history([...log,edit,undo,undo,redo,redo]).balls[0].runs).toBe(2);
  expect(history([...log,undo,log[0]]).redo).toBe(0);
});
test("reject impossible combinations and invalid fielders",() => {
  for (const data of [{extra:"wide",bye:"bye"},{dismissal:"CAUGHT"},{drop:2},{dismissal:"RUN_OUT",fielder:1}])
    expect(() => play(ball(0,data))).toThrow();
});
