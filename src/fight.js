// Offline analytical model. No browser clock, network or randomness enters a run.
(function(root) {
'use strict';
const Smeech=typeof module==='object'?require('./smeech.js'):root.Smeech;
const scheduleQ=typeof module==='object'?require('./qiyana.js'):root.QiyanaSchedule;
const Aim=typeof module==='object'?require('./aim.js'):root.Aim;
const OT=typeof module==='object'?require('./overtime.js'):root.Overtime;
const Opening=typeof module==='object'?require('./opening'):root.Opening;
const FixedTeam=typeof module==='object'?require('./team.js'):root.Team;
const FixedGear=typeof module==='object'?require('./gear.js'):root.Gear;
const Synergy=typeof module==='object'?require('./synergy.js'):root.Synergy;
const Equipment=typeof module==='object'?require('./equipment.js'):root.Equipment;
const Radiant=typeof module==='object'?require('./radiant.js'):root.Radiant;
const Supports=typeof module==='object'?require('./supports.js'):root.Supports;
const Emblems=typeof module==='object'?require('./emblems.js'):root.Emblems;
const Temporary=typeof module==='object'?require('./temporary.js'):root.Temporary;
const Combatants=typeof module==='object'?require('./combatants.js'):root.Combatants;
const Guests=typeof module==='object'?require('./guests.js'):root.Guests;
const Carries=typeof module==='object'?require('./carries.js'):root.Carries;
const Legends=typeof module==='object'?require('./legends.js'):root.Legends;
const Special=typeof module==='object'?require('./special.js'):root.Special;
const Defenders=typeof module==='object'?require('./defenders.js'):root.Defenders;
const ExpansionTanks=typeof module==='object'?require('./expansion-tanks.js'):root.ExpansionTanks;
const ExpansionCasts=typeof module==='object'?require('./expansion-casts.js'):root.ExpansionCasts;
const Artifacts=typeof module==='object'?require('./artifacts.js'):root.Artifacts;
const Relics=typeof module==='object'?require('./relics.js'):root.Relics;
const Progress=typeof module==='object'?require('./progress.js'):root.Progress;
const Festival=typeof module==='object'?require('./festival.js'):root.Festival;
const profiles=typeof module==='object'?require('./riot-data').pool:CHAMPS;
const models={session:Festival,guest:Guests,carry:Carries,legend:Legends,special:Special,defender:Defenders};
const driver=u=>u.model==='expansion'?(/Tank/.test(u.role)?ExpansionTanks:ExpansionCasts):models[u.model];
const Front=typeof module==='object'?require('./front.js'):root.Front;
const H = typeof module==='object' ? require('./hex.js') : root.Hex;
const scheduleEve=typeof module==='object'?require('./eve.js'):root.EveSchedule;
// Stateless draws: dropping an unused secondary target never changes the next shot.
function uniform(seed,actor,group){
  let x=(seed^Math.imul(0x9e3779b1,actor+1)^Math.imul(0x6d2b79f5,group))>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function rollDamage(expected,p,mult,draw){
  return expected*(draw<p?mult:1)/(1+p*(mult-1));
}
const T=30, STEP=10, D=H.distance;
const tile=u=>({c:u.c,r:u.r});
const xy=u=>[u.c+(u.r%2)*0.5,u.r*Math.sqrt(.75)];
// Nearest unoccupied hex in the continuation of the source -> victim ray.
// Pure distance from the attacker ties up to three cells and biased v3 left.
function behind(source,target,pool){
  const [sx,sy]=xy(source),[tx,ty]=xy(target);
  function score(p){
    const [x,y]=xy(p);
    return (x-tx)*(tx-sx)+(y-ty)*(ty-sy);
  }
  return H.neighbors(target).filter(p=>!pool.some(x=>!D(x,p)))
    .sort((a,b)=>score(b)-score(a)||a.c-b.c)[0];
}
function splash(u,main,pool){
  const near=pool.filter(p=>p!==main && p.team!==u.team).sort((a,b)=>D(a,main)-D(b,main)||D(u,a)-D(u,b));
  const id=u.id;
  if(id==='evelynn'){
    const [x,y]=xy(u),[tx,ty]=xy(main);
    return near.filter(p=>{
      const [px,py]=xy(p);
      const dx=px-tx+(tx-x)*100/215,dy=py-ty+(ty-y)*100/215;
      const len=Math.hypot(dx,dy);
      return len<=1.5 && dx*(tx-x)+dy*(ty-y)>=Math.cos(100*Math.PI/180)*len;
    });
  }
  if(id==='mel')return near.sort((a,b)=>D(u,a)-D(u,b));
  if(id==='vladimir')return near.sort((a,b)=>D(u,a)-D(u,b));
  return near.filter(p=>D(main,p)<=2);
}
function makeUnits(start,traces,stage,live){
  return start.map((u,i)=>{
    const ref=live?null:traces.stages?.[stage]?.[u.en]??traces.units[u.en];
    const bonus=live?{hp:0,armor:0,mr:0}:u.bonus;
    const trace=ref?.range>1?Aim.profile(ref,u.en,stage):ref,max=u.hp+bonus.hp;
    if(trace && (trace.stars!==u.star||trace.range!==u.range))throw Error('資料版本不符 '+u.id);
    return {...u,i,trace,flightIndex:0,blues:0,hp:max,max,shield:0,shieldEnd:0,armor:u.armor+bonus.armor,mr:u.mr+bonus.mr,
      stepUntil:0,stun:0,clock:0,cursor:0,castCount:0,next:u.dummy?0:Math.ceil(T*.4/u.as),
      target:null,contact:false,
      dealt:0,taken:0,kills:0,steps:0,dead:null,path:[],pierceAt:trace?.pierceAt??Infinity};
  });
}
function fight(start,traces,{side="A",policy='en',stage=4,seed=19,critSeed=1,record=true,preview=false,teams:inputTeams=[]}={}){
  if(!['A','B'].includes(side))throw Error('True Damage 唱片面必須為 A 或 B');
  if(traces.tps!==T)throw Error('時間刻度不符');
  if(![2,3,4,5].includes(stage)&&!(stage===6&&start[0]?.live))throw Error('階段資料不存在');
  // The interactive board always uses the same live rules, including for
  // the unchanged screenshot. Historical calibration scripts keep their traces.
  const live=!!start[0].live,Team=live?Synergy:FixedTeam,Gear=live?Equipment:FixedGear;
  const units=makeUnits(start,traces,stage,live),queue=[],events=[],frames=[];
  // Historical non-interactive trace replays retain their original clock.
  const limit=Math.min(live?OT.end:60*T,Math.floor(traces.seconds*T));
  const teams=live?Progress.prepare(units,inputTeams,side):[],session=[],pool=Object.values(profiles);
  const rewards=[{totals:{},log:[]},{totals:{},log:[]}];
  const active=live?Team.prepare(units,stage,teams):traces.active;
  let t=0,winner=null,ctx,ot=null;
  const ccTicks=n=>OT.ccTicks(ot,n);
  const evt=(type,u,v,extra={})=>{
    if(live&&type==='stun')Artifacts.onStun(ctx,u,v);
    if(record)events.push({t,type,a:u.i,b:v?.i??-1,...extra});
  };
  function reward(u,kind,n,note=''){
    if(!u||!Number.isFinite(n)||!n)return;
    const r=rewards[u.team];
    r.totals[kind]=(r.totals[kind]||0)+n;
    if(kind==='gold')for(const other of units)if(other.team===u.team)other.bankGold+=n;
    if(record)r.log.push({t:Math.min(t,limit),i:u.i,kind,n,note});
  }
  const flutes=live?Temporary.start({t,units,seed,uniform,reward,evt}):[];
  if(live)Supports.apply(units);
  const expanded=live&&units.some(u=>u.model==='expansion');
  if(expanded)for(const team of [0,1]){
    const strongest=new Map();
    for(const u of units.filter(p=>p.team===team&&p.model==='expansion').sort((a,b)=>
      b.items.length-a.items.length||b.star-a.star||a.i-b.i)){
      if(!strongest.has(u.en))strongest.set(u.en,u);
      u.strongest=strongest.get(u.en)===u;
    }
    for(const u of units)if(u.team===team&&u.en==='Tibbers')u.strongestAnnie=strongest.get('Annie');
  }
  // Equal tiers use a reproducible draw, not an alphabetical champion priority.

  for(const u of units){
    u.policy=policy;u.tie=uniform(seed,u.i,0x71e9);u.reason='';u.taunt=null;
    // Sharing a single ranking made the entire team focus the same tank.
    // Separate per-attacker ties from the contested-cell lottery.
    u.order=units.map(v=>uniform(seed,u.i,0x2000+v.i));
    if(live){
      u.canSpellCrit=false;u.shields=new Map();u.autoGroup=200000;
      if(u.star===3&&u.cost>=4){
        u.max+=u.cost===4?1000:5000;
        if(u.cost>=5&&!/_(Time|Ammo|Manaless)$/.test(u.role))u.manaRegen=25;
      }
      Gear.init(u);Team.init(u,active);
      if(/Fighter/.test(u.role))u.speedFactor+=[0,0,.05,.10,.20,.30,.30][stage];
      u.ap=1+(u.ap-1)*u.apFactor;
      u.adFactor=1+(u.adFactor-1)*u.deathbladeFactor;
      u.critMult+=Math.max(0,u.critChance-1)*.5;
      u.critChance=Math.min(1,u.critChance);u.hp=u.max;
      if(!u.dummy){
        if(u.ability)driver(u).init(u);
        else {Front.init(u);Combatants.init(u)}
        if(!u.front&&!u.combat)throw Error('缺少技能模組 '+u.en);
      }
      Emblems.update({t:0},u);
      Progress.settleStats(u);
    }else{
      Team.init(u,active);Gear.init(u);Front.init(u);Smeech.init(u);
    }
    u.healed=0;u.absorbed=0;u.itemDamage=0;u.traitDamage=0;u.castIndex=0;
    u.rolls=new Set();u.crits=0;u.autos=0;
    if(!live&&((critSeed!==null && u.id==='evelynn') || u.id==='qiyana')){
      const original=u.trace;
      u.pauses=[];
      const wall=frame=>frame+u.pauses.reduce((elapsed,p)=>frame>=p.start?elapsed+p.wait:elapsed,0);
      // Ring colour uses its own draw, independent of crit outcomes. A gold
      // roll also takes one of these effects; out-of-combat gold is ignored.
      const ring=epoch=>['Red','Green','Blue'][Math.floor(3*uniform(seed,u.i,0xabc000+epoch))];
      u.schedule=u.id==='qiyana'?()=>scheduleQ(original,wall,ring):
        ()=>scheduleEve(original,id=>uniform(critSeed,u.i,id)<original.critChance,wall);
      u.trace=u.schedule();
    }
  }
  const classic={time:0};
  const hp=(u,n)=>{
    if(u.hp<=0)return;
    const amount=Math.max(0,Math.min(u.max-u.hp,Gear.heal(ctx,u,n*(u.incomingHealFactor??1)*(ot?.recovery??1))));
    u.hp+=amount;u.healed+=amount;
  };
  const maxMana=u=>live?Team.maxMana(u,t):u.maxMana*(u.kda?(t<240?.92:.92*.92):1);
  const captivate=(enemy,seconds)=>{
    if(live)return Team.captivate(ctx,enemy,seconds);
    if(enemy.team===1)enemy.captivatedUntil=Math.max(enemy.captivatedUntil,t+Math.ceil(seconds*T));
  };
  function cast(u,v){
    u.castCount++;evt('cast',u,v);
    Team.cast(ctx,u);Gear.cast(ctx,u);
    if(live){Artifacts.cast(ctx,u);Progress.cast(ctx,u)}
    if(!live&&u.id==='smeech')u.guardAt=t+7;
    if(!live&&u.id==='aurora'){u.blinkAt=t;u.aim=v;u.home=null;u.mark=null}
    if(live&&u.en==='Lucian'){
      const {to,why,choices}=Aim.lucianDash(ctx,u,v);
      if(to){
        u.combat.lastDash={from:tile(u),to};
        move(u,to,true,{duration:4,why,choices});
        u.path=[];u.contact=true;
      }else{
        u.combat.lastDash=null;
        evt('dashBlocked',u,v,{why});
      }
    }else if(!live&&u.id==='lucian'){
      // Original fixed-board trace replay only.
      const cell=H.neighbors(u).filter(p=>D(p,v)<=u.range&&!ctx.alive.some(a=>!D(a,p)))
        .sort((a,b)=>D(b,v)-D(a,v)||a.r-b.r||a.c-b.c)[0];
      if(cell){move(u,cell,true);u.stepUntil=t;u.move.duration=4}
    }
    if(!live&&u.id==='qiyana'){
      const color=u.trace.colours[u.castIndex-1];
      u.green=color==='Green';
      u.waveUntil=t+34;
      const primary=u.trace.hits[u.cursor],echo=u.trace.hits[u.cursor+1];
      if(primary?.[4]==='spell'){
        u.cursor+=echo?.[1]===1?2:1;
        Aim.castWave(ctx,u,v,primary,echo?.[1]===1?echo:null,color);
      }
    }
  }
  function move(u,cell,jump=true,dash=null){
    const pace=live&&u.en==='Nunu'?u.combat.stepTicks:live&&u.en==='Ahri'&&u.combat.flow?7:STEP;
    // Ordinary steps use the existing 300-unit reference. Nunu applies
    // overtime inside the ball's own movement-speed cap. Dashes stay fixed.
    const bonus=u.en==='Nunu'?0:ot?.move??0;
    const speed=live?(u.gear.relicMoveSpeed||0)+((u.emblemMoveSpeed||0)+bonus)*(u.gear.indomitable?.2:1):0;
    const origin=tile(u),duration=dash?dash.duration:jump?6:speed?Math.ceil(pace*300/(300+speed)):pace;
    u.move={start:t,origin,duration,jump:jump&&!dash};u.stepUntil=t+duration;
    if(dash)u.move.dash=true;
    u.c=cell.c;u.r=cell.r;u.steps+=jump?0:1;u.contact=false;
    evt(jump?'jump':'move',u,u.target,{origin,to:tile(u),...(dash?{dash:true,...dash}:{})});
  }
  function decay(u,key,n){
    const layer=u.shields.get(key);
    if(!layer)return;
    const minus=Math.min(n,layer.value);
    layer.value-=minus;u.shield=Math.max(0,u.shield-minus);
    if(layer.value<=0)u.shields.delete(key);
  }
  function guard(u,v,s=4,key='skill'){
    if(!live){u.shield=v;u.shieldEnd=t+s*T;return}
    v*=(u.incomingShieldFactor??1)*(ot?.recovery??1);
    if(u.gear?.forbidden)v=Relics.shield(u,v);
    u.shieldReceived=(u.shieldReceived||0)+v;
    decay(u,key,Infinity);
    u.shields.set(key,{value:v,end:t+Math.round(s*T)});
    u.shield+=v;
    if(u.en==='KSante'&&key==='skill')evt('shield',u,u,{value:v,seconds:s});
  }
  function absorb(u,n){
    if(!live){u.shield-=n;return}
    if(!n)return;
    for(const [key,layer] of [...u.shields].sort((a,b)=>a[1].end-b[1].end)){
      const minus=Math.min(n,layer.value);
      decay(u,key,minus);n-=minus;
      if(n<=0)break;
    }
  }
  const unstoppable=u=>live&&(ot?.immune||u.en==='BaronNashor'||u.en==='Sona'||Gear.unstoppable(ctx,u));
  function resist(v,type){
    const n=Team.resist(ctx,v,type==='magic'?v.mr:v.armor);
    return Gear.resist(ctx,null,v,n,type);
  }
  function pickAttack(u,v){
    if(!u.gear.fishbones||u.taunt?.until>t)return v;
    const p=Artifacts.pick(ctx,u,v);
    if(p!==v)evt('gear',u,p,{why:'惡鯊火箭 · 普攻轉向 '+p.name});
    return p;
  }
  function launch(u,id,target=u.target){
    // Simulated basic launches bypass attack() and have no mana or on-hit credit.
    if(live&&u.gear.titan)Gear.titan(ctx,u);
    Artifacts.onAttack(ctx,u,target,false,id,0);
  }
  function attack(u,id,eff=1,target=u.target){
    const crit=critSeed===null?u.critChance:uniform(critSeed,u.i,id)<u.critChance;
    Gear.onAttack(ctx,u,target,crit);
    Artifacts.onAttack(ctx,u,target,crit,id,eff);
    return Gear.manaBonus(u,crit);
  }
  function ascend(u){
    if(!u||u.hp<=0||u.displayStar===4)return;
    const old=u.star;u.displayStar=4;
    const added=Math.max(0,u.life[0]*4.68-u.life[old-1]);
    u.max+=added;u.hp+=added;
    u.ad=u.fourth?.AutoAttackDamage??u.damage[0]*3;
    if(u.ability){
      u.ability=Object.fromEntries(Object.entries(u.ability).map(([key,arr])=>{
        const a=arr.slice();a[old-1]=u.fourth?.[key]??arr[2];return [key,a];
      }));
    }
    evt('trait',u,u,{why:'K/DA · 升至四星'});
  }
  function summon(owner,spec){
    if(!owner)return null;
    const origin=Number.isInteger(spec.c)&&Number.isInteger(spec.r)?spec:owner;
    const available=Array.from({length:56},(_,j)=>({r:Math.floor(j/7),c:j%7})).filter(p=>
      (!(spec.openingKey||spec.clone)||Math.floor(p.r/4)===owner.team)&&
      !units.some(q=>q.hp>0&&!D(q,p))).sort((p,q)=>D(p,origin)-D(q,origin)||D(p,owner)-D(q,owner));
    if(!available.length)return null;
    const i=units.length,cell=spec.openingKey?
      Opening.choose(available,owner.team,teams[owner.team],spec.openingKey,spec.openingIndex):available[0];
    const raw={ad:0,as:.75,range:1,mr:30,armor:30,...spec,...cell,id:'summon'+i,en:'Summon',team:owner.team,
      summoned:true,isSummon:true,owner,role:'AttackFighter',star:1,live:true,items:[],maxMana:0,mana:0,nativeTags:[],tags:[],activeTags:[]};
    const u=makeUnits([raw],traces,stage,true)[0];
    if(spec.clone){
      u.items=[...(spec.items||[])];u.en='Rakan';u.role=spec.role||owner.role;
      u.star=owner.star;u.maxMana=spec.maxMana??owner.maxMana;u.mana=spec.mana??0;
    }
    Object.assign(u,{i,stage,tie:uniform(seed,i,0x71e9),policy,order:[],shields:new Map(),synergies:active[owner.team],
      gearHiddenUntil:0,settings:teams[owner.team],rolls:new Set(),critChance:0,canSpellCrit:false,
      autoGroup:200000,assists:0,damagers:new Set(),autos:0,crits:0,healed:0,absorbed:0,traitDamage:0,itemDamage:0,
      bgDefense:15,bankGold:0,reason:'召喚',next:Math.max(1,t)+12,expires:spec.lifetime?t+Math.round(T*spec.lifetime):Infinity});
    if(spec.clone)u.critChance=.25;
    Gear.init(u);
    if(ot)OT.apply(u,ot);
    if(spec.clone){
      u.max=u.hp=spec.hp;
      u.ap=1+(u.ap-1)*u.apFactor;
      u.adFactor=1+(u.adFactor-1)*u.deathbladeFactor;
      u.critMult+=.5*Math.max(0,u.critChance-1);u.critChance=Math.min(1,u.critChance);
      Radiant.start({guard,evt,t,alive:ctx.alive},u);
    }
    for(const other of units){other.order[i]=uniform(seed,other.i,0x2000+i);u.order.push(uniform(seed,i,0x2000+other.i))}
    u.order.push(0);
    units.push(u);ctx.alive.push(u);
    evt('trait',owner,u,{why:'召喚 '+u.name});return u;
  }
  function summonAct(u,v){
    if(t<u.stun||t<u.stepUntil||u.hp<=0||!v||v.hp<=0||v.untargetable||D(u,v)>u.range)return;
    if(u.actSummon)return u.actSummon(ctx,u,v);
    if(t<u.next)return;
    u.next=t+Math.ceil(T/OT.speed(u,.1));u.autos++;
    if(!Team.summonAttack(ctx,u,v))ctx.hit(u,v,u.ad*u.adFactor,'physical','attack',0,1,u.autos);
    if(u.maxShots&&u.autos>=u.maxShots)u.expires=t+1;
  }
  const noItems=Object.freeze([]);
  function snapshot(){
    if(!record&&!preview)return;
    const frame=units.map(u=>({c:u.c,r:u.r,range:u.range,hp:u.hp,max:u.max,shield:u.shield,damage:u.dealt,healed:u.healed,absorbed:u.absorbed,
      star:u.displayStar||u.star,mana:live||u.front||u.sm?u.mana:null,cap:maxMana(u),captivated:u.captivatedUntil>t||u.samiraMark>t,burn:u.gear.burn?.until>=t,
      taunted:u.taunt?.until>t&&u.taunt.from.hp>0,ad:u.adFactor,ap:u.ap,speed:u.speedFactor,amp:u.amp,
      itemDamage:u.itemDamage,traitDamage:u.traitDamage,steps:u.steps,
      titan:u.gear.titan?u.gear.titanStacks:null,jaxHaste:u.combat?.jaxHaste??0,fox:u.combat?.fox??0,flow:!!u.combat?.flow,
      discs:u.discStacks?[...u.discStacks.values()].reduce((n,stack)=>n+stack.length,0):0,
      attackSpeed:live?OT.speed(u):Math.max(.05,Math.min(5,u.as*u.speedFactor)),
      items:u.items||noItems,tempItems:u.tempItems||noItems,nashor:u.gear.nashor||0,
      critChance:u.critChance,canSpellCrit:!!u.canSpellCrit,
      target:u.target?.hp>0?u.target.i:-1,hidden:u.untargetable,stun:u.stun>t,stepsLeft:u.path,move:u.move,
      kills:u.kills,casts:u.castCount,taken:u.taken,locked:u.contact,
      reason:u.reason==='卡桑帝嘲諷'&&!(u.taunt?.until>t&&u.taunt.from.hp>0)?'原目標仍在射程內':u.reason,
      crits:u.crits,rolls:u.rolls.size}));
    frames.push(frame);
  }
  for(const u of units)if(live){
    Artifacts.start({alive:units,t:0,D,evt},u);
    Radiant.start({guard,evt,t:0,alive:units},u);
    Team.start({guard,evt,reward,t:0},u);
  }else if(u.kda)guard(u,.12*u.max,8);
  if(live){
    // Only pre-placeable units belong in frame 0. Keep other start-of-combat
    // effects on the first live tick, with the original actor and tie order.
    ctx={t:0,units,alive:units.slice(),teams,stage,seed,critSeed,uniform,D,summon,evt,guard};
    Supports.setup(ctx);
    Team.opening(ctx);
    if(expanded)ExpansionCasts.setup(ctx);
  }
  snapshot();
  if(preview)return {units,active,opening:frames[0]};
  for(t=1;t<=limit;t++){
    const alive=units.filter(u=>u.hp>0), pending=[];
    if(live&&t>=OT.start&&t%T===0){
      ot=OT.at(t);
      for(const u of alive)if(u.ot!==ot)OT.apply(u,ot);
    }
    ctx={t,alive,units,teams,session,pool,reward,ascend,summon,collecting:true,pickAttack,launch,hp,guard,hit,evt,move,cast,D,maxMana,captivate,classic,side,queue,bg:[false,false],
      seed,critSeed,uniform,stage,decay,unstoppable,ccTicks,ot,resist,attack:live?attack:null,
      ignite:(u,v,seconds)=>Equipment.ignite(ctx,u,v,seconds)};
    if(live&&t===1){
      for(const p of alive)if(p.bodyguard)ctx.bg[p.team]=true;
      Team.setup(ctx);Progress.setup(ctx);
    }
    if(expanded)ExpansionCasts.state?.(ctx);
    if(flutes.length)Temporary.tick(ctx,flutes);
    if(live)Progress.tick(ctx);
    for(const u of alive)if(u.bodyguard)ctx.bg[u.team]=true;
    for(const u of alive){
      if(u.summoned&&t>=u.expires){u.hp=0;u.dead=t;continue}
      u.shrouded=u.id==='evelynn' && t<15*T && alive.filter(x=>x.team===u.team).length>=4;
      const blink=t-u.blinkAt;
      u.untargetable=u.shrouded||u.gearHiddenUntil>t||u.combat?.shadowUntil>t||(blink>=14&&blink<17)||(blink>=50&&blink<54);
      if(u.guardAt===t)guard(u,325*u.ap,3);
      if(live){for(const [key,layer] of u.shields)if(t>=layer.end)decay(u,key,Infinity)}
      else if(u.shieldEnd<=t)u.shield=0;
      if(u.move && u.move.start+u.move.duration<=t)u.move=null;
      if(u.id==='jhin' && u.clock>=u.pierceAt)u.range=20;
    }
    for(const u of alive){
      Gear.tick(ctx,u);
      if(u.gearHiddenUntil>t){u.untargetable=true;u.captivatedUntil=0}
    }
    Team.state(ctx,Gear);
    for(const u of alive){
      if(live)Emblems.update(ctx,u);
      if(u.summoned||u.dummy)continue;
      if(u.front)Front.tick(ctx,u);
      else if(live)(driver(u)||Combatants).tick(ctx,u);
      if(live){
        if(u.gear.mittens)u.slowUntil=0;
        if((u.slowUntil>t)!==!!u.slowed){
          u.slowed=u.slowUntil>t;u.speedFactor+=u.slowed?-.2:.2;
        }
        if(u.gear.silvermere)u.speedFactor=.5/u.as;
      }
    }
    for(let i=alive.length-1;i>=0;i--)if(alive[i].hp<=0)alive.splice(i,1);
    for(const u of alive)if(u.sm)Smeech.tick(ctx,u);
    for(const u of alive)if(!live&&u.blinkAt){
      const dt=t-u.blinkAt;
      if(dt===15)u.home=Aim.blink(ctx,u,u.aim);
      if(dt===21){
        const pool=alive.filter(p=>p.team!==u.team && !(p.gearHiddenUntil>t));
        const aim=pool.includes(u.aim)?u.aim:pool[0];
        u.mark=aim?Aim.beam(u,aim,pool):[];
      }
      if(dt===33){
        const ref=u.trace,main=ref.beamMain,other=ref.beamOther;
        for(const [index,p] of (u.mark||[]).entries()){
          const h=index<2?main:other;
          hit(u,p,h[2]*2,'magic','spell',h[5],h[6],50000+u.castCount*20+index);
        }
      }
      if(dt===53)Aim.back(ctx,u,u.home);
    }
    function decide(u){
      const force=u.taunt && u.taunt.until>t && u.taunt.from;
      if(force && force.hp>0 && !force.untargetable && D(u,force)<=u.range)
        return {target:force,path:[],why:'卡桑帝嘲諷'};
      const result=H.choose(u,alive,u.target,u.contact), v=result.target;
      if(live&&u.en==='Nunu')return Festival.route(ctx,u,result);
      if(!v)return {...result,why:'沒有可達目標'};
      if(v===u.target && u.contact && result.path.length===1)return {...result,why:'追擊一格'};
      if(v===u.target)return {...result,why:u.reason};
      if(!record)return result;
      const d=D(u,v);
      const ties=alive.filter(p=>p!==v&&p.team!==u.team&&!p.untargetable&&D(u,p)===d&&H.route(u,p,alive));
      const byRole=ties.some(p=>H.rank(p,policy)>H.rank(v,policy));
      const byDraw=ties.some(p=>H.rank(p,policy)===H.rank(v,policy));
      const basis=byRole?'等距，'+H.title(v)+'優先':byDraw?'同級等距，固定抽籤':'最近可達';
      const why=(t===1&&u.range>1?'開場先鎖 · ':u.contact&&u.target?.hp>0?'射程內換敵 · ':'')+basis+' · '+d+' 格';
      return {...result,why,ties:ties.map(p=>p.i)};
    }
    // All ranged units acquire on the unmodified opening board (Riot 15.4).
    // A jump is a skill and does not consume a walking step.
    const plans=new Map();
    if(t===1){
      for(const u of alive)if(!u.dummy&&u.range>1)plans.set(u,decide(u));
      for(const e of alive.filter(u=>u.id==='evelynn')){
        const v=alive.filter(u=>u.team!==e.team&&!u.untargetable).sort((a,b)=>H.compare(e,a,b))[0];
        const cell=v && behind(e,v,alive);
        if(cell){e.target=v;e.reason='開場技能跳躍';move(e,cell,true);e.clock=e.stepUntil-1}
      }
    }
    // Plan on a single snapshot, then resolve competing reservations.
    for(const u of alive)if(!u.dummy&&u.stepUntil<=t && u.stun<=t && !(u.blinkAt&&t-u.blinkAt<62) && !(u.combat?.busyUntil>t||u.front?.busyUntil>t||u.sm?.busyUntil>t||u.waveUntil>t) && !plans.has(u))plans.set(u,decide(u));
    const reserved=new Set(alive.map(u=>u.r*7+u.c));
    const order=[...plans.keys()].sort((a,b)=>((a.team+t)%2)-((b.team+t)%2)||a.tie-b.tie);
    for(const u of order){
      if(u.stepUntil>t||u.stun>t)continue;
      const {target,path,why,ties}=plans.get(u);
      if(target!==u.target || why!==u.reason)evt('focus',u,target,{why,ties});
      u.reason=why;
      u.target=target;u.path=path||[];u.contact=!!target&&!path.length;
      if(path?.length){
        if(live&&u.en==='Gwen'&&Legends.dash(ctx,u,target,path,reserved))continue;
        const n=path[0].r*7+path[0].c;
        if(reserved.has(n)){evt('wait',u,target,{to:path[0]});continue}
        reserved.add(n);move(u,path[0],false);u.path=path.slice(1);
      }
    }
    function hit(u,v,raw,type='magic',kind='spell',p=0,mult=1,group=null,launch=null,meta=null){
      if(!v||v.hp<=0||v.gearHiddenUntil>t||v.team===u.team||raw<=0)return;
      const eff=typeof meta==='number'?meta:meta?.onHit??(kind==='attack'?1:0),shotId=meta?.shot??group;
      if(live){
        if(u.trickshot&&!meta?.skipRicochet&&!['Samira','TwistedFate'].includes(u.en))Team.ricochet(ctx,u,v,raw,type,kind);
        p=kind==='attack'||(kind==='spell'&&u.canSpellCrit)?u.critChance:0;
        mult=u.critMult;
        if(p&&group==null)group=++u.autoGroup;
        if(u.gear.badgeRenegade&&critSeed!==null)mult+=uniform(critSeed,u.i,group+0x600000)<.5?.2:-.2;
      }
      if(!u.trace && p>0)raw*=1+p*(mult-1);
      let critical=false;
      if(p>0 && critSeed!==null){
        const draw=uniform(critSeed,u.i,group);
        critical=draw<p;
        raw=rollDamage(raw,p,mult,draw);
        if(!u.rolls.has(group)){
          u.rolls.add(group);
          if(critical)u.crits++;
          evt('roll',u,v,{critical,p,mult,group,kind,draw});
        }
      }
      if(eff>0&&u.emblemTrue)hit(u,v,u.emblemTrue*eff,'true','item');
      if(live&&eff>0&&u.gear.badgeFrontman)Emblems.extra(ctx,u,v,kind,eff,shotId);
      if(expanded){
        if(eff>0&&kind!=='item'&&kind!=='trait')ExpansionCasts.contact?.(ctx,u,v,eff);
        raw=ExpansionCasts.out?.(ctx,u,v,raw,kind)??raw;
      }
      if(kind!=='item')raw=Team.out(ctx,u,v,raw,kind);
      if(u.weakenUntil>t&&kind!=='item')raw*=1-.1/u.amp;
      raw=Gear.out(ctx,u,v,raw,type,kind);
      let n=raw;
      if(type!=='true'){
        let resist=Team.resist(ctx,v,type==='magic'?v.mr:v.armor);
        resist=Gear.resist(ctx,u,v,resist,type,kind);
        if(u.en==='Yone'&&u.heartsteelBias&&kind==='spell')resist*=.70;
        if(u.en==='Zeri'&&kind==='spell'&&type==='physical')resist*=.65;
        if(type==='magic'&&u.id==='evelynn')resist*=u.displayStar===4?1-(u.fourth?.MRPercentIgnore??.35):.65;
        n=raw*100/(100+resist);
        if(v.shrouded)n*=.5;
        n=Team.incoming(ctx,v,n,kind);
        n=Gear.reduce(ctx,v,n,type,kind);
        n=Front.reduce(ctx,v,n,type);
        if(live){
          if(v.role.includes('Assassin')&&v.target!==u)n*=.85;
          if(v.combat?.durabilityUntil>t)n*=1-v.combat.durability;
          if(v.vulnerableUntil>t)n*=1.08;
          if(v.platinum)n*=.85;
          n=Legends.reduce(ctx,v,n);
          if(expanded)n=ExpansionTanks.reduce?.(ctx,v,n,type,kind)??n;
        }
      }
      // Scale final damage once at impact, before links and True Damage
      // split it. Deferred losses and copies of this packet keep that amount.
      if(ot)n*=ot.mult;
      if(n>0){
        const link=live&&Team.redirect(ctx,v,n);
        if(link){
          pending.push({u,v:link.to,n:link.amount,raw:link.amount,type,kind:'redirect',critical:false,group:null,eff:0});
          n-=link.amount;
        }
        pending.push({u,v,n,raw,type,kind,critical,group,launch,eff,shotId});
        if(u.td&&((u.tdSide??side)==='A'||u.tdBonus===.99)&&type!=='true'&&kind!=='item'&&kind!=='trait'){
          const bonus=n*(u.tdBonus??.18);
          pending.push({u,v,n:bonus,raw:bonus,type:'true',kind:'trait',critical:false,group:null});
        }
      }
      return critSeed===null?null:critical;
    }
    // Reference event clocks pause while a unit walks, has no target or is stunned.
    for(const u of alive){
      const v=u.target;
      if(live){
        if(u.dummy)continue;
        if(u.summoned)summonAct(u,v);
        else (u.front?Front:driver(u)||Combatants).act(ctx,u,v);
        continue;
      }
      if((u.blinkAt&&t-u.blinkAt<62)||u.waveUntil>t){u.clock++;continue}
      if(u.sm){Smeech.act(ctx,u,v);continue}
      if(t<u.stun||t<u.stepUntil||!v||D(u,v)>u.range||v.untargetable)continue;
      if(u.schedule&&(u.clock<480 || u.id==='qiyana')){
        const delay=t-1-u.clock-u.pauses.reduce((n,p)=>n+p.wait,0);
        if(delay>0){u.pauses.push({start:u.clock,wait:delay});u.trace=u.schedule()}
      }
      const ref=u.trace;
      if(!ref){Front.act(ctx,u,v);u.clock++;continue}
      if(u.clock>=ref.casts[u.castIndex]){
        u.castIndex++;cast(u,v);
      }
      Aim.launch(ctx,u,v);
      let secondary;
      while(u.cursor<ref.hits.length&&ref.hits[u.cursor][0]<=u.clock){
        const [frame,slot,damage,type,kind,p,mult,group]=ref.hits[u.cursor++];
        const base=type==='true'?1:u.id==='evelynn'&&type==='magic'?1.65:2;
        if(u.id==='vladimir'&&kind==='spell'&&u.castCount%5===0){
          if(!slot)for(const x of alive)if(x.team!==u.team)
            hit(u,x,damage*base*Math.max(.01,1-.10*D(x,v)),type,kind,p,mult,group);
          continue;
        }
        if(slot&&!secondary)secondary=splash(u,v,alive.filter(a=>a.gearHiddenUntil<=t));
        if(u.id==='qiyana'&&kind==='spell')throw Error('unpaired wave in timing schedule');
        let dest=slot?secondary[slot-1]:v;
        if(u.id==='vladimir'&&kind==='spell'){
          const foes=alive.filter(a=>a.team!==u.team&&a.gearHiddenUntil<=t)
            .sort((a,b)=>D(a,u)-D(b,u)||a.tie-b.tie);
          dest=foes[slot%foes.length];
        }
        hit(u,dest,damage*base,type,kind,p,mult,group);
      }
      u.clock++;
    }
    Aim.resolve(ctx);
    if(live){Artifacts.impacts(ctx,pending);ctx.collecting=false}
    // All health-dependent effects in a simultaneous packet read the same
    // pre-impact state. A just-processed victim must not see a different rate.
    for(const u of alive)u.beforeImpact=u.hp;
    // Resolve simultaneous attacks together; apportion overkill by contribution.
    for(const v of alive){
      const group=pending.filter(e=>e.v===v);
      if(!group.length)continue;
      const total=group.reduce((n,x)=>n+x.n,0), absorbed=Math.min(v.shield,total);
      const immediate=live&&v.gear.defiance?Relics.split(ctx,v,total-absorbed,group):total-absorbed;
      let lost=Gear.loss(v,immediate);
      const execution=live&&lost>0&&(Artifacts.execution(ctx,v,group)||
        (expanded&&ExpansionCasts.execution?.(ctx,v,group,v.hp-lost)));
      if(execution||live&&lost>0&&Team.execute(ctx,v,v.hp-lost))lost=v.hp;
      if(v.en==='Rell')lost=Math.min(lost,Legends.maxLoss(v));
      const scale=(lost+absorbed)/total;
      absorb(v,absorbed);v.absorbed+=absorbed;v.hp-=lost;v.taken+=lost+absorbed;
      for(const {u,n,raw,type,kind,critical,group:id,launch,eff,shotId} of group){
        if(v.summoned)Team.summonTaken(ctx,v,raw,n*lost/total,n*absorbed/total);
        if(v.hp>0&&v.front)Front.taken(ctx,v,raw,n*lost/total,n*absorbed/total);
        if(v.hp>0&&v.ability)driver(v).taken?.(ctx,v,raw,n*lost/total,n*absorbed/total);
        const value=n*scale;u.dealt+=value;
        if(live&&value>0)v.damagers.add(u);
        evt('hit',u,v,{value,dtype:type,kind,critical,group:id,launch,eff});
        if(!live&&u.id==='samira'&&critical)v.samiraMark=t+7*T;
        if(kind==='redirect')continue;
        if(kind==='trait')u.traitDamage+=value;
        else{
          if(kind==='item')u.itemDamage+=value;
          Team.proc(ctx,u,v,value,kind,critical);Gear.onDamage(ctx,u,v,value,type,kind,critical,id,eff,shotId);
          driver(u)?.onDamage?.(ctx,u,v,value,type,kind,critical,id);
          if(u.en==='Vi'&&u.edmUpgrade&&kind==='spell')u.drain+=value*u.ability.EDMUpgradeHealPercent[u.star-1];
          if(u.id==='qiyana'&&u.green&&kind==='spell')u.drain+=value*.20;
        }
      }
      if(v.en==='Rell')Legends.beforeDeath(ctx,v);
      if(v.hp<=0&&v.en==='Olaf')Defenders.beforeDeath(ctx,v);
      Gear.afterDamage(ctx,v);
      if(!v.hp){
        const finalHit=execution||group.reduce((x,y)=>x.n>=y.n?x:y),killer=finalHit.u;
        if(killer.en==='Lux'&&finalHit.kind==='spell')killer.mana+=8*(killer.manaFactor??1);
        v.dead=t;v.target=null;v.path=[];killer.kills++;evt('ko',killer,v);
        if(live){
          const excess=Math.max(0,immediate-lost);
          Relics.death(ctx,v);
          finalHit.total=total;
          if(!v.summoned)for(const p of v.damagers)if(p!==killer){
            p.assists++;
            if(p.model==='carry')Carries.onAssist?.(ctx,p,v);
          }
          Progress.ko(ctx,killer,v);
          Team.kill(ctx,killer,v);Artifacts.onKill(ctx,killer,v,excess);
          Legends.onKill(ctx,killer,v,excess);
          if(killer.model!=='legend')driver(killer)?.onKill?.(ctx,killer,v,excess,finalHit);
        }
      }
    }
    for(const u of alive)if(u.dead===t)Team.rose(ctx,u);
    for(const u of alive)if(u.hp>0&&u.drain){hp(u,u.drain);u.drain=0}
    snapshot();
    const sides=new Set(units.filter(u=>u.hp>0).map(u=>u.team));
    if(sides.size<2&&!(live&&t<limit&&queue[t+1]?.some(e=>e.voidBlast))){
      winner=sides.size?[...sides][0]:-1;break
    }
  }
  const timeout=live&&winner===null&&limit===OT.end;
  if(timeout)winner=-1;
  const outcome=timeout?'timeout':winner===-1?'mutual':winner===null?'cutoff':'victory';
  if(live){Team.finish(ctx,winner);Progress.finish(ctx,winner)}
  return {units,frames,events,winner,outcome,rewards,teams,ticks:Math.min(t,limit),tps:T,critSeed,seed,policy,side,stage,active};
}
fight.uniform=uniform;fight.rollDamage=rollDamage;
if(typeof module==='object'&&module.exports)module.exports=fight;
else root.runBattle=fight;
})(globalThis);
