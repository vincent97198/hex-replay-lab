// Keep previews independent from editable, seeded combat rows. Never trust
// recognition metadata as stats or feed the post-combat state back into play.
(function(root){
'use strict';
const L=typeof module==='object'?require('./loadout'):root.Loadout;
function draft(rows){
 if(!Array.isArray(rows))throw Error('站位格式錯誤');
 return rows.map(raw=>{
   if(!raw||typeof raw!=='object'||Array.isArray(raw)||
      (raw.issues!=null&&(!Array.isArray(raw.issues)||raw.issues.some(v=>typeof v!=='string')))||
      (raw.items!=null&&(!Array.isArray(raw.items)||raw.items.some(v=>typeof v!=='string')))||
      (raw.bias!==undefined&&typeof raw.bias!=='boolean'))
      throw Error('請確認站位資料格式');
   const {c,r}=raw,team=+(r>=4),en=typeof raw.en==='string'&&Object.hasOwn(L.placeable,raw.en)?raw.en:null;
   const issues=[...new Set((raw.issues||[]).map(String))],items=[];
   if(!en&&!issues.length)issues.push('請指定角色');
   const max=en?L.cap(en):3;
   const star=Math.max(1,Math.min(max,Math.round(+raw.star||1)));
   if(star!==raw.star)issues.push('星級已調整為 '+star+' 星，請核對');
   for(const name of raw.items||[]){
     const bad=en?L.reason(en,[...items,name]):(!Object.hasOwn(gear(),name)||items.length>=3?'未知裝備':'');
     if(bad)issues.push('請核對裝備 '+name+'（'+bad+'）');else items.push(name);
   }
   return {team,c,r,en,items,star,bias:!!raw.bias,issues};
 });
}
function gear(){return (typeof module==='object'?require('./equipment'):root.Equipment).catalog}
const covers=(scope,u)=>scope==='both'||String(u.team)===scope;
function merge(before,rows,scope){
 if(!['both','0','1'].includes(scope))throw Error('請選擇要更新的隊伍');
 const incoming=rows.filter(p=>covers(scope,p));
 if(!incoming.length)throw Error('選定的隊伍沒有可匯入的棋子');
 const set=new Set();
 const clean=incoming.map(p=>{
   const {c,r,team}=p;
   if(!Number.isInteger(c)||!Number.isInteger(r)||c<0||c>=7||r<0||r>=8||team!==+(r>=4))throw Error('請確認棋子座標');
   if(set.has(r*7+c))throw Error('同一格有多枚棋子');
   set.add(r*7+c);
   if(p.bias!==undefined&&typeof p.bias!=='boolean')throw Error('請確認主推設定');
   if(typeof p.en!=='string'||!Object.hasOwn(L.placeable,p.en))throw Error('仍有未辨識角色，請點選修正或移除此格');
   if(!Number.isInteger(p.star)||p.star<1||p.star>L.cap(p.en))throw Error('請確認星級');
   if(!Array.isArray(p.items)||p.items.some(name=>typeof name!=='string'||!Object.hasOwn(gear(),name)))throw Error('請確認裝備');
   return L.row(p);
 });
 if(scope==='both'||!before.length)return clean;
 const out=[];let at=0;
 for(const p of before){
   if(!covers(scope,p))out.push(p);
   else if(at<clean.length)out.push(clean[at++]);
 }
 return out.concat(clean.slice(at));
}
const api={draft,covers,merge};
if(typeof module==='object')module.exports=api;else root.PositionDraft=api;
})(globalThis);
