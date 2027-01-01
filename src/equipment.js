// S19 19.2b live loadouts. Input stats are unitemized, not the offensive
// traces or the old fixed-roster bonus fields. All timers below use 30 Hz.
// Values: tftsimulator-set19/builds/rls-19.2.0.6179554.Set19.Shipping.live.json
// Missing tank items and Slayer: AlphaJCC/data/tft_official/equip.json and
// https://tftraits.com/items/{spirit-visage,gargoyle-stoneplate,ionic-spark,sunfire-cape,slayer-emblem}
(function(root) {
  'use strict';
  const TankItems=typeof module==='object'?require('./tankitems'):root.TankItems;
  const Radiant=typeof module==='object'?require('./radiant'):root.Radiant;
  const Artifacts=typeof module==='object'?require('./artifacts'):root.Artifacts;
  const Relics=typeof module==='object'?require('./relics'):root.Relics;
  const Emblems=typeof module==='object'?require('./emblems'):root.Emblems;
  const Supports=typeof module==='object'?require('./supports'):root.Supports;
  const Components=typeof module==='object'?require('./components'):root.Components;
  const ids=typeof module==='object'?require('./riot/ids.json'):RIOT_IDS;
  const T=30, catalog=Object.create(null);
  // An empty icon means the public single-attacker checkout has no PNG.
  function add(name,key,category,icon,stats,effect,unique=false) {
    const labels={hp:'生命',armor:'物防',mr:'魔防',manaRegen:'每秒回魔',
      adFactor:'物攻',ap:'魔攻',speedFactor:'攻速',critChance:'暴擊率',
      amp:'傷害增幅',vamp:'全能吸血',manaFactor:'魔力獲取'};
    const flat=['hp','armor','mr','manaRegen'];
    const desc=Object.entries(stats).map(([k,v])=>labels[k]+' +'+
      (flat.includes(k)?v:Math.round(v*100)+'%')).join('、')+(Object.keys(stats).length?'。':'')+effect;
    const riotId=ids.item[(category==='光明'?'r_':'')+key];
    if(!riotId)throw Error('Missing item ID for '+key);
    catalog[name]=Object.freeze({key,riotId,category,icon,stats:Object.freeze(stats),
      unique:unique||category==='徽章',desc});
  }
  add('巨人殺手','giant','物攻','GiantSlayer',{adFactor:.15,ap:.15,speedFactor:.15,amp:.15},
    '對坦克再增加 15% 傷害增幅。');
  add('無盡之刃','infinity','物攻','InfinityEdge',{adFactor:.35,critChance:.35},
    '技能可暴擊。已有技能暴擊時，改為增加 10% 暴擊傷害。');
  add('死神之刃','deathblade','物攻','Deathblade',{adFactor:.60},
    '所有額外物攻再提高 15%。');
  add('鬼索的狂暴之刃','rageblade','物攻','GuinsoosRageblade',{ap:.10,speedFactor:.10},
    '每秒疊加 7% 攻速。');
  add('殺戮者徽章','slayer','徽章','',{armor:20,mr:20,speedFactor:.15},
    '加入殺戮者。依目標已損生命比例，最多增傷 40%。');
  add('大天使之杖','archangel','魔法','ArchangelsStaff',{ap:.30,manaRegen:1},
    '戰鬥中每 5 秒疊加 20% 魔攻。');
  add('黑魔禁書','morello','魔法','Morellonomicon',{hp:150,ap:.20,manaRegen:1},
    '普攻與技能命中後，10 秒內每秒灼燒 1% 最大生命並降低 33% 治療。');
  add('石像鬼磐核','plate','坦克','',{hp:100,armor:25,mr:25},
    '每被一名敵人鎖定，物防與魔防各再增加 10。');
  add('振奮盔甲','visage','坦克','',{hp:300,manaRegen:2},
    '提供 10% 減傷，每秒回復 2% 已損生命。');
  add('納什之牙','nashor','魔法','NashorsTooth',{hp:150,ap:.15,speedFactor:.15,critChance:.20},
    '每次普攻額外回復 2 魔力，暴擊時改為 4。');
  add('死亡之帽','deathcap','魔法','RabadonsDeathcap',{ap:.60},
    '所有額外魔攻再提高 15%。');
  add('正義手套','justice','功能','HandOfJustice',{critChance:.20,manaRegen:1},
    '提供 18% 物攻與魔攻及 12% 全能吸血。半血以上加倍雙攻，低於半血加倍吸血。');
  add('離子星火','spark','坦克','',{hp:350,ap:.15,mr:35},
    '降低兩格內敵人 30% 魔防。敵人施法時受到耗魔量 150% 的魔法傷害。');
  add('日炎斗篷','sunfire','坦克','',{hp:150,armor:20},
    '最大生命增加 8%。每 2 秒對兩格內一名敵人施加 10 秒的 1% 灼燒及 33% 重創。');
  add('夜色緣界','edge','功能','EdgeOfNight',{adFactor:.10,ap:.10,armor:20,speedFactor:.15},
    '首次降至 40% 生命時淨化、免疫 1 秒並回復 15% 已損生命。');
  add('K/DA徽章','kda','徽章','KDAEmblem',{hp:100,adFactor:.10,ap:.10},
    '加入 K/DA，星級計入羈絆。');
  add('寶石手套','jeweled','魔法','JeweledGauntlet',{ap:.35,critChance:.35},
    '技能可暴擊。已有技能暴擊時，改為增加 10% 暴擊傷害。');
  add('精進之矛','shojin','功能','SpearOfShojin',{adFactor:.18,ap:.18,manaRegen:1},
    '每次普攻額外回復 5 魔力。');
  add('藍Buff','blue','功能','BlueBuff',{adFactor:.15,ap:.15,manaRegen:6},
    '開戰時額外獲得 10 魔力。');
  add('紅Buff','red','功能','RedBuff',{speedFactor:.45,amp:.03},
    '普攻與技能命中後，5 秒內每秒灼燒 1% 最大生命並降低 33% 治療。');
  add('虛空之杖','void','魔法','VoidStaff',{ap:.35,speedFactor:.15,manaRegen:1},
    '普攻和技能命中後降低目標 30% 魔防，持續 5 秒，不疊加。');
  add('最後耳語','whisper','物攻','LastWhisper',{adFactor:.15,speedFactor:.20,critChance:.20},
    '普攻和技能命中後降低目標 30% 物防，持續 3 秒，不疊加。');
  add('海克斯科技槍刃','gunblade','魔法','HextechGunblade',{adFactor:.20,ap:.20,vamp:.15,manaRegen:1},
    '將傷害的 20% 轉為治療，提供給生命比例最低的其他友軍。');
  add('嗜血者','blood','物攻','Bloodthirster',{adFactor:.15,ap:.15,mr:20,vamp:.20},
    '首次降至半血時獲得 25% 最大生命護盾，持續 5 秒，並永久增加 15% 全能吸血。');
  add('打手連枷','flail','物攻','StrikersFlail',{hp:150,speedFactor:.10,critChance:.20,amp:.10},
    '暴擊後增加 5% 傷害增幅，持續 5 秒，最多 4 層。');
  add('泰坦的決意','titan','物攻','TitansResolve',{armor:20,speedFactor:.10},
    '普攻或受傷疊加 2% 物攻與魔攻。滿 25 層後，增加 15% 最大生命並免疫控制。');
  add('海妖之怒','kraken','物攻','KrakensFury',{adFactor:.10,mr:20,speedFactor:.10},
    '每次普攻疊加 3.5% 物攻，最多 15 層，疊滿再加 15% 攻速。');
  add('適性神盔','helm','坦克','AdaptiveHelm',{mr:20,manaRegen:3,manaFactor:.15},
    '坦克、鬥士增加 35 雙防。其他職業增加 10% 物攻與魔攻。');
  add('水銀兜帽','quicksilver','功能','Quicksilver',{mr:20,speedFactor:.15,critChance:.20},
    '開戰前 18 秒免疫控制，每秒疊加 3% 攻速。');
  add('史特拉克手套','sterak','坦克','SteraksGage',{hp:300,adFactor:.45},
    '首次降至 60% 生命時，獲得 40% 最大生命護盾，於 4 秒內逐漸衰減。');
  TankItems.register(add);Artifacts.register(add);Emblems.register(add);
  Supports.register(add);
  Radiant.register(add,catalog);
  Relics.register(add);
  Components.register(add);
  Object.freeze(catalog);

  function equipStats(u,spec,late){
    const g=u.gear,k=spec.key;
    g[k]=(g[k]||0)+1;
    const enhanced=spec.category==='光明';
    if(enhanced){
      const counts=g.radiantCounts??={};
      counts[k]=(counts[k]||0)+1;
    }
    for(const [field,value] of Object.entries(spec.stats)){
      if(field==='hp'){if(!late)u.max+=value}
      else if(field==='vamp')g.vamp+=value;
      else if(late&&field==='ap')u.ap+=value*u.apFactor;
      else if(late&&field==='adFactor')u.adFactor+=value*u.deathbladeFactor;
      else u[field]+=value;
    }
    if(k==='infinity'||k==='jeweled'){
      if(u.canSpellCrit)u.critMult+=.10;
      u.canSpellCrit=true;
    }
    if(k==='helm'){
      if(/Tank|Fighter/.test(u.role)){u.armor+=enhanced?85:35;u.mr+=enhanced?85:35}
      else{
        u.ap+=(enhanced?.35:.10)*(late?u.apFactor:1);
        u.adFactor+=(enhanced?.35:.10)*(late?u.deathbladeFactor:1);
      }
    }
  }
  // Caller adds trait stats after this step, then applies multipliers to
  // bonus stats only: 1 + (u.ap - 1) * u.apFactor, likewise for AD.
  function init(u) {
    const g=u.gear={vamp:0,titanStacks:0,krakenStacks:0};
    u.ap??=1; u.adFactor??=1; u.apFactor??=1; u.speedFactor??=1;
    u.manaRegen??=0; u.manaFactor??=1; u.amp??=1; u.critChance??=.25;
    u.critMult??=1.4; u.drain??=0; u.gearHiddenUntil=0;
    for(const name of u.items||[]){
      if(!name) continue;
      const spec=catalog[name];
      if(!spec) throw Error('尚未提供此裝備資料：'+name);
      const k=spec.key;
      if(spec.unique && g[k]) throw Error('此道具每位角色只能穿戴一件：'+name);
      equipStats(u,spec,false);
    }
    Supports.init(u);TankItems.init(u);Artifacts.init(u);Emblems.init(u);
    Radiant.init(u);
    Relics.init(u);
    if(g.blue && u.maxMana && !/_(Time|Ammo)$/.test(u.role)) u.mana+=Radiant.sum(g,'blue',10);
    if(g.justice){
      const bonus=Radiant.sum(g,'justice',.36,.70);
      u.ap+=bonus;u.adFactor+=bonus;
    }
    u.apFactor+=Radiant.sum(g,'deathcap',.15);
    u.deathbladeFactor=1+Radiant.sum(g,'deathblade',.15);
    u.hp=u.max;
  }

  // A temporary recommendation augments the live wearer. Never run init()
  // again: it would refill HP, reapply starting mana and erase proc state.
  function grant(u,name,t){
    const spec=catalog[name],g=u.gear;
    if(!g||!spec||u.hp<=0||u.items.length>=3||u.items.includes(name)||g.thief||spec.key==='thief'||
      spec.category==='神器'||spec.category==='徽章')return false;
    const k=spec.key,enhanced=spec.category==='光明';
    (g.acquired??={})[k]=t;
    u.items=[...u.items,name];
    equipStats(u,spec,true);
    TankItems.addDuring(u,spec,t);
    if(k==='deathcap'){
      const before=u.apFactor;u.apFactor+=enhanced?.30:.15;
      u.ap=1+(u.ap-1)*u.apFactor/before;
    }
    if(k==='deathblade'){
      const before=u.deathbladeFactor;u.deathbladeFactor+=enhanced?.30:.15;
      u.adFactor=1+(u.adFactor-1)*u.deathbladeFactor/before;
    }
    if(k==='justice'){
      g.low=u.hp<.5*u.max;
      const bonus=(enhanced?.35:.18)*(g.low?1:2);
      u.ap+=bonus*u.apFactor;
      u.adFactor+=bonus*u.deathbladeFactor;
    }
    if(k==='crownGuard'){
      const bonus=enhanced?.50:.25;
      u.incomingHealFactor=(u.incomingHealFactor??1)+bonus;
      u.incomingShieldFactor=(u.incomingShieldFactor??1)+bonus;
    }
    if(u.critChance>1){
      u.critMult+=.5*(u.critChance-1);
      u.critChance=1;
    }
    return true;
  }

  function manaBonus(u,critical) {
    const g=u.gear;
    return Radiant.sum(g,'shojin',5)+Radiant.sum(g,'nashor',2)+2*Number(critical||0)*(g.nashor||0);
  }
  function unstoppable(ctx,u) {
    if(Emblems.unstoppable(u))return true;
    if(Relics.unstoppable(ctx,u))return true;
    return Artifacts.unstoppable(ctx,u)||!!((u.gear.quicksilver&&ctx.t<(Radiant.count(u.gear,'quicksilver')?45:18)*T) || u.gear.titanStacks>=25);
  }
  function burning(ctx,v) {
    if(v.gear?.mittens)return false;
    return !!v.gear?.burn && v.gear.burn.until>=ctx.t;
  }
  // globals.burn: single stack, never reset period on reapplication.
  function ignite(ctx,u,v,duration,enhanced=false) {
    if(v.gear.mittens)return;
    const active=burning(ctx,v);
    const next=active?v.gear.burn.next:ctx.t+T;
    const until=ctx.t+duration*T;
    if(!active)v.gear.burn={source:u,next,until};
    const b=v.gear.burn;
    if(until>=b.until){b.source=u;b.until=until}
    // Only the strongest active burn deals damage. Keep a longer regular
    // burn alive when a shorter radiant effect expires, without extra ticks.
    if(enhanced&&until>=(b.hotUntil??0)){b.hotSource=u;b.hotUntil=until}
  }
  function near(ctx,u,v){
    return u.hp>0 && u.gear.spark && u.team!==v.team && ctx.D(u,v)<=2;
  }
  const shredded=(ctx,v)=>v.gear.shredUntil>=ctx.t||ctx.alive.some(u=>near(ctx,u,v));
  const debuffed=(ctx,v)=>burning(ctx,v)||shredded(ctx,v)||v.gear.sunderUntil>=ctx.t||TankItems.sundered(ctx,v)||
    v.weakenUntil>ctx.t;
  const heal=(ctx,u,n)=>burning(ctx,u)?n*.67:n;
  function resist(ctx,u,v,base,dtype){
    if(v.gear.plate){
      let count=0;
      for(const p of ctx.alive)if(p.hp>0&&p.team!==v.team&&p.target===v)count++;
      base+=Radiant.sum(v.gear,'plate',10)*count;
    }
    if(dtype==='magic'&&shredded(ctx,v))base*=.7;
    if(dtype==='physical'&&(v.gear.sunderUntil>=ctx.t||TankItems.sundered(ctx,v)))base*=.7;
    return base;
  }
  function reduce(ctx,v,n,dtype,kind) {
    if(v.gear.voidGauntlet&&dtype!=='true')n*=.9;
    n=TankItems.reduce(ctx,v,n,dtype,kind);
    return v.gear.visage&&dtype!=='true' ?
      n*.9**Radiant.base(v.gear,'visage')*.82**Radiant.count(v.gear,'visage') : n;
  }
  function out(ctx,u,v,n,dtype,kind) {
    if(kind==='item'||kind==='trait')return n;
    const g=u.gear;
    if(g.giant&&/Tank/.test(v.role)){
      const amp=u.amp+(u.classic?(ctx.classic?.byTeam?.[u.team]||0)*.01/180:0);
      n*=1+Radiant.sum(g,'giant',.15)/amp;
    }
    // The exact missing-health curve is absent from the public checkout.
    if(g.slayer)n*=1+.40*Math.max(0,1-v.hp/v.max);
    return n;
  }
  function cast(ctx,u) {
    Relics.cast(ctx,u);
    if(/_(Time|Ammo)$/.test(u.role))return;
    const spent=ctx.maxMana?ctx.maxMana(u):u.maxMana;
    if(!(spent>0))return;
    for(const s of ctx.alive)if(near(ctx,s,u)){
      ctx.hit(s,u,Radiant.sum(s.gear,'spark',1.5)*spent,'magic','item');
      ctx.evt('gear',s,u,{why:'離子星火 · 施法反擊'});
    }
  }
  function sunfire(ctx,u){
    // Choose unburned first, then earliest expiration, distance and stable tie.
    const candidates=ctx.alive.filter(p=>p.hp>0&&p.team!==u.team&&!p.untargetable&&
      !(p.gearHiddenUntil>ctx.t)&&ctx.D(u,p)<=2).sort((a,b)=>
      (a.gear.burn?.until||0)-(b.gear.burn?.until||0)||
      ctx.D(u,a)-ctx.D(u,b)||(a.tie||0)-(b.tie||0));
    for(const [i,p] of candidates.slice(0,u.gear.sunfire).entries()){
      ignite(ctx,u,p,10,i<Radiant.count(u.gear,'sunfire'));
      ctx.evt('gear',u,p,{why:'日炎斗篷 · 灼燒與重創'});
    }
  }
  function titan(ctx,u){
    const g=u.gear;
    if(!g.titan||g.titanStacks>=25||u.hp<=0)return;
    g.titanStacks++;
    const stats=Radiant.sum(g,'titan',.02);
    u.adFactor+=stats*u.deathbladeFactor;
    u.ap+=stats*u.apFactor;
    if(g.titanStacks===25){
      const plus=Radiant.sum(g,'titan',.15)*u.max;
      u.hp+=plus;u.max+=plus;u.stun=0;u.taunt=null;
      ctx.evt('gear',u,u,{why:'泰坦的決意 · 疊滿 25 層'});
    }
  }
  function onAttack(ctx,u,v,critical) {
    titan(ctx,u);
    const g=u.gear;
    if(g.kraken&&g.krakenStacks<15){
      u.adFactor+=Radiant.sum(g,'kraken',.035)*u.deathbladeFactor;
      if(++g.krakenStacks===15)u.speedFactor+=Radiant.sum(g,'kraken',.15);
    }
  }
  function onDamage(ctx,u,v,value,dtype,kind,critical=false,group=null,eff,shot) {
    if(!(value>0)||kind==='trait')return;
    TankItems.onDamage(ctx,u,v,value,dtype,kind);
    Artifacts.onDamage(ctx,u,v,value,dtype,kind,critical,group,eff,shot);
    Relics.onDamage(ctx,u,v,value,dtype,kind);
    titan(ctx,v);
    if(kind==='item')return;
    const g=u.gear;
    if(v.hp>0){
      if(g.morello)ignite(ctx,u,v,10,Radiant.count(g,'morello')>0);
      if(g.red)ignite(ctx,u,v,5,Radiant.count(g,'red')>0);
      if(u.tango&&!g.morello&&!g.red)ignite(ctx,u,v,3);
      if(g.whisper)v.gear.sunderUntil=Radiant.count(g,'whisper')?Infinity:Math.max(v.gear.sunderUntil||0,ctx.t+3*T);
      if(g.void)v.gear.shredUntil=Radiant.count(g,'void')?Infinity:Math.max(v.gear.shredUntil||0,ctx.t+5*T);
    }
    if((u.dead!=null&&u.dead<ctx.t)||(u.beforeImpact??u.hp)<=0)return;
    const missing=(u.beforeImpact??u.hp)<.5*u.max;
    u.drain+=value*(g.vamp+(g.justice?Radiant.sum(g,'justice',.12,.25)*(missing?2:1):0));
    if(g.gunblade){
      const ratio=p=>(p.beforeImpact??p.hp)/p.max;
      const ally=ctx.alive.filter(p=>p!==u&&p.team===u.team&&ratio(p)>0)
        .sort((a,b)=>ratio(a)-ratio(b)||a.i-b.i)[0];
      if(ally)ally.drain+=value*Radiant.sum(g,'gunblade',.2);
    }
    if(g.flail&&critical){
      const stack=g.flailUntil??=[];
      if(stack.length===4)stack.shift();else u.amp+=Radiant.sum(g,'flail',.05);
      stack.push(ctx.t+5*T);
    }
  }
  // DA_EdgeOfNight.script_effects grants HealthMin, invulnerability and
  // untargetability. The host applies loss after shield absorption.
  function loss(u,incoming) {
    const g=u.gear;
    const floor=(g.edge&&!g.edgeUsed||g.zhonyas&&!g.zhonyasUsed)?.4*u.max:0;
    return Math.max(0,Math.min(u.hp-floor,incoming));
  }
  function afterDamage(ctx,u) {
    if(u.hp<=0)return;
    const g=u.gear;
    TankItems.afterDamage(ctx,u);
    Artifacts.afterDamage(ctx,u);
    Relics.afterDamage(ctx,u);
    if(g.sterak&&g.sterakAt==null&&u.hp<=.6*u.max){
      g.sterakAt=ctx.t;
      g.sterakShield=.4*Radiant.base(g,'sterak')*u.max;
      g.sterakRadiant=.8*Radiant.count(g,'sterak')*u.max;
      g.decays=0;
      if(g.sterakShield)ctx.guard(u,g.sterakShield,4,'sterak');
      if(g.sterakRadiant)ctx.guard(u,g.sterakRadiant,6,'sterakRadiant');
      // Decay the shield as granted. Later overtime stacks only reduce
      // new shields and do not accelerate the loss of an earlier shield.
      g.sterakScale=(u.incomingShieldFactor??1)*(ctx.ot?.recovery??1)*(.5**(g.forbidden||0));
      ctx.evt('gear',u,u,{why:'史特拉克手套 · 衰減護盾'});
    }
    if(g.blood&&!g.bloodUsed&&u.hp<=.5*u.max){
      g.bloodUsed=true;
      g.vamp+=Radiant.sum(g,'blood',.15);
      ctx.guard(u,Radiant.sum(g,'blood',.25)*u.max,5,'blood');
      ctx.evt('gear',u,u,{why:'嗜血者 · 護盾與吸血'});
    }
    if(g.edge&&!g.edgeUsed&&!(g.zhonyasEnd>ctx.t)&&u.hp<=.4*u.max+1e-8){
      g.edgeUsed=true;
      u.gearHiddenUntil=ctx.t+T;u.untargetable=true;
      u.stun=0;u.taunt=null;u.captivatedUntil=0;u.samiraMark=0;u.weakenUntil=0;
      g.burn=null;g.shredUntil=g.sunderUntil=-1;
      ctx.hp(u,(u.max-u.hp)*Math.min(1,Radiant.sum(g,'edge',.15,1)));
      ctx.evt('gear',u,u,{why:'夜色緣界 · 免疫 1 秒'});
    }
  }
  function tick(ctx,u) {
    if(u.hp<=0)return;
    const g=u.gear,t=ctx.t;
    TankItems.tick(ctx,u);
    Artifacts.tick(ctx,u);
    Relics.tick(ctx,u);
    afterDamage(ctx,u);
    if(g.sterakAt!=null&&t<g.sterakAt+6*T&&t-g.sterakAt>=Math.ceil((g.decays+1)*T/4)){
      g.decays++;
      if(g.sterakShield&&t<g.sterakAt+4*T)ctx.decay(u,'sterak',g.sterakShield*g.sterakScale/16);
      if(g.sterakRadiant)ctx.decay(u,'sterakRadiant',g.sterakRadiant*g.sterakScale/24);
    }
    if(g.justice){
      const low=u.hp<.5*u.max;
      if(low!==!!g.low){
        const delta=(low?-1:1)*Radiant.sum(g,'justice',.18,.35);
        u.adFactor+=delta*u.deathbladeFactor;
        u.ap+=delta*u.apFactor;
        g.low=low;
      }
    }
    while(g.flailUntil?.length&&g.flailUntil[0]<t){
      u.amp-=Radiant.sum(g,'flail',.05);g.flailUntil.shift();
    }
    if(g.burn&&g.burn.until<t)g.burn=null;
    if(g.burn&&g.burn.next<=t){
      g.burn.next+=T;
      const enhanced=g.burn.hotUntil>=t;
      ctx.hit(enhanced?g.burn.hotSource:g.burn.source,u,(enhanced?.02:.01)*u.max,'true','item');
    }
    // Pan Flute awards occur at whole seconds. A new item must wait a
    // full interval even when acquired on the global pulse frame.
    if(t>0&&t%T===0){
      const due=(key,period=T)=>{
        const age=t-(g.acquired?.[key]||0);
        return age>0&&age%period===0;
      };
      if(g.visage&&due('visage'))ctx.hp(u,Radiant.sum(g,'visage',.02)*(u.max-u.hp));
      if(g.rageblade&&due('rageblade'))u.speedFactor+=Radiant.sum(g,'rageblade',.07,.16);
      if(g.quicksilver&&due('quicksilver'))u.speedFactor+=Radiant.sum(g,'quicksilver',.03);
      if(g.archangel&&due('archangel',5*T))u.ap+=Radiant.sum(g,'archangel',.20)*u.apFactor;
      if(g.sunfire&&due('sunfire',2*T))sunfire(ctx,u);
    }
  }
  const Equipment=Object.freeze({catalog,init,grant,tick,cast,loss,afterDamage,onDamage,out,ignite,
    resist,reduce,heal,burning,shredded,debuffed,unstoppable,titan,onAttack,manaBonus});
  if(typeof module!=='undefined'&&module.exports)module.exports=Equipment;
  else root.Equipment=Equipment;
})(globalThis);
