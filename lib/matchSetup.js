import { z } from "zod";

export const formats = {T5:5, T10:10, T20:20, ODI:50, CUSTOM:null};
export const defaults = {
  format:"T20", overs:20, ballsPerOver:6, widePenalty:1, noBallPenalty:1,
  freeHit:true, lastMan:false, bowlerLimit:null,
};
export const newSide = () => ({teamId:null,name:"",ids:[],names:[]});
export const battingSide = ({tossSide,decision}) => decision === "BAT" ? tossSide : 3-tossSide;
const positive = max => z.number().int().min(1).max(max);
const id = positive(2147483647);
const name = z.string().trim().min(1).max(80);
const side = z.object({
  teamId:id.nullable(),name:z.string().trim().max(80),ids:z.array(id),names:z.array(name),
});
export const setup = z.object({
  sides:z.tuple([side,side]),format:z.enum(Object.keys(formats)),overs:positive(65535),
  ballsPerOver:positive(255),widePenalty:positive(255),noBallPenalty:positive(255),
  freeHit:z.boolean(),lastMan:z.boolean(),bowlerLimit:positive(65535).nullable(),
  tossSide:positive(2),decision:z.enum(["BAT","BOWL"]),virtualToss:z.boolean(),
});

export function issue({sides,overs,format,bowlerLimit}) {
  const [a,b] = sides;
  if (formats[format] && formats[format] !== overs) return "Overs must match the format.";
  if (a.teamId && a.teamId === b.teamId) return "Choose two different teams.";
  if (!a.teamId && !b.teamId && a.name.toLowerCase() === b.name.toLowerCase()) return "Give the teams different names.";
  const ids = sides.flatMap(s => s.ids);
  if (new Set(ids).size !== ids.length) return "A player can only appear once in this match.";
  const names = sides.flatMap(s => s.names.map(n => n.toLowerCase()));
  if (new Set(names).size !== names.length) return "Repeated name. Add namesakes separately in the player library.";
  for (const s of sides) {
    if (!s.teamId && !s.name) return "Enter both team names.";
    if (s.teamId && s.names.length) return "Add new players to existing teams in the library.";
    const count = s.ids.length + s.names.length;
    if (count < 2) return "Choose at least two players for each side.";
    if (bowlerLimit && (bowlerLimit > overs || bowlerLimit * count < overs))
      return "The bowler limit must fit the innings and allow each team to bowl all overs.";
  }
  return "";
}
