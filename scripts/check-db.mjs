import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "./test-db.mjs";
const rollback = new Error("Rollback test fixtures");
const email = randomUUID() + "@example.invalid";
try {
  await db.$transaction(async tx => {
    // PostgreSQL aborts the transaction on a constraint violation until rollback.
    async function reject(query,expected) {
      await tx.$executeRaw`SAVEPOINT invalid_row`;
      await assert.rejects(query,expected);
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT invalid_row`;
      await tx.$executeRaw`RELEASE SAVEPOINT invalid_row`;
    }
    const account = email => tx.user.create({data:{email,passwordHash:"disabled"}});
    const {id:ownerId} = await account(email);
    const other = await account("other-" + email);
    const refs={avatarPublicId:"fixtures/example",avatarUrl:"https://res.cloudinary.com/example/image/upload/fixtures/example.webp"};
    const profile=await tx.user.update({where:{id:other.id},data:refs});
    assert.equal(profile.avatarUrl,refs.avatarUrl);
    const cup=await tx.competition.create({data:{ownerId,name:"Sample",format:"SERIES",overs:1,playersPerSide:2,matchCount:1}});
    const related=await tx.competition.findUnique({where:{id:cup.id},include:{teams:true,fixtures:true,matches:true}});
    assert.deepEqual([related.teams,related.fixtures,related.matches],[[],[],[]]);
    const {id:matchId} = await tx.match.create({data:{ownerId,overs:10}});
    const ids = [];
    for (const side of [1,2]) {
      const name = "Team " + side;
      const {id:teamId} = await tx.team.create({data:{ownerId,name}});
      await tx.matchTeam.create({data:{ownerId,matchId,teamId,name,side}});
      if (side === 1) await tx.innings.create({data:{matchId,number:1,battingTeamId:teamId}});
      for (const n of [1,2]) {
        const name = "Player " + n;
        const {id:playerId} = await tx.player.create({data:{ownerId,name}});
        await tx.matchPlayer.create({data:{ownerId,matchId,teamId,playerId,name}});
        ids.push(playerId);
      }
    }
    const [strikerId,partnerId,bowlerId] = ids;
    const ball = {matchId,inningsNo:1,strikerId,partnerId,bowlerId,sequence:1};
    await tx.delivery.create({data:{...ball,noBalls:1,legByes:2}});
    await reject(tx.delivery.create({data:ball}), {code:"P2002"});
    await reject(tx.delivery.create({data:{...ball,sequence:2,wides:1,noBalls:1}}), /valid_extras/);
    await reject(tx.delivery.create({data:{...ball,sequence:2,runs:-1}}), /delivery_range/);
    await reject(tx.team.create({data:{ownerId,name:"TEAM 1"}}),{code:"P2002"});
    await reject(tx.user.update({where:{id:ownerId},data:{avatarPublicId:"partial"}}), /user_avatar/);
    const rank = {ownerId,playerId:strikerId,discipline:"BATTING",score:1000};
    await reject(tx.ranking.create({data:{...rank,ownerId:other.id}}), /foreign key constraint/i);
    await reject(tx.ranking.create({data:{...rank,score:1001}}), /score_range/);
    await reject(tx.ranking.create({data:{...rank,score:-1}}), /score_range/);
    await tx.ranking.create({data:rank});
    throw rollback;
  }, {maxWait:15000, timeout:15000}).catch(error => { if (error !== rollback) throw error; });
  assert.equal(await db.user.count({where:{email}}),0);
  console.log("Delivery, ownership, ranking and rollback checks passed.");
} finally {
  await db.$disconnect();
}
