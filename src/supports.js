// Local S19 descriptions: AlphaJCC/data/tft_official/equip.json.
// Static HP: metatft-19-2026-12-10.json. The live Randuin's description
// grants 40 resists; the December PBE table still says 33.
(function(root){
'use strict';
const H=typeof module==='object'?require('./hex'):root.Hex;
const entries=[
  ['力量聖杯','chalice','DA_ChaliceOfPower','持有者及同排兩格內的友軍增加 25% 魔攻，每秒回復 1 魔力。'],
  ['蘭頓之兆','randuin','DA_RanduinsOmen','持有者及一格內的友軍增加 40 物防與魔防。'],
  ['錫柯的號角','zeke','DA_ZekesHerald','持有者及同排兩格內的友軍增加 33% 攻速。'],
  ['虛空之門','zzrot','DA_ZZRotPortal','開場在己方空格召喚虛空蟲。各階段數值採舊版資料估算。']
];
function register(add){
  for(const [name,key,icon,desc] of entries)add(name,key,'輔助',icon,{hp:150},desc,key==='zzrot');
}
function sources(units){
  const out=[];
  for(const u of units)if(!u.summoned)for(const name of u.items||[]){
    if(name==='力量聖杯'||name==='蘭頓之兆'||name==='錫柯的號角')out.push({u,name});
  }
  return out;
}
function bonuses(from,p){
  const b={ap:0,regen:0,speed:0,resist:0};
  for(const {u,name} of from){
    if(p.team!==u.team)continue;
    if(name==='蘭頓之兆'){
      if(H.distance(u,p)<=1)b.resist+=40;
    }else if(u.r===p.r&&Math.abs(p.c-u.c)<=2){
      if(name==='力量聖杯'){b.ap+=.25;b.regen+=1}
      else b.speed+=.33;
    }
  }
  return b;
}
// Take an opening-position snapshot. Later movement cannot move these auras.
function apply(units){
  const from=sources(units);
  if(!from.length)return;
  for(const u of units)u.supportBonus=bonuses(from,u);
}
function init(u){
  const b=u.supportBonus;
  if(!b||u.supportApplied)return;
  u.supportApplied=true;
  u.ap=(u.ap??1)+b.ap;u.manaRegen=(u.manaRegen??0)+b.regen;
  u.speedFactor=(u.speedFactor??1)+b.speed;
  u.armor=(u.armor??0)+b.resist;u.mr=(u.mr??0)+b.resist;
}
// 19.2b confirms stage scaling, but provides no Voidspawn HP / AD rows.
// Historical proxy, including the later correction to AD, AS and resists:
// https://teamfighttactics.leagueoflegends.com/zh-tw/news/game-updates/teamfight-tactics-patch-14-6-notes/
// https://teamfighttactics.leagueoflegends.com/zh-tw/news/game-updates/teamfight-tactics-patch-14-7-notes/
function setup(ctx){
  const units=ctx.units||ctx.alive;
  const holders=units.filter(u=>u.gear?.zzrot&&!u.summoned&&u.hp>0&&!u.portalOpened);
  if(!holders.length||!ctx.summon)return;
  const from=sources(units),counts=[0,0];
  for(const u of holders){
    u.portalOpened=true;
    const stage=Math.min(6,Math.max(2,Math.floor(ctx.stage||u.stage||4)));
    const front=u.team?4:3;
    const cells=Array.from({length:28},(_,i)=>({r:4*u.team+Math.floor(i/7),c:i%7}));
    const point=cells.filter(p=>!units.some(x=>x.hp>0&&x.r===p.r&&x.c===p.c))
      .sort((p,q)=>H.distance(u,p)-H.distance(u,q)||Math.abs(front-p.r)-Math.abs(front-q.r)||p.c-q.c)[0];
    if(!point)continue;
    const spawn=ctx.summon(u,{openingKey:'voidCells',openingIndex:counts[u.team]++,name:'虛空蟲',...point,hp:[1000,1500,2000,2500,3000][stage-2],
      ad:[80,80,120,180,180][stage-2],as:.75,range:1,armor:30,mr:30});
    if(!spawn)continue;
    spawn.star=stage>=5?3:stage===4?2:1;
    spawn.critChance=.25;spawn.supportBonus=bonuses(from,spawn);init(spawn);
  }
}
const api=Object.freeze({register,apply,init,setup});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.Supports=api;
})(globalThis);
