const common={id:"Record ID",ownerId:"Scorer ID",title:"Name",status:"Status",date:"Date (UTC)"};
const columns={
  user:{id:"Scorer ID",title:"Name",email:"Email",status:"Status",date:"Registered (UTC)",matches:"Matches",players:"Players",teams:"Teams",sessions:"Sessions"},
  session:{ownerId:"Scorer ID",title:"Device",status:"Status",date:"Signed in (UTC)",expires:"Expires (UTC)"},
  player:{id:"Player ID",ownerId:"Scorer ID",title:"Player",status:"Role",teams:"Teams"},
  team:{id:"Team ID",ownerId:"Scorer ID",title:"Team",status:"Size",names:"Roster"},
  match:{...common,competitionId:"Competition",number:"Match number",result:"Result"},
};
export function reportRows(kind,rows) {
  const fields=columns[kind]??common;
  return [Object.values(fields),...rows.map(r=>Object.keys(fields).map(k=>
    r[k] instanceof Date?r[k].toISOString():r[k]??""))];
}
export function csv(rows) {
  return "\uFEFF"+rows.map(row=>row.map(value=>{
    const text=String(value);
    const prefix=/^[\s\p{Cc}]*[=+@\-＝＋－＠]/u.test(text)?"'":"";
    return '"'+prefix+text.replaceAll('"','""')+'"';
  }).join(",")).join("\r\n");
}
export async function workbook(rows) {
  const {default:write}=await import("write-excel-file/node");
  return write(rows.map((row,i)=>row.map(value=>({
    type:typeof value==="number"?Number:String,value,
    ...(i?{}:{fontWeight:"bold",backgroundColor:"#1F4FFF",color:"#FFFFFF"}),
  }))),{columns:rows[0].map(()=>({width:26})),stickyRows:1}).toBuffer();
}
