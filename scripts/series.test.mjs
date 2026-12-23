import { test,expect } from "vitest";
import { defaultPoints, generate, report } from "../lib/series.mjs";
import { blank } from "../lib/scoring.mjs";

test.each([2,3,4,5,6])("fair schedule for %i teams",count => {
  const teams = Array.from({length:count},(_,i) => i+1);
  const size = count*(count-1)/2;
  const fixtures = generate(teams,size*2,"2026-12-01T10:00",2,"T20",20,"Oval");
  expect(new Set(fixtures.slice(0,size).map(f => [f.homeId,f.awayId].sort().join("-"))).size).toBe(size);
  expect(fixtures.every((f,i) => f.homeId !== f.awayId && (i<size || f.homeId === fixtures[i-size].awayId))).toBe(true);
  expect(new Date(fixtures[1].scheduledAt).getDate()).toBe(3);
});

function summary(runs,abandoned=false) {
  const teams = [1,2].map(i => ({teamId:i,side:i,name:"Team "+i,players:[i*10,i*10+1].map(id => ({playerId:id,name:"P"+id}))}));
  const changes = [1,2].map(i => ({command:{type:"add",ball:{...blank,
    innings:i,striker:i*10,partner:i*10+1,bowler:(3-i)*10,runs:i===1?0:runs,
    dismissal:i===1 || runs===0 ? "BOWLED":"",
  }}}));
  const match = {number:1,teams,changes,overs:5,ballsPerOver:6,tossSide:1,decision:"BAT",status:"FINISHED"};
  return report({teams:teams.map(team => ({team,teamId:team.teamId})),matches:[match],
    fixtures:[{number:1,homeId:1,awayId:2,abandoned}],points:{...defaultPoints,win:5}});
}

test("winning chase, points, records and awards",() => {
  const s = summary(4);
  expect(s.winner).toBe("Team 2");
  expect(s.standings[0]).toMatchObject({points:5,nrr:24,againstOvers:5});
  expect(s.records.bat.runs).toBe(4);
  expect(s.individuals[0].score).toBe(29);
  expect(s.awards).toEqual(["P20"]);
});
test("tied series shares championship and awards",() => {
  const s = summary(0);
  expect(s.winner).toBe("Team 1 & Team 2");
  expect(s.standings[0].tie).toBe(1);
  expect(s.awards).toHaveLength(2);
});
test("abandoned games do not count for NRR or awards",() => {
  const s = summary(4,true);
  expect(s.standings[0]).toMatchObject({points:1,nrr:0,abandoned:1});
  expect(s.individuals).toHaveLength(0);
  expect(s.winner).toBeNull();
});
