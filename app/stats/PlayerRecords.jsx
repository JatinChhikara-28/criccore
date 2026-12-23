import { io } from "next/cache";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { performances } from "../../lib/statistics.mjs";
import Statistics from "./Statistics";

export async function PlayerRecords({rankings=false}) {
  await io();
  const user = await currentUser();
  if (!user) return <Statistics signedIn={false} rows={[]} rankings={rankings}/>;
  const matches = await database().match.findMany({
    where:{ownerId:user.id,status:"FINISHED"},
    orderBy:[{scheduledAt:"desc"},{id:"desc"}],
    select:{
      id:true,revision:true,scheduledAt:true,format:true,ballsPerOver:true,
      changes:{orderBy:{revision:"desc"},take:1,select:{command:true}},
      competition:{select:{name:true,id:true,format:true}},
      teams:{select:{teamId:true,name:true,team:{select:{name:true}},
        players:{select:{player:{select:{id:true,name:true,role:true}},stats:true}}}},
      innings:{where:{number:{lte:2}},select:{deliveries:{
        where:{voidedAt:null,isBall:true},orderBy:{sequence:"asc"},
        select:{strikerId:true,bowlerId:true,runs:true,wides:true,noBalls:true,
          byes:true,legByes:true,boundary:true}
      }}}
    }
  });
  const version=[user.id,matches.length,matches.reduce((s,m)=>s+m.revision,0)].join("-");
  return <Statistics signedIn rows={matches.flatMap(performances)} rankings={rankings} version={version}/>;
}
