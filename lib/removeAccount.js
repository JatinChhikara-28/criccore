// Called only inside the reauthenticated owner's transaction.
export async function removeAccount(tx,ownerId) {
  const own={ownerId}, userId=ownerId;
  const select={avatarPublicId:true};
  const photos=[await tx.user.findUniqueOrThrow({where:{id:userId},select}),
    ...await tx.player.findMany({where:own,select})];
  const scored={matchId:{in:(await tx.match.findMany({where:own,select:{id:true}})).map(m=>m.id)}};
  for(const table of ["shareLink","ranking"]) await tx[table].deleteMany({where:own});
  for(const table of ["scoreChange","playerMatchStats","fieldingEvent","dismissal","delivery","innings"])
    await tx[table].deleteMany({where:scored});
  for(const table of ["matchPlayer","matchTeam","match"]) await tx[table].deleteMany({where:own});
  await tx.fixture.deleteMany({where:{competition:own}});
  await tx.competitionTeam.deleteMany({where:own});
  await tx.tournamentGroup.deleteMany({where:{competition:own}});
  for(const table of ["competition","teamPlayer","team","player"]) await tx[table].deleteMany({where:own});
  await tx.emailChallenge.deleteMany({where:{userId}});
  await tx.user.delete({where:{id:userId}});
  return photos.map(row=>row.avatarPublicId).filter(Boolean);
}
