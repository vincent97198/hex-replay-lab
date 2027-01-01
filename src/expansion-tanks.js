// 30 Hz board adapter. Coefficients live in champs.json (Set 19 local
// chess.json and MetaTFT attributeCalcs, Tibbers from the 6179554 export).
(function(root){
'use strict';
const base=typeof module==='object'?require('./defenders'):root.Defenders;
const H=typeof module==='object'?require('./hex'):root.Hex;
const skills={
  Alistar:'依已損生命提高治療，最多加倍。重擊目標並擊飛、傷害其周圍三格的敵人。',
  Annie:'獲得四秒護盾。噴出扇形火焰，造成魔法傷害並灼燒、重創四秒。',
  Kobuko:'最強的柯布柯獲得相當於超流行熱度 75% 的額外生命。施法後每秒回血，持續八秒。',
  Leona:'獲得四秒護盾。召喚光束攻擊附近敵人，每道造成魔法傷害並降低 4 魔防。',
  Swain:'首次施法變身並提高最大生命，持續傷害鄰格敵人。再次施法治療自己並提高傷害。',
  Tibbers:'生命降至 30% 或最強安妮陣亡時狂暴，增加生命、物攻與衰減攻速。施法獲得四秒護盾，狂暴時重置攻速加成。',
  Zac:'蓄力時獲得減傷並分段回血，隨後跳向目標，造成範圍魔法傷害並擊飛。'
};
const T=30,V=(u,key)=>u.ability[key][u.star-1],up=t=>Math.ceil(T*t-.06);
const viable=(ctx,u,p)=>p&&p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t);
const enemies=(ctx,u,center=u,n=Infinity)=>ctx.alive.filter(p=>viable(ctx,u,p)&&ctx.D(p,center)<=n)
  .sort((a,b)=>ctx.D(a,center)-ctx.D(b,center)||(a.tie??a.i)-(b.tie??b.i));
function later(ctx,u,frames,fn){
  (ctx.queue[ctx.t+frames]??=[]).push({release:now=>{if(u.hp>0)fn(now)}});
}
function hit(ctx,u,v,amount){
  if(viable(ctx,u,v))ctx.hit(u,v,amount,'magic','spell',u.canSpellCrit?u.critChance:0,u.critMult,++u.combat.sequence);
}
function lift(ctx,u,p,seconds){
  if(!viable(ctx,u,p)||ctx.unstoppable?.(p))return;
  const base=up(seconds),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  p.stun=Math.max(p.stun||0,ctx.t+ticks);
  ctx.evt?.('stun',u,p,{value:ticks/T});
}
function grow(u,n){u.max+=n;u.hp+=n}
function init(u){
  if(!Object.hasOwn(skills,u.en))return;
  u.combat={busyUntil:0,manaUntil:0,ready:Infinity,casts:0,shots:0,sequence:10000,next:null,activeTime:0,regenIndex:1};
  if(u.en==='Alistar'&&u.strongest&&u.max-u.life[u.star-1]>V(u,'Country_HealthThreshold'))
    u.combat.country=V(u,'Country_Durability');
  if(u.en==='Kobuko'&&u.strongest)
    grow(u,Math.max(0,Number(u.settings?.hype)||0)*V(u,'HealthPerHype'));
}
function rageSpeed(ctx,u,reset){
  const s=u.combat;
  if(reset)s.rageStart=ctx.t;
  const bonus=V(u,'EnrageAS')*Math.max(0,1-(ctx.t-s.rageStart)/up(V(u,'DecayOverSeconds')));
  u.speedFactor+=bonus-(s.rageAS||0);s.rageAS=bonus;
}
function enrage(ctx,u){
  const s=u.combat;
  if(s.enraged||u.hp<=0)return;
  if(u.hp>V(u,'EnrageThreshold')*u.max&&!(u.strongestAnnie?.hp<=0))return;
  s.enraged=true;
  grow(u,V(u,'EnrageHealth'));u.adFactor+=V(u,'EnrageAD')*(u.deathbladeFactor??1);
  rageSpeed(ctx,u,true);ctx.evt?.('trait',u,u,{why:'泰貝爾 · 狂暴'});
}
function taken(ctx,u,raw,lost,absorbed=0){
  base.taken(ctx,u,raw,lost,absorbed);
  if(u.en==='Tibbers')enrage(ctx,u);
}
function tick(ctx,u){
  if(u.hp<=0)return;
  base.tick(ctx,u);
  const s=u.combat;
  if(u.en==='Tibbers'){
    enrage(ctx,u);if(s.enraged&&s.rageAS)rageSpeed(ctx,u,false);
  }
  if(u.en==='Kobuko'&&s.healAt<=ctx.t&&ctx.t<=s.healEnd){
    ctx.hp(u,V(u,'APHeal')*u.ap+u.max*V(u,'MaxHealthHeal'));s.healAt+=T;
  }
  if(u.en==='Swain'&&s.nextAura<=ctx.t){
    const rate=V(u,'HealAndDamageTickRate');s.nextAura+=up(rate);
    const raw=(V(u,'DamagePassiveTransformed')+V(u,'DamageIncreaseForSubsequentCasts')*(s.casts-1))*u.ap*rate;
    for(const p of enemies(ctx,u,u,1))hit(ctx,u,p,raw);
  }
}
function reduce(ctx,u,n,type){
  if(type==='true')return n;
  if(u.en==='Alistar'&&u.combat?.country)n*=1-u.combat.country;
  if(u.en==='Zac'&&u.combat?.chargeEnd>ctx.t)n*=1-V(u,'Durability');
  return n;
}
function shield(ctx,u){ctx.guard(u,V(u,'ShieldAP')*u.ap,V(u,'ShieldDuration'))}
function flame(ctx,u,v){
  shield(ctx,u);
  // No cone angle in the snapshot. Approximate a short forward cone.
  const dx=p=>p.c-u.c+.5*((p.r&1)-(u.r&1)),dy=p=>(p.r-u.r)*Math.sqrt(.75);
  const a=dx(v),b=dy(v);
  for(const p of enemies(ctx,u,u,2)){
    const along=dx(p)*a+dy(p)*b,across=Math.abs(dx(p)*b-dy(p)*a);
    if(along<=0||across>along*1.75)continue;
    hit(ctx,u,p,V(u,'TargetDamageAP')*u.ap);ctx.ignite(u,p,V(u,'BurnDuration'));
  }
}
function light(ctx,u){
  shield(ctx,u);
  // Nearby first. Beam interval and round-robin order are approximations.
  const n=V(u,'NumLasers');
  for(let i=0;i<n;i++)later(ctx,u,Math.ceil((i+1)*u.lock/n),now=>{
    const near=enemies(now,u,u,V(u,'LaserShowHexRange'));
    const pool=near.length?near:enemies(now,u).slice(0,V(u,'LaserShowFallbackN'));
    if(!pool.length)return;
    const p=pool[i%pool.length];
    hit(now,u,p,V(u,'LaserDamageAP')*u.ap);p.mr=Math.max(0,p.mr-V(u,'MRShred'));
  });
}
function charge(ctx,u,v){
  const s=u.combat,period=V(u,'ChargeDuration'),ticks=Math.round(period/V(u,'HealTickRate'));
  const heal=V(u,'HealAP')*u.ap+V(u,'HealHPPercent')*u.max,first=V(u,'HealPercentInitial');
  s.chargeEnd=ctx.t+up(period);s.busyUntil=s.chargeEnd+1;s.manaUntil=s.chargeEnd;
  ctx.hp(u,heal*first);
  for(let i=1;i<=ticks;i++)later(ctx,u,up(i*V(u,'HealTickRate')),now=>now.hp(u,heal*(1-first)/ticks));
  later(ctx,u,up(period),now=>{
    const target=viable(now,u,v)?v:enemies(now,u)[0];
    if(!target)return;
    if(now.D(u,target)>1){
      const point=H.neighbors(target).filter(p=>!now.alive.some(q=>q.hp>0&&!now.D(p,q)))
        .sort((a,b)=>now.D(a,u)-now.D(b,u))[0];
      if(point){now.move(u,point,true);u.path=[]}
    }
    for(const p of enemies(now,u,target,V(u,'HexRangeAOE'))){
      hit(now,u,p,V(u,'DamageAP')*u.ap);lift(now,u,p,V(u,'KnockupDuration'));
    }
  });
}
function cast(ctx,u,v){
  const s=u.combat;
  s.casts++;u.mana=Math.max(0,u.mana-ctx.maxMana(u));s.ready=Infinity;
  s.next=null;s.activeTime=0;s.busyUntil=ctx.t+u.lock;s.manaUntil=s.busyUntil-1;
  ctx.cast(u,v);
  switch(u.en){
    case 'Alistar':
      ctx.hp(u,V(u,'HealAP')*u.ap*(1+(1-u.hp/u.max)*V(u,'HealingIncreaseBasedOnMissingHealthMax')));
      later(ctx,u,Math.ceil(u.lock/2),now=>{
        for(const p of enemies(now,u,v,V(u,'HexRange'))){
          hit(now,u,p,V(u,'Damage')*u.ap);lift(now,u,p,V(u,'StunDuration'));
        }
      });break;
    case 'Annie':flame(ctx,u,v);break;
    case 'Kobuko':
      if(!(s.healEnd>=ctx.t))s.healAt=ctx.t+T;
      s.healEnd=ctx.t+up(V(u,'Duration'));break;
    case 'Leona':light(ctx,u);break;
    case 'Swain':
      if(s.casts===1){grow(u,V(u,'MaxHealthGainAP')*u.ap);s.nextAura=ctx.t+up(V(u,'HealAndDamageTickRate'))}
      else ctx.hp(u,V(u,'HealAPForSubsequentCasts')*u.ap);
      break;
    case 'Tibbers':shield(ctx,u);if(s.enraged)rageSpeed(ctx,u,true);break;
    case 'Zac':charge(ctx,u,v);break;
  }
}
function act(ctx,u,v){
  const s=u.combat;
  if(u.hp<=0||!viable(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range||s.busyUntil>ctx.t||u.stepUntil>ctx.t||u.stun>ctx.t)return;
  if(s.ready<=ctx.t&&u.mana>=ctx.maxMana(u))cast(ctx,u,v);
  else base.act(ctx,u,v);
}
const api={skills,init,tick,taken,act,reduce};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.ExpansionTanks=api;
})(globalThis);
