// Opening summons are derived from their sources. Only their starting cells
// belong to an editable lineup. Never put a simulated actor in the roster.
(function(root){
'use strict';
const fields=['idol','cloneCells','voidCells'];
const same=(a,b)=>!!a&&!!b&&a.c===b.c&&a.r===b.r;
const friendly=(p,k)=>p&&Number.isInteger(p.c)&&p.c>=0&&p.c<7&&
  Number.isInteger(p.r)&&Math.floor(p.r/4)===k;
const point=p=>({c:p.c,r:p.r});
function cells(s={}){
  return [s.idol,...(s.cloneCells||[]),...(s.voidCells||[])].filter(Boolean);
}
// Reserve later summons' explicit destinations before filling unpinned slots.
// A full half cannot spill an opening summon into the other team.
function choose(available,team,s,key,index){
  const target=key==='idol'?s.idol:s[key]?.[index];
  const exact=available.find(p=>same(p,target));
  if(exact)return exact;
  const reserved=cells(s).filter(p=>friendly(p,team));
  return available.find(p=>!reserved.some(other=>same(p,other)))||available[0];
}
function list(battle){
  const frame=battle?.frames?.[0]??battle?.opening??[],out=[];
  for(let i=0;i<frame.length;i++){
    const u=battle.units[i];
    if(!u.summoned||!fields.includes(u.openingKey))continue;
    out.push({i,team:u.team,name:u.name,key:u.openingKey,index:u.openingIndex??0,...point(frame[i])});
  }
  return out;
}
function remember(settings,summons){
  const next=[0,1].map(k=>{
    const s={...settings[k]};
    for(const key of fields)delete s[key];
    return s;
  });
  for(const u of summons){
    const s=next[u.team];
    if(u.key==='idol')s.idol=point(u);
    else (s[u.key]??=[])[u.index]=point(u);
  }
  return next;
}
function relocate(rows,settings,summons,i,to){
  const from=summons.find(u=>u.i===i);
  if(!from||!friendly(to,from.team))return {error:'請選擇己方半場的格子'};
  if(same(from,to))return {cancel:true};
  const changed=summons.map(u=>u===from?{...u,...point(to)}:same(u,to)?{...u,...point(from)}:u);
  return {rows:rows.map(u=>same(u,to)?{...u,...point(from)}:u),teams:remember(settings,changed)};
}
const api=Object.freeze({cells,choose,list,remember,relocate});
if(typeof module==='object')module.exports=api;else root.Opening=api;
})(globalThis);
