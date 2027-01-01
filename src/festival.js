// Numerical combat adapters for six extra profiles. The two chronos available
// in set19champs.py (Seraphine, Sona) use the same 30 Hz clock. For the three
// Gu Feng units the December 23 official chess.json takes precedence over
// December 10 MetaTFT; damage timings without a chrono are estimates.
(function(root){
'use strict';
const OT=typeof module==='object'?require('./overtime'):root.Overtime;
const H=typeof module==='object'?require('./hex.js'):root.Hex;
const T=30,up=s=>Math.max(0,Math.ceil(T*s-.06));
const skills=Object.freeze({
  Sona:'不普攻且不受控場。每三秒向近敵發射音符並為友軍加盾。大招以音波分攤傷害、暈眩敵人並為全隊分配護盾。',
  Nunu:'推動迪斯可球繞過敵陣，碰撞造成魔法傷害。施法後移速、碰撞範圍和傷害都會增加。',
  SeraphineIndie:'連發三十枚音符。新星型態另發六枚，巨星型態再向每名敵人發出高音。',
  Wukong:'治療自己並向六個方向派出分身。分身攻擊沿途敵人、竊取雙防，回程時將雙防交給悟空。',
  LeeSin:'依序重擊、旋轉擊飛與出拳。每次施法延長連招，重複命中拳印時追加真實傷害。',
  Janna:'向最多三個近敵發射天龍。達到施法門檻後召喚全場風暴，持續四十五秒。'
});
const V=(u,key)=>(u.displayStar===4||u.star===4)&&u.fourth?.[key]!=null?u.fourth[key]:u.ability[key][Math.min(3,u.star)-1];
const cost=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
const alive=p=>p&&p.hp>0;
const enemy=(ctx,u,p)=>alive(p)&&p.team!==u.team&&!(p.gearHiddenUntil>ctx.t);
const tie=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
const nearby=(ctx,u,center=u,reach=Infinity)=>ctx.alive
  .filter(p=>enemy(ctx,u,p)&&ctx.D(p,center)<=reach)
  .sort((a,b)=>ctx.D(a,center)-ctx.D(b,center)||tie(a,b));
const speed=OT.speed;
const cell=p=>({c:p.c,r:p.r});
const tile=p=>p.r*7+p.c;
function later(ctx,u,dt,fn,flying=false){
  if(dt<=0){fn(ctx);return}
  (ctx.queue[ctx.t+dt]??=[]).push({release:now=>{if(flying||alive(u))fn(now)}});
}
function damage(ctx,u,v,n,type='magic',kind='spell',id=++u.combat.sequence,at=null,meta){
  if(!enemy(ctx,u,v)||(kind==='attack'&&v.untargetable))return;
  ctx.hit(u,v,n,type,kind,kind==='attack'||u.canSpellCrit?u.critChance:0,u.critMult,id,at,meta);
}
function fire(ctx,u,v,n,velocity,type='magic',kind='spell',id=++u.combat.sequence){
  if(!enemy(ctx,u,v))return;
  const at=ctx.t;
  later(ctx,u,up(215*ctx.D(u,v)/velocity),now=>damage(now,u,v,n,type,kind,id,at),true);
}
function stun(ctx,u,v,seconds){
  if(!enemy(ctx,u,v)||ctx.unstoppable?.(v))return;
  const base=up(seconds),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  v.stun=Math.max(v.stun||0,ctx.t+ticks);
  ctx.evt('stun',u,v,{value:ticks/T});
}
function init(u){
  if(!Object.hasOwn(skills,u.en))return;
  const caster=u.role.endsWith('Caster'),tank=u.role.endsWith('Tank');
  u.combat={busyUntil:0,manaUntil:0,ready:Infinity,sequence:10000,shots:0,casts:0,
    mpa:caster?7:tank?5:10,regen:caster?2:0,regenIndex:1,start:null,next:null,marks:new Map()};
  if(u.en==='Sona'){
    u.combat.cycle=0;
    if(u.heartsteelBias)u.combat.regen+=V(u,'HeartsteelManaRegen');
  }
  if(u.en==='Nunu')Object.assign(u.combat,{
    regen:V(u,'ManaRegen'),radius:1,lastHit:new Map(),recent:[],stepTicks:22
  });
}
function gain(ctx,u,n){
  const s=u.combat;
  if(!(n>0)||ctx.t<s.manaUntil||(ctx.t>s.ready&&u.mana>=cost(ctx,u)))return;
  u.mana+=n*(u.manaFactor??1);
  if(s.ready===Infinity&&u.mana>=cost(ctx,u))s.ready=ctx.t+1;
}
function taken(ctx,u,raw,lost,absorbed=0){
  if(u.en==='Wukong'&&alive(u))gain(ctx,u,Math.min(42.5,.01*raw+.03*(lost+absorbed)));
}
function lock(ctx,u,ticks){
  const s=u.combat;
  s.busyUntil=ctx.t+ticks;s.manaUntil=s.busyUntil-1;
  s.start=null;s.next=null;
}

function pulse(ctx,u){
  const s=u.combat,id=++s.sequence;
  // Sona._pulse emits LAUNCH. The damage is ON_HIT and ON_SPELL but never
  // IS_ATTACK; include static mana per attack without basic-attack procs.
  ctx.launch?.(u,id,u.target);
  const extra=5*(u.gear?.shojin||0)+2*(u.gear?.nashor||0);
  later(ctx,u,up(.3002),now=>{
    const kda=u.sonaBand==='KDA'||u.sonaBand==='K/DA';
    gain(now,u,V(u,'ManaPerPassiveTick')+extra-(kda?V(u,'KDA_ManaPerPassiveTickReduction'):0));
    const pool=nearby(now,u);
    for(let i=0;i<V(u,'PassiveNumEnemies')&&pool.length;i++){
      const p=pool[i%pool.length],at=now.t;
      later(now,u,up(.7495),land=>damage(land,u,p,V(u,'PassiveDamage')*u.ap,
        'magic','spell',++s.sequence,at,{onHit:1,shot:id}),true);
    }
  });
  later(ctx,u,up(.5063),now=>{
    // Lowest remaining HP fraction first. Exact in-game tie priority unknown.
    const friends=now.alive.filter(a=>alive(a)&&a.team===u.team)
      .sort((a,b)=>a.hp/a.max-b.hp/b.max||tie(a,b));
    for(const p of friends.slice(0,V(u,'PassiveNumAllies')))
      now.guard(p,V(u,'PassiveShield')*u.ap,V(u,'PassiveDuration'),'pulse'+u.i);
  });
}
function crescendo(ctx,u){
  const origin=cell(u),at=ctx.t;
  ctx.launch?.(u,++u.combat.sequence,u.target);
  u.combat.cycle=ctx.t-1+up(2.5983);
  later(ctx,u,up(1.2661),now=>{
    const all=now.alive.filter(alive);
    const enemies=all.filter(p=>p.team!==u.team).length;
    const allies=all.length-enemies;
    for(const p of all){
      const x=p.c-origin.c+.5*(p.r%2-origin.r%2);
      const distance=215*Math.hypot(x,(p.r-origin.r)*Math.sqrt(.75));
      const eta=at+up(1.3026+distance/2000);
      later(now,u,eta-now.t,end=>{
        if(!alive(p))return;
        if(p.team===u.team){
          end.guard(p,V(u,'ActiveShield')*u.ap/allies,V(u,'ActiveShieldDuration'),'crescendo'+u.i);
        }else{
          damage(end,u,p,V(u,'ActiveDamage')*u.ap/enemies,'magic','spell',++u.combat.sequence,at);
          stun(end,u,p,V(u,'ActiveStunDuration'));
        }
      },true);
    }
  });
}

// Roll on the legal grid, prioritising fresh contacts and discouraging a
// two-cell oscillation. Only Nunu replaces the default movement plan.
function route(ctx,u,defaultPlan){
  if(u.en!=='Nunu'||!u.combat)return defaultPlan;
  const s=u.combat,foes=nearby(ctx,u);
  if(!foes.length)return defaultPlan;
  const occupied=new Set(ctx.alive.filter(alive).map(tile));
  const targets=foes.filter(p=>!p.untargetable);
  const target=targets[0]||defaultPlan?.target||null;
  if(!target)return defaultPlan;
  const options=H.neighbors(u).filter(p=>!occupied.has(tile(p)));
  function score(p){
    const contacts=foes.filter(q=>ctx.D(p,q)<=s.radius);
    const fresh=contacts.filter(q=>(s.lastHit.get(q)??-Infinity)+T<=ctx.t+s.stepTicks);
    return 4*fresh.length+contacts.length-ctx.D(p,target)-3*Number(s.recent.includes(tile(p)));
  }
  options.sort((a,b)=>score(b)-score(a)||tile(a)-tile(b));
  return {target,path:options.slice(0,1),why:'迪斯可球 · 沿敵陣滾動'};
}
function roll(ctx,u){
  const s=u.combat;
  const ms=(300+s.casts*V(u,'MoveSpeed')+(ctx.ot?.move??0))*(u.gear?.silvermere?1-V(u,'SilvermereDawnMSPercentReduction'):1);
  s.stepTicks=up(215/Math.max(V(u,'MinMovementSpeed'),Math.min(V(u,'MaxMovementSpeed'),ms)));
  s.radius=1+s.casts*V(u,'SizeDamageIncrease');
  if(s.recent.at(-1)!==tile(u)){
    s.recent.push(tile(u));
    if(s.recent.length>5)s.recent.shift();
  }
  // Collision cooldown belongs to each enemy, not to the ball as a whole.
  for(const p of nearby(ctx,u,u,s.radius)){
    if((s.lastHit.get(p)??-Infinity)+up(V(u,'DamageCooldown'))>ctx.t)continue;
    s.lastHit.set(p,ctx.t);
    damage(ctx,u,p,V(u,'Damage')*s.radius*u.ap);
  }
}
// CD_Seraphine19_CastAnim and set19champs.py:Seraphine. The three forms
// share one cast. Higher tiers retain the full earlier note streams.
const noteClock={high:.269,begin:.2997,bonuses:[1.1739,2.0487],duration:2.1,period:.15};
function notes(ctx,u,v){
  const form=u.seraphineForm??1,clock=noteClock;
  const pairs=1+Math.round(clock.duration/clock.period);
  if(form===3)later(ctx,u,up(clock.high),now=>{
    for(const p of nearby(now,u))fire(now,u,p,V(u,'HighNoteDamageAP')*u.ap,1800);
  });
  for(let j=0;j<pairs*2;j++)later(ctx,u,up(clock.begin+clock.period*j/2),now=>{
    // Keep a launched missile on its own target. Only future releases
    // retarget a lost primary. Exact in-game retargeting remains uncertain.
    if(!enemy(now,u,v))v=nearby(now,u).find(p=>!p.untargetable);
    if(v)fire(now,u,v,V(u,'DamageAP')*u.ap/(pairs*2),1900);
  });
  if(form<2)return;
  const extra=V(u,'RisingStarExtraNotes'),second=Math.round(extra/2);
  for(const [i,dt] of clock.bonuses.entries())later(ctx,u,up(dt),now=>{
    // Re-evaluate the three nearest enemies at each bonus volley. With
    // fewer enemies, the upstream reference cycles through those remaining.
    const count=i===0?extra-second:second,near=nearby(now,u).slice(0,count);
    for(let j=0;j<count&&near.length;j++)
      fire(now,u,near[j%near.length],V(u,'ExtraNoteDamageAP')*u.ap,1900);
  });
}

function clones(ctx,u){
  const heal=V(u,'HealAP')*u.ap+V(u,'HealPercentHealth')*u.max;
  const first=V(u,'HealPercentInitial');
  ctx.hp(u,heal*first);
  const origin=cell(u),n=V(u,'NumClones'),step=Math.max(1,Math.floor(u.lock/4));
  let armor=0,mr=0;
  // Six spokes cross the two rings outbound and inbound. A boundary cell
  // belongs to only one spoke, so a pass cannot count one enemy twice.
  for(const [i,r] of [1,2,2,1].entries())later(ctx,u,(i+1)*step,now=>{
    for(const p of nearby(now,u,origin,r)){
      if(now.D(p,origin)!==r)continue;
      const x=p.c-origin.c+.5*(p.r%2-origin.r%2),y=(p.r-origin.r)*Math.sqrt(.75);
      const ray=Math.round(Math.atan2(y,x)*n/(Math.PI*2))*(Math.PI*2/n);
      if(Math.abs(x*Math.sin(ray)-y*Math.cos(ray))>.500001)continue;
      const a=Math.max(0,Math.min(p.armor,V(u,'ResistStealPerHit')));
      const m=Math.max(0,Math.min(p.mr,V(u,'ResistStealPerHit')));
      damage(now,u,p,V(u,'DamageAD')*u.adFactor,'physical');
      p.armor-=a;p.mr-=m;armor+=a;mr+=m;
    }
    if(i===3){
      u.armor+=armor;u.mr+=mr;
      now.hp(u,heal*(1-first));
      now.evt('trait',u,u,{why:'悟空 · 分身帶回雙防',armor,mr});
    }
  });
}
function combo(ctx,u,v){
  const s=u.combat,count=V(u,'BaseComboMoves')+(s.casts-1)*V(u,'ExtraMovesPerCast');
  const interval=Math.max(6,Math.round(u.lock/2));
  lock(ctx,u,count*interval+1);
  for(let i=0;i<count;i++)later(ctx,u,6+i*interval,now=>{
    if(!enemy(now,u,v)||v.untargetable||now.D(u,v)>1)
      v=nearby(now,u,u,1).find(p=>!p.untargetable);
    if(!v)return;
    const p=v,base=V(u,'SlamDamageAD')*u.adFactor+V(u,'SlamDamageAP')*u.ap;
    if(i%3===0){
      for(const q of nearby(now,u,p,V(u,'SlamHexRange')))
        damage(now,u,q,base*(p===q?1:V(u,'SlamAOEPercent')),'physical');
    }else if(i%3===1){
      stun(now,u,p,V(u,'SpinKnockupDuration'));
      const hits=V(u,'SpinDamageSplitOverNHits'),raw=base*V(u,'SpinDamagePercent')/hits;
      for(let j=0;j<hits;j++)later(now,u,j*3,end=>{
        for(const q of nearby(end,u,p,V(u,'SpinHexRange')))
          damage(end,u,q,raw*(p===q?1:V(u,'SpinAOEPercent')),'physical');
      });
    }else{
      const raw=base*V(u,'PunchDamagePercent'),num=(s.marks.get(p)||0)+1;
      damage(now,u,p,raw,'physical');
      if(num>=V(u,'PunchesForBonus')){
        damage(now,u,p,raw*V(u,'PunchBonusPercent'),'true','trait');
        s.marks.delete(p);
      }else s.marks.set(p,num);
    }
  });
}
function gale(ctx,u,v){
  const s=u.combat;
  later(ctx,u,9,now=>{
    for(const p of nearby(now,u,v,V(u,'MissileHexRange')).slice(0,V(u,'NumMissiles')))
      fire(now,u,p,V(u,'MissileDamageAP')*u.ap,1800);
  });
  if(s.storm||s.casts<V(u,'NumCastsForStorm'))return;
  s.storm=true;
  const period=V(u,'StormTickRate'),n=Math.round(V(u,'StormDuration')/period);
  const raw=V(u,'StormDamageAP')*u.ap/n;
  for(let i=1;i<=n;i++)later(ctx,u,up(i*period),now=>{
    for(const p of nearby(now,u))damage(now,u,p,raw);
  },true);
}
function cast(ctx,u,v){
  const s=u.combat;
  u.mana=Math.max(0,u.mana-cost(ctx,u));s.ready=Infinity;s.casts++;
  lock(ctx,u,u.lock);ctx.cast(u,v);
  switch(u.en){
    case 'Sona':crescendo(ctx,u);break;
    case 'Nunu':roll(ctx,u);break;
    case 'SeraphineIndie':notes(ctx,u,v);break;
    case 'Wukong':clones(ctx,u);break;
    case 'LeeSin':combo(ctx,u,v);break;
    case 'Janna':gale(ctx,u,v);break;
  }
}
function tick(ctx,u){
  const s=u.combat;
  if(!s||!alive(u))return;
  const time=ctx.t-1;
  if(time>=Math.ceil(s.regenIndex*7.5)){
    s.regenIndex++;
    gain(ctx,u,(s.regen+(u.manaRegen??0))*.25);
  }
  if(u.en==='Sona'){
    const phase=time-s.cycle;
    if(phase===1||phase>0&&phase%up(V(u,'PassiveCadence'))===0)pulse(ctx,u);
  }
  if(u.en==='Nunu')roll(ctx,u);
  if(u.mana>=cost(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
}
function act(ctx,u,v){
  const s=u.combat;
  if(!s||!alive(u)||s.busyUntil>ctx.t)return;
  if(u.en!=='Sona'&&ctx.t<u.stun)return;
  const special=u.en==='Nunu'||u.en==='Sona';
  if(!special&&(ctx.t<u.stepUntil||!enemy(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range))return;
  if(ctx.t>=s.ready&&u.mana>=cost(ctx,u)){cast(ctx,u,v);return}
  if(special)return;
  if(s.next===null){
    const period=Math.round(T/speed(u))/T;
    const windup=u.en==='SeraphineIndie'?up(.2682*(period>=1.6333?period/1.6333:Math.min(1,period/.6533))):
      Math.round(u.release/Math.max(1,speed(u)/u.as));
    s.start=ctx.t-1;s.next=s.start+Math.max(1,windup);
  }
  if(s.start++<Math.round(s.next))return;
  s.next+=T/speed(u);
  const p=ctx.pickAttack?.(u,v)??v,id=++s.shots;
  const bonus=ctx.attack?.(u,id,1,p)??0;
  if(u.projectile)fire(ctx,u,p,u.ad*u.adFactor,u.projectile,'physical','attack',id);
  else damage(ctx,u,p,u.ad*u.adFactor,'physical','attack',id);
  gain(ctx,u,s.mpa+bonus);
  if(u.mana>=cost(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
}
const Festival=Object.freeze({skills,init,tick,act,taken,route});
if(typeof module==='object'&&module.exports)module.exports=Festival;
else root.Festival=Festival;
})(globalThis);
