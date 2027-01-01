// Team-wide state for the specific roster in units.json. Single-attacker stats
// already in traces (Jazz amp, Encore, Renegade, AP, KDA, etc.) are not stacked twice.
(function(root){
'use strict';
const groups={
  jhin:['Classical','Encore'],lucian:['Jazz','Encore'],mel:['RnB','Arcanist'],
  smeech:['Jazz','Slayer'],vladimir:['Slayer','Arcanist','Classical'],galio:['Jazz','Frontman'],
  ksante1:['Bodyguard','Heartsteel'],nasus:['Bodyguard','Classical'],thresh:['Frontman','Classical'],
  evelynn:['KDA','Renegade'],kennen:['TrueDamage','Bodyguard'],ksante2:['Heartsteel','Bodyguard'],
  ekko:['TrueDamage','Juggernaut'],gragas:['KDA','Juggernaut'],qiyana:['KDA','Renegade','TrueDamage'],
  samira:['Renegade'],aurora:['Renegade']
};
const inGroup=(u,k)=>u.tags.includes(k);
function init(u,active){
  u.tags=groups[u.id];
  u.captivatedUntil=0;
  u.armor+=8;u.mr+=8; // one K'Sante per team
  u.ap=u.trace?.ap??(u.team===0?1.12:1);
  u.speedFactor=1;u.adFactor=1;
  u.kdaStars3=3;u.heartsteelBias=false;
  u.classic=inGroup(u,'Classical');u.bodyguard=inGroup(u,'Bodyguard');
  u.kda=inGroup(u,'KDA');u.slayer=inGroup(u,'Slayer');u.td=inGroup(u,'TrueDamage');
  u.juggernaut=inGroup(u,'Juggernaut');
  u.frontman=inGroup(u,'Frontman');u.boosted=false;
  u.jazz=u.team===0 ? .015*Object.keys(active[0]).length : 0;
  if(u.team===0){
    u.max=(u.max+100)*(1+u.jazz+(u.frontman?.15:0));
    u.hp=u.max;
  }
}
function cast(ctx,u){
  if(u.frontman&&!u.boosted){
    u.boosted=true;
    const increase=(u.max/(1+u.jazz+.15))*.1;
    u.max+=increase;u.hp+=increase;
    ctx.evt('trait',u,u,{why:'Frontman · 首次施法提升最大生命'});
  }
}
function state(ctx,gear){
  ctx.bg=[false,false];
  for(const u of ctx.alive)if(u.bodyguard)ctx.bg[u.team]=true;
  const vlad=ctx.alive.find(u=>u.id==='vladimir');
  for(const u of ctx.alive){
    if(u.kda){
      if(ctx.t===1||ctx.t===240){
        if(ctx.t===240)ctx.guard(u,.12*u.max,8);
        ctx.evt('trait',u,u,{why:'K/DA · 8 秒護盾'});
      }
      if(!u.trace)u.speedFactor=ctx.t<480?1+.45*(1-Math.floor((ctx.t%240)/7.5)/32):1;
    }
    if(u.team===1){
      if(vlad&&gear.debuffed(ctx,u))ctx.captivate(u,1/30);
      if(u.captivatedUntil>ctx.t)ctx.classic.time++;
    }
  }
}
function resist(ctx,v,n){
  return n+(ctx.bg[v.team]?(v.bodyguard?37:15):0);
}
function incoming(ctx,v,n,kind){
  if(v.juggernaut)n*=1-(.18+.07*(1-v.hp/v.max));
  if(v.team===0&&kind==='spell')n*=.94;
  return n;
}
function out(ctx,u,v,n,kind){
  if(kind==='item')return n;
  if(!u.trace&&u.team===0)n*=1+u.jazz+(u.classic?.20:0);
  if(u.classic){
    const amp=(u.trace?.amp??1.335)-(u.id==='jhin'&&!/Tank/.test(v.role)?.15:0);
    n*=1+ctx.classic.time*.01/(30*6*amp);
  }
  if(u.captivatedUntil>ctx.t)n*=.9;
  return n;
}
function proc(ctx,u,v,n,kind){
  if(kind==='item'||kind==='trait')return;
  if(u.slayer)u.drain+=n*.08*(2-(u.beforeImpact??u.hp)/u.max);
  if(u.id==='vladimir'){
    u.drain+=.30*n;
    if(kind==='spell')ctx.captivate(v,3);
  }
  if(u.id==='jhin'&&kind==='spell')ctx.captivate(v,4);
}
function rose(ctx,dead){
  if(dead.team!==1||dead.captivatedUntil<=ctx.t)return;
  const to=ctx.alive.filter(x=>x.hp>0&&x.classic).sort((a,b)=>a.hp/a.max-b.hp/b.max||a.tie-b.tie)[0];
  if(to){ctx.hp(to,.08*to.max);ctx.evt('trait',to,dead,{why:'古典樂 · 玫瑰治療'})}
}
const Team={init,cast,state,resist,out,incoming,proc,rose,groups};
if(typeof module==='object')module.exports=Team;else root.Team=Team;
})(globalThis);
