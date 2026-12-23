import { AccountError, digest } from "./session";

const children = ["shareLink","scoreChange","playerMatchStats","fieldingEvent","dismissal",
  "delivery","innings","matchPlayer","matchTeam"];
const competitionChildren = ["fixture","competitionTeam","tournamentGroup"];
const matchSelect = {id:true,ownerId:true,competitionId:true,number:true,revision:true,
  locked:true,status:true,result:true,scheduledAt:true,teams:{orderBy:{side:"asc"},select:{name:true}}};
const competitionSelect = {id:true,ownerId:true,name:true,format:true,createdAt:true};

function describe(row) {
  if (row.teams) return {id:row.id,ownerId:row.ownerId,kind:"match",locked:row.locked,
    title:row.teams.map(t=>t.name).join(" vs "),date:row.scheduledAt,status:row.status,
    competitionId:row.competitionId,number:row.number,result:row.result};
  return {id:row.id,ownerId:row.ownerId,kind:row.format==="SERIES"?"series":"tournament",
    title:row.name,date:row.createdAt,status:row.format};
}

export async function catalog(db,kind,{skip,limit,search}) {
  const filter = search;
  const paging = {skip,take:limit+1,orderBy:{id:"desc"}};
  const rows = kind==="match"
    ? await db.match.findMany({...paging,where:filter,select:matchSelect})
    : await db.competition.findMany({...paging,where:{...filter,format:kind==="series"?"SERIES":{not:"SERIES"}},select:competitionSelect});
  return {rows:rows.slice(0,limit).map(describe),more:rows.length>limit};
}

// Build the warning and the deletion from the same snapshot and predicates.
export async function plan(tx,{kind,id}) {
  const single = kind==="match";
  const row = single ? await tx.match.findUnique({where:{id},select:matchSelect})
    : await tx.competition.findUnique({where:{id},select:competitionSelect});
  if (!row || describe(row).kind!==kind) throw new AccountError("Record unavailable. Refresh the list.",404);
  if (row.locked) throw new AccountError("A later round depends on this result. This match is locked.",409);
  const ownerId = row.ownerId;
  const games = single ? [row] : await tx.match.findMany({where:{competitionId:id,ownerId},
    select:{id:true,revision:true,locked:true},orderBy:{id:"asc"}});
  const fixtures = single && !row.competitionId ? [] : await tx.fixture.findMany({
    where:single ? {competitionId:row.competitionId,number:row.number} : {competitionId:id},
    orderBy:{number:"asc"},select:{number:true,revision:true,abandoned:true}});
  const reopen = single && !!row.competitionId;
  if (reopen && !fixtures.length) throw new AccountError("The fixture could not be verified.",409);
  const counts = {};
  const steps = [];
  async function include(table,where) {
    const count = await tx[table].count({where});
    counts[table]=(counts[table]??0)+count;
    if (count) steps.push({table,where,count});
  }
  for (let i=0;i<games.length;i+=5000) {
    const ids = games.slice(i,i+5000).map(m=>m.id);
    for (const table of children) await include(table,{matchId:{in:ids}});
    steps.push({table:"match",where:{ownerId,id:{in:ids}},count:ids.length});
  }
  counts.match=games.length;
  if (!single) {
    for (const table of competitionChildren) await include(table,{competitionId:id});
    steps.push({table:"competition",where:{ownerId,id},count:1});
    counts.competition=1;
  }
  const total=Object.values(counts).reduce((n,c)=>n+c,0);
  const version=digest(JSON.stringify([kind,row,games,fixtures,counts]));
  const preview={...describe(row),counts,total,version,reopen};
  async function remove() {
    if (reopen) await tx.fixture.update({
      where:{competitionId_number:{competitionId:row.competitionId,number:row.number}},
      data:{revision:{increment:1},abandoned:false}});
    for (const {table,where,count} of steps) {
      const deleted=await tx[table].deleteMany({where});
      if (deleted.count!==count) throw new AccountError("Records changed. Review again.",409);
    }
  }
  return {preview,remove};
}
