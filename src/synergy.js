// 19.2b 6179554. Counts are per side, keyed by champion, never by slot.
// Passive stats are applied once, after items and before final multipliers.
(function(root){
'use strict';
const Emblems=typeof module==='object'?require('./emblems'):root.Emblems;
const Bands=typeof module==='object'?require('./ensembles'):root.Ensembles;
const traitIds=(typeof module==='object'?require('./riot/ids.json'):RIOT_IDS).trait;
const groups={
  Jhin:['Classical','Encore'], Lucian:['Jazz','Hitmaker','Encore'], Mel:['RnB','Arcanist'],
  Smeech:['Jazz','Slayer'], Vladimir:['Classical','Arcanist'], Galio:['Jazz','Frontman'],
  KSante:['Heartsteel','Bodyguard'], Nasus:['Classical','Bodyguard'], Thresh:['Classical','Frontman'],
  Evelynn:['KDA','Renegade'], Kennen:['TrueDamage','Bodyguard'], Ekko:['TrueDamage','Juggernaut','Prodigy'],
  Gragas:['KDA','Juggernaut'], Qiyana:['TrueDamage','Renegade'], Samira:['Classical','Renegade','Trickshot'],
  Aurora:['IonicSpark','Renegade'], Jinx:['IonicSpark','Hitmaker'], Vi:['EDM','Juggernaut'],
  Shyvana:['IonicSpark','Frontman'], Ahri:['KDA','Choreographer'], Lux:['IonicSpark','Prodigy'],
  Kaisa:['KDA','Trickshot'], Lillia:['KDA','Bodyguard'], Ezreal:['Heartsteel','Encore'],
  Yone:['Heartsteel','Slayer'], Braum:['Illbeats','Juggernaut'],
  Alune:['Heartsteel','Manager','Prodigy'], DrMundo:['RecordMogul','Manager'], Leona:['KDA','Bodyguard','Manager']
};
const thresholds={
  Classical:[2,4,6], Encore:[2,4], Jazz:[2,3,4], Hitmaker:[2,4], RnB:[1,2], Arcanist:[2,4,6],
  Slayer:[2,4,6], Frontman:[2,4,6], Heartsteel:[1,3,5,7], Bodyguard:[2,4,6], KDA:[3,5,7,10,13,15,21],
  Renegade:[2,3,4,5], TrueDamage:[3,5], Juggernaut:[2,4,6], Prodigy:[2,3,4,5], Trickshot:[2,3,4],
  IonicSpark:[3,5,7,10], EDM:[2], Choreographer:[2,3,4,5], Illbeats:[2,3,4],
  Swiftstriker:[2,3,4,5],Hyperpop:[2,3,4,5],Pentakill:[3,5,7],Manager:[2,3,4],
  Rock:[3,4,5,7],GuFeng:[2,3,4],Collab:[3,5],
  // DA_OceanSong19.tiers is a placeholder. traits/beach_pop.py sets 3,5,7.
  BeachPop:[3,5,7]
};
const badges={...Emblems.tags,KDAEmblem:'KDA',SlayerEmblem:'Slayer'};
const tier=(tags,key)=>thresholds[key]?.filter(n=>tags[key]>=n).length??0;
const normalize=s=>s.replace(/[ /]/g,'').replace('&','n');
const byStrength=(a,b)=>(b.items?.length??0)-(a.items?.length??0)||b.star-a.star||
  (b.cost??0)-(a.cost??0)||(a.tie??a.i??0)-(b.tie??b.i??0);
// Choose one *opening hex*. The strongest fielded champion is only a
// fallback for a missing board setting; no candidate may relocate that hex.
function managers(u){
  return (u.nativeTags??groups[u.en]??u.tags??[]).includes('Manager')||
    u.items?.some(item=>badges[item]==='Manager');
}
function atSpotlight(roster,settings){
  const p=settings.spotlight;
  if(p)return roster.find(u=>u.c===p.c&&u.r===p.r);
  return roster.find(u=>u.spotlight===true)||roster.slice().sort(byStrength)[0];
}
function spotlightCell(units,team,settings={}){
  const roster=units.filter(u=>u.team===team&&!u.summoned);
  if(new Set(roster.filter(managers).map(u=>u.en)).size<2)return null;
  const p=settings.spotlight??atSpotlight(roster,settings);
  return p&&Number.isInteger(p.c)&&p.c>=0&&p.c<7&&Number.isInteger(p.r)&&Math.floor(p.r/4)===team?
    {c:p.c,r:p.r}:null;
}
function pinSpotlights(units,teams=[]){
  return [0,1].map(team=>{
    const s=teams?.[team]||{},p=s.spotlight??spotlightCell(units,team,s);
    return p?{...s,spotlight:{c:p.c,r:p.r}}:{...s};
  });
}
function prepare(units,stage=4,teams=[]){
  for(const u of units){
    const native=u.nativeTags??groups[u.en];
    if(!native)throw Error('缺少原生羈絆資料：'+u.en);
    const extra=(u.items||[]).map(i=>badges[i]).filter(Boolean);
    u.settings=teams?.[u.team]??u.settings??{};
    if(u.settings.collab?.includes(u.en))extra.push('Collab');
    u.tags=[...new Set([...native.map(normalize),...extra])];
    u.traitIds=u.tags.map(k=>traitIds[k]).filter(Boolean);
    u.stage=stage;
  }
  const active=[{},{}];
  for(const team of [0,1]){
    const roster=units.filter(u=>u.team===team),members=new Map(), a=active[team];
    const settings=teams?.[team]??roster[0]?.settings??{};
    for(const u of roster)for(const tag of u.tags){
      if(!members.has(tag))members.set(tag,new Map());
      const named=members.get(tag);
      named.set(u.en,Math.max(u.star,named.get(u.en)||0));
    }
    for(const [tag,named] of members){
      const n=tag==='KDA'?[...named.values()].reduce((s,v)=>s+v,0):named.size;
      if(n>=thresholds[tag]?.[0])a[tag]=n;
    }
    const stars=a.KDA?[...members.get('KDA').values()].filter(n=>n===3).length:0;
    const choices=Array.isArray(settings.bias)?settings.bias:[];
    const order=u=>choices.includes(u.en)?choices.indexOf(u.en):choices.length;
    // Use chosen bias first, then K'Sante and the strongest remaining member.
    // A duplicate champion counts once; the two-bias tier needs distinct names.
    const hearts=roster.filter(u=>u.tags.includes('Heartsteel')).sort((x,y)=>
      order(x)-order(y)||Number(!!y.bias)-Number(!!x.bias)||Number(y.en==='KSante')-Number(x.en==='KSante')||byStrength(x,y));
    const biases=[...new Set(hearts.map(u=>u.en))].slice(0,a.Heartsteel>=5?2:a.Heartsteel>=3?1:0);
    const badgeOf=(u,key)=>u.items?.some(name=>badges[name]===key);
    const picks=Array.isArray(settings.bigShots)?settings.bigShots:[];
    const selected=u=>picks.includes(u.id)||picks.includes(u.en);
    const leaders=a.Hitmaker?roster.filter(u=>u.tags.includes('Hitmaker')&&!badgeOf(u,'Hitmaker'))
      .sort((x,y)=>Number(selected(y))-Number(selected(x))||byStrength(x,y))
      .slice(0,a.Hitmaker>=4?2:1):[];
    const strongest=[...roster].sort(byStrength);
    const spotlight=a.Manager?atSpotlight(roster,settings):null;
    const giftOrder=a.IonicSpark>=5?strongest.filter(u=>u.tags.includes('IonicSpark')):[];
    for(const u of roster){
      u.activeTags=u.tags.filter(tag=>a[tag]);
      u.kdaStars3=stars;
      u.kda=u.activeTags.includes('KDA');
      u.isRenegade=u.activeTags.includes('Renegade');
      u.heartsteelBias=u.tags.includes('Heartsteel')&&biases.includes(u.en);
      u.heartsteelTeam=members.get('Heartsteel');
      u.heartBadge=hearts.some(p=>badgeOf(p,'Heartsteel'));
      u.bigShot=leaders.includes(u)||badgeOf(u,'Hitmaker');
      u.managerSpot=spotlight===u;
      if(u.managerSpot){
        u.managerCell={c:u.c,r:u.r};
        u.lastManagerPulse=0;u.managerLogged=false;u.managerPaid=false;
      }
      u.giftIndex=giftOrder.indexOf(u);
    }
    if(roster.length)Bands.prepare(strongest,a,members,settings,stage);
  }
  return active;
}
function kdaSpeed(u,t){
  return u.kdaAS && t<480 ? u.kdaAS*(1-Math.floor((t%240)/7.5)/32) : 0;
}
const normalMana=u=>u.maxMana>0&&!/_(Time|Ammo|Rage|Manaless)$/.test(u.role||'');
function grantMana(u,n){
  if(normalMana(u)&&n>0)u.mana=(u.mana||0)+n*(u.manaFactor??1);
}
function spotlightMana(u,n,t){
  // champion.py addMana ignores gains during the unit's mana lock.
  if(t<(u.combat?.manaUntil??u.front?.busyUntil??0))return 0;
  const prev=u.mana||0;
  grantMana(u,n);
  return (u.mana||0)-prev;
}
function spotlightPulse(u,initial,t=0){
  u.adFactor+=.06*(initial?1:u.deathbladeFactor??1);
  u.ap+=.06*(initial?1:u.apFactor??1);
  u.managerMana=u.synergies.Manager>=3?spotlightMana(u,8,t):0;
  u.lastManagerPulse=t;
}
function managerLog(ctx,u){
  const t=ctx.t??0;
  if(t===0&&u.managerLogged||!ctx.evt)return;
  if(!t)u.managerLogged=true;
  const p=u.managerCell,cell=Number.isInteger(p?.c)&&Number.isInteger(p?.r)?
    ' · '+String.fromCharCode(65+p.c)+(p.r+1):'';
  const mana=u.managerMana||0;
  ctx.evt('trait',u,u,{trait:'Manager',spotlight:p,ad:.06,ap:.06,mana,
    why:'經紀人'+cell+' · 物攻 +6% · 魔攻 +6%'+(mana?' · 魔力 +'+Number(mana.toFixed(2)):'')});
}
function gift(u,initial){
  if(u.role?.startsWith('Attack'))u.adFactor+=.25*(initial?1:u.deathbladeFactor??1);
  else u.ap+=.25*(initial?1:u.apFactor??1);
}
function init(u,active){
  const a=u.synergies=active[u.team],has=tag=>u.activeTags.includes(tag);
  u.opposingClassical=active[1-u.team].Classical||0;
  u.captivatedUntil=0;u.boosted=false;
  u.ap??=1;u.amp??=1;u.manaRegen??=0;u.adFactor??=1;u.speedFactor??=1;
  u.critChance??=.25;u.critMult??=1.4;u.drain??=0;
  u.classic=has('Classical');u.bodyguard=has('Bodyguard');
  u.frontman=has('Frontman');u.slayer=has('Slayer');u.juggernaut=has('Juggernaut');
  u.td=has('TrueDamage');u.tdBonus=u.td?(u.band.tdPrismatic?.99:a.TrueDamage>=5?.30:.18):0;
  u.edmUpgrade=has('EDM');
  u.encore=has('Encore')?(a.Encore>=4?.5:.25):0;
  u.trickshot=has('Trickshot')?(a.Trickshot>=3?.30:.22):0;
  u.bgDefense=u.bodyguard?[0,37,70,120][tier(a,'Bodyguard')]:15;
  const hearts=u.heartsteelTeam;
  // Default to the 19.2b player-facing +140%. An explicit false reproduces
  // the simulator's +120% stat row (+100% for Ezreal's critical chance).
  const stan=has('Heartsteel')&&a.Heartsteel>=7;
  const share=u.gear?.badgeHeartsteel&&u.heartsteelBias?1.25:0;
  const tooltip=u.settings.heartTooltip!==false;
  const factor=1+(stan?(tooltip?1.4:1.2):0)+share;
  if(hearts?.has('KSante')){
    const value=8*factor+(u.heartsteelBias&&u.en==='KSante'?25:0);
    u.armor+=value;u.mr+=value;
  }
  if(hearts?.has('Ezreal'))u.critChance+=.10*(tooltip?factor:1+Number(stan)+share);
  if(hearts?.has('Sona')){
    u.incomingHealFactor=(u.incomingHealFactor??1)+.05*factor;
    u.incomingShieldFactor=(u.incomingShieldFactor??1)+.05*factor;
  }
  if(hearts?.has('Kayn'))u.adFactor+=.07*factor;
  if(hearts?.has('Alune'))u.ap+=.07*factor;
  if(hearts?.has('Aphelios'))u.speedFactor+=.06*factor;
  u.yoneVamp=hearts?.has('Yone')?.05*factor:0;
  u.heartDR=u.heartBadge?.03*factor:0;
  const pent=has('Pentakill')?[0,.15,.35,.40][tier(a,'Pentakill')]:0;
  const level=has('GuFeng')?u.band.level:0;
  u.adFactor+=pent+.02*level;
  u.ap+=pent+.02*level;
  u.armor+=2*level;u.mr+=2*level;
  if(a.Swiftstriker)u.speedFactor+=.10;
  u.swift=has('Swiftstriker')?[0,.05,.08,.15,.22][tier(a,'Swiftstriker')]:0;
  const pop=has('Hyperpop')?tier(a,'Hyperpop'):0;
  u.speedFactor+=[0,.10,.15,.20,.33][pop];
  u.beach=has('BeachPop')?tier(a,'BeachPop'):0;
  const extra=Bands.stats(u);
  const choreo=tier(a,'Choreographer'),mult=has('Choreographer')?2:1;
  u.choreoShield=Emblems.front(u)?mult*[0,150,225,375,550][choreo]:0;
  if(!Emblems.front(u))u.amp+=mult*[0,.06,.09,.13,.18][choreo];
  if(u.managerSpot)spotlightPulse(u,true);
  if(u.giftIndex===0)gift(u,true);
  if(a.Arcanist)u.ap+=(has('Arcanist')?[0,.25,.50,.80]:[0,.12,.18,.35])[tier(a,'Arcanist')];
  if(a.Prodigy)u.manaRegen+=1+(has('Prodigy')?[0,2,3,5,6][tier(a,'Prodigy')]:0);
  if(has('Hitmaker'))u.adFactor+=.12+(u.bigShot?(a.Hitmaker>=4?.45:.20):0);
  if(u.isRenegade){
    const r=tier(a,'Renegade');
    u.critChance+=[0,.15,.20,.25,.35][r];
    u.critMult+=[0,.12,.16,.20,.22][r]+(u.canSpellCrit?.10:0);
    u.canSpellCrit=true;
  }
  // Same convention as traits/slayer.py: flat AS, vamp scales with missing HP.
  const sl=u.slayer?tier(a,'Slayer'):0;
  u.speedFactor+=[0,.20,.35,.55][sl];
  u.slayerVamp=[0,.08,.10,.12][sl];
  u.jazz=[0,.01,.015,.015][tier(a,'Jazz')]*Object.keys(a).length*
    (has('Jazz')&&a.Jazz>=4?1.5:1);
  u.amp+=u.jazz+(u.classic?[0,.08,.20,.38][tier(a,'Classical')]:0);
  const front=u.frontman?tier(a,'Frontman'):0;
  u.ionic=has('IonicSpark');
  const flat=(a.Frontman?100:0)+(u.ionic?[0,100,225,400,1200][tier(a,'IonicSpark')]:0)
    +[0,100,150,200,350][pop]+(hearts?.has('Sett')?75*factor:0)+extra.flat;
  u.frontGainFactor=[0,.10,.18,.25][front];
  u.frontGain=(u.max+flat)*u.frontGainFactor;
  u.traitHpFactor=1+u.jazz+[0,.15,.22,.35][front]+(a.GuFeng>=3?.02*level:0)+extra.percent;
  u.max=(u.max+flat)*u.traitHpFactor;
  const boost=a.KDA>=10?1.25:1;
  u.kdaCut=u.kda?.08*boost:0;
  u.kdaShield=u.kda&&a.KDA>=5?.12*boost:0;
  u.kdaAS=u.kda&&a.KDA>=7?.45*boost:0;
  u.lastKDA=kdaSpeed(u,0);
  u.speedFactor+=u.lastKDA;
}
function maxMana(u,t){
  const m=1-(u.kdaCut||0);
  return u.maxMana*m*(t>=240?m:1);
}
function start(ctx,u){
  if(u.managerSpot&&!(ctx.t>0)){
    managerLog(ctx,u);
    if(!u.managerPaid&&u.synergies.Manager>=4&&ctx.reward){
      ctx.reward(u,'gold',1,'經紀人聚光燈');u.managerPaid=true;
    }
  }
  if(u.kdaShield)ctx.guard(u,u.max*u.kdaShield,8,'kda');
  if(u.choreoShield&&!(ctx.t>0))ctx.guard(u,u.choreoShield,Infinity,'choreographer');
}
function cast(ctx,u){
  if(normalMana(u)){
    const spent=ctx.maxMana?ctx.maxMana(u):maxMana(u,ctx.t);
    if(u.gear?.badgeProdigy){
      const gain=Math.floor(spent/15)*.01*u.max;
      u.max+=gain;u.hp+=gain;
    }
    if(u.gear?.badgeManager&&u.synergies.Manager){
      const p=ctx.alive.find(a=>a.team===u.team&&a.hp>0&&a.managerSpot);
      if(p){
        // The holder's own pre-cast transfer happens before the new mana lock.
        if(p===u)grantMana(p,.20*spent);
        else spotlightMana(p,.20*spent,ctx.t);
      }
    }
  }
  if(!u.frontman||u.boosted)return;
  u.boosted=true;u.max+=u.frontGain;u.hp+=u.frontGain;
  ctx.evt('trait',u,u,{why:'Frontman · 首次施法提升最大生命'});
}
function captivate(ctx,enemy,seconds,emblem=false){
  if((!emblem&&!enemy.opposingClassical)||enemy.gearHiddenUntil>ctx.t)return;
  enemy.captivatedUntil=Math.max(enemy.captivatedUntil||0,ctx.t+Math.ceil(seconds*30));
}
function state(ctx,gear){
  const {alive,t}=ctx;
  ctx.bg=[false,false];
  const vlad=[false,false],lead=[null,null];
  const time=ctx.classic.byTeam??=[0,0];
  Bands.state(ctx,grantMana);
  for(const u of alive){
    if(u.bodyguard)ctx.bg[u.team]=true;
    if(u.en==='Vladimir'&&u.classic)vlad[u.team]=true;
    if(u.kda&&!lead[u.team])lead[u.team]=u;
  }
  for(const u of alive){
    if(u.swift&&t>0&&t%60===0&&t<=300)u.speedFactor+=u.swift;
    if(u.managerSpot&&u.hp>0&&t>0&&t%150===0&&u.lastManagerPulse!==t){
      spotlightPulse(u,false,t);managerLog(ctx,u);
      if(u.synergies.Manager>=4)ctx.reward?.(u,'gold',1,'經紀人聚光燈');
    }
    if(u.kda){
      if(t===240)start(ctx,u);
      if(u.kdaShield&&(t===1||t===240))ctx.evt('trait',u,u,{why:'K/DA · 8 秒護盾'});
      const speed=kdaSpeed(u,t);
      u.speedFactor+=speed-u.lastKDA;u.lastKDA=speed;
    }
    if(u.ionic&&t>0&&t%120===0){
      u.speedFactor+=.07;ctx.hp(u,u.max*.02);
      if(t===u.giftIndex*120)gift(u,false);
    }
    const foe=1-u.team;
    if(vlad[foe]&&gear.debuffed?.(ctx,u))captivate(ctx,u,1/30);
    if(u.captivatedUntil>t)time[foe]++;
    const source=lead[foe];
    if(!source||source.synergies.KDA<13||u.gearHiddenUntil>t)continue;
    if((t===1||t===240)&&!ctx.unstoppable?.(u)){
      const ticks=ctx.ccTicks?.(24)??24;
      if(ticks>0){
        u.stun=Math.max(u.stun||0,t+ticks);
        ctx.evt('stun',source,u,{value:ticks/30});
      }
    }
    if(source.synergies.KDA>=15&&t>0&&t<=480&&t%30===0)
      ctx.hit(source,u,.01*u.max,'magic','trait');
  }
}
function resist(ctx,v,n){
  return n+(ctx.bg[v.team]?v.bgDefense||0:0);
}
function incoming(ctx,v,n,kind){
  const a=v.synergies||{};
  if(v.heartDR)n*=1-v.heartDR;
  if(v.juggernaut){
    const j=tier(a,'Juggernaut'),low=[0,.18,.28,.35][j],hi=[0,.25,.35,.48][j];
    n*=1-low-(hi-low)*(1-v.hp/v.max);
  }
  if(a.RnB&&kind==='spell')n*=.94;
  if(v.isRenegade&&a.Renegade>=5)n*=.90;
  return n;
}
function out(ctx,u,v,n,kind){
  if(kind==='item'||kind==='trait')return n;
  const bonus=u.classic?(ctx.classic.byTeam?.[u.team]||0)*.01/180:0;
  return n*((u.amp??1)+bonus)*(u.opposingClassical&&u.captivatedUntil>ctx.t?.9:1);
}
function proc(ctx,u,v,n,kind,critical=false){
  Bands.proc(ctx,u,v,n,kind);
  if(kind==='item'||kind==='trait')return;
  if(kind==='spell'&&u.gear?.badgeClassical)captivate(ctx,v,3,true);
  if(kind==='spell'&&u.synergies?.Prodigy>=5&&u.activeTags.includes('Prodigy')){
    const low=ctx.alive.filter(a=>a.team===u.team&&a.hp>0)
      .sort((a,b)=>a.hp/a.max-b.hp/b.max||a.tie-b.tie)[0];
    if(low)low.drain+=.1*n;
  }
  u.drain=(u.drain||0)+n*((u.yoneVamp||0)+(u.slayerVamp||0)*(2-(u.beforeImpact??u.hp)/u.max));
  if(u.en==='Vladimir'){
    u.drain+=((u.displayStar||u.star)>=3?1:.30)*n;
    if(kind==='spell'&&u.classic)captivate(ctx,v,3);
  }
  if(u.en==='Jhin'&&kind==='spell'&&u.classic)captivate(ctx,v,4);
  if(u.en==='Samira'&&critical){
    if(u.classic)captivate(ctx,v,7);
    else v.samiraMark=ctx.t+210;
  }
}
function kill(ctx,u,v){
  if(u?.hp>0&&u.gear?.badgeArcanist)grantMana(u,10);
  if(u&&v)Bands.kill(ctx,u,v);
}
function rose(ctx,dead){
  if(!(dead.opposingClassical>=4&&dead.captivatedUntil>ctx.t))return;
  const to=ctx.alive.filter(x=>x.team!==dead.team&&x.hp>0&&x.classic)
    .sort((a,b)=>a.hp/a.max-b.hp/b.max||a.tie-b.tie)[0];
  if(to){ctx.hp(to,.08*to.max);ctx.evt('trait',to,dead,{why:'古典樂 · 玫瑰治療'})}
  if(to&&dead.opposingClassical>=6)Bands.copy(ctx,to,dead);
}
function ricochet(ctx,u,v,raw,type,kind){
  if(!u.trickshot||!(kind==='attack'||kind==='spell'))return;
  if(ctx.queue)return Bands.ricochet(ctx,u,v,raw,type,kind);
  const pool=ctx.alive.filter(p=>p!==v&&p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t));
  let prev=v;
  for(let j=0;j<(u.synergies.Trickshot>=4?2:1)&&pool.length;j++){
    const next=pool.sort((a,b)=>ctx.D(a,prev)-ctx.D(b,prev)||a.tie-b.tie).shift();
    raw*=u.trickshot;
    ctx.hit(u,next,raw,type,'bounce');
    prev=next;
  }
}
const Synergy={prepare,init,start,cast,state,resist,incoming,out,proc,kill,rose,ricochet,maxMana,captivate,
  spotlightCell,pinSpotlights,
  setup:Bands.setup,execute:Bands.execute,redirect:Bands.redirect,summonTaken:Bands.summonTaken,
  summonAttack:Bands.summonAttack,finish:Bands.finish,
  groups,nativeTags:groups,thresholds};
if(typeof module==='object'&&module.exports)module.exports=Synergy;
else root.Synergy=Synergy;
})(globalThis);
