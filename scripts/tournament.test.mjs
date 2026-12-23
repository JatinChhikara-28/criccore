import { expect, test } from "vitest";
import { distribute, initial, rank, tournamentReport, elimination } from "../lib/tournament.mjs";
import { blank, replay } from "../lib/scoring.mjs";
import { defaultPoints } from "../lib/series.mjs";

const ids = [1,2,3,4];
const cfg = {groups:[ids],seeds:ids,qualify:4,format:"T20",overs:20,
  priority:["points","win","nrr","head"],playoff:"PAGE"};
const teams = ids.map(id => ({teamId:id,team:{name:"T"+id}}));
const side = (id,n) => ({side:n,teamId:id,name:"T"+id,players:[0,1,2].map(i => ({playerId:10*id+i,name:"P"+(10*id+i)}))});
const settings = {overs:1,ballsPerOver:1,tossSide:1,decision:"BAT",superOver:true};
const game = {...settings,teams:[side(1,1),side(2,2)]};
function ball(innings,runs,a=1,b=2) {
  const [bat,bowl] = [0,1].includes(innings%4) ? [a,b] : [b,a];
  return {...blank,innings,runs,striker:bat*10,partner:bat*10+1,bowler:bowl*10};
}

test("seeded and shuffled groups allocate every team once",() => {
  expect(distribute(ids,2,"Seeded")).toEqual([[1,4],[2,3]]);
  expect(distribute(ids,2,"Random").flat().sort()).toEqual(ids);
});
test("round robin and double round robin cover all pairings",() => {
  expect(initial("ROUND_ROBIN",cfg)).toHaveLength(6);
  const games = initial("DOUBLE_ROBIN",cfg);
  expect(new Set(games.map(g => g.homeId+"-"+g.awayId)).size).toBe(12);
  expect(initial("GROUPS",{...cfg,groups:[[1,3],[2,4]]})).toHaveLength(2);
});
test("top seeds get byes",() => {
  expect(elimination([1,2,3,4,5],1)).toMatchObject({byes:[1,2,3],pairs:[{homeId:4,awayId:5}]});
});
test("head-to-head uses the still-tied subset",() => {
  const rows = ids.slice(0,3).map(id => ({id,points:2,nrr:id}));
  const games = [[1,2],[1,3],[3,2]].map(([homeId,awayId]) => ({homeId,awayId,winnerId:homeId,status:"FINISHED"}));
  expect(rank(rows,["points","head","nrr"],games,defaultPoints,ids).map(t=>t.id)).toEqual([1,3,2]);
  expect(rank(rows,["points","nrr","head"],games,defaultPoints,ids)[0].id).toBe(3);
});
test("a second Super Over flips the batting order and keeps career totals separate",() => {
  const deliveries = [2,2,1,1,4,6].map((r,i) => ball(i+1,r));
  expect(replay({...game,superOver:false},deliveries.slice(0,2)).result).toBe("Match tied");
  const state = replay(game,deliveries);
  expect(state.cards.map(c => c.batting.teamId)).toEqual([1,2,2,1,1,2]);
  expect(state.result).toBe("T2 won Super Over 2");
  expect(state.stats[20].runs).toBe(2);
  expect(state.active.figures[20].runs).toBe(6);
});
test("Super Over ends after two wickets",() => {
  const out = {...ball(3,0),dismissal:"BOWLED"};
  const s = replay({...game,ballsPerOver:6},[
    ...Array.from({length:6},()=>ball(1,0)),...Array.from({length:6},()=>ball(2,0)),out,{...out,striker:22}]);
  expect(s.active.number).toBe(4);
});
test("qualifier loser meets eliminator winner before the final",() => {
  const data = {format:"ROUND_ROBIN",teams,points:{...defaultPoints,rules:cfg},
    fixtures:initial("ROUND_ROBIN",cfg).map((f,i) => ({...f,number:i+1,abandoned:true})),matches:[]};
  function playRound() {
    const {next} = tournamentReport(data);
    for (const f of next) {
      const {homeId:a,awayId:b} = f;
      const number = data.fixtures.length+1;
      data.fixtures.push({...f,number});
      data.matches.push({...settings,number,status:"FINISHED",teams:[side(a,1),side(b,2)],
        changes:[ball(1,2,a,b),ball(2,1,a,b)].map(ball => ({command:{type:"add",ball}}))});
    }
    return next.map(f => [f.homeId,f.awayId]);
  }
  expect(playRound()).toEqual([[1,2],[3,4]]);
  expect(playRound()).toEqual([[2,3]]);
  expect(playRound()).toEqual([[1,2]]);
  expect(tournamentReport(data)).toMatchObject({winner:"T1",finished:true,next:[]});
});
test("a league Super Over affects points but does not change NRR",() => {
  const data = {format:"ROUND_ROBIN",teams,points:{...defaultPoints,rules:cfg},
    fixtures:[{homeId:1,awayId:2,number:1,stage:0}],
    matches:[{...game,number:1,status:"FINISHED",changes:[3,3,1,2].map((runs,i) =>
      ({command:{type:"add",ball:ball(i+1,runs)}}))}]};
  expect(tournamentReport(data).tables[0].rows[0]).toMatchObject({id:1,nrr:0,points:2});
});
