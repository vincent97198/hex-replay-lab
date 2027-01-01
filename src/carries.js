// S19 (6179554) combat analysis. Static damage coefficients live in the
// selected star row. Delays and spell speeds below use the build chronos.
(function(root){
'use strict';
const OT=typeof module==='object'?require('./overtime'):root.Overtime;
const T=30, up=s=>Math.max(0,Math.ceil(s*T-.06));
const Aim=typeof module==='object'?require('./aim.js'):root.Aim;
const skills=Object.freeze({
  Katarina:'旋斬周圍敵人，接著重擊主目標。古典樂生效時使敵人著迷。',
  Kayn:'突進後沿直線揮擊兩格。成為心之鋼主推時，低血量變身並追加魔法傷害。',
  Neeko:'向目標投出三道彩帶，安可會追加投射物。技能擊殺永久增加 1% 魔攻。',
  Varus:'箭雨命中主目標，鄰格承受部分傷害，命中的敵人降低攻速。',
  Yunara:'每次施法都使後續普攻多發射一顆法球，效果可累積。',
  Ziggs:'普攻附加魔法傷害。炸彈對目標及其鄰格造成傷害。',
  Ashe:'施法後六次普攻加速，每次發射三支箭，每支套用 45% 命中特效。',
  Jax:'重擊並依實際傷害治療，施法後增加攻速。電子音樂強化會產生穿透光束。',
  Karthus:'短暫蓄力後打擊目標。技能擊殺會以降低的傷害追擊其他敵人。',
  Tristana:'朝附近敵人連發三枚炸彈，最後一枚傷害加倍。',
  Alune:'主目標承受聚光傷害，兩格內敵人分攤額外傷害。溢傷會轉向附近目標。',
  Bard:'沿線發出米普波，傷害逐個目標衰減。持有號角時改為額外回魔，召喚可出售換經驗的米普。',
  Senna:'首次命中留下標記，再次施法引爆。引爆或擊殺帶有標記的目標提高傷害。',
  Syndra:'排球擊中主目標後向後方彈跳，優先選擇裝備較少的敵人。',
  Viego:'召喚多把劍刺穿主目標。每參與八次擊殺永久增加一把劍。',
  Kayle:'普攻附加魔法傷害。暫時加速並獲得全場射程，結束時落下累積的劍。',
  Xayah:'兩波羽毛命中目標，每根造成物理傷害並降低物防。',
  Yasuo:'突進或原地直刺，每第三次改為兩段連擊和範圍重摔。遠距時先發射旋風，免控目標免疫擊飛。旋風銜接時點為估計值。',
  MissFortune:'彈珠在敵人之間連續彈射，每次命中後遞減至傷害下限。',
  TwistedFate:'下五次攻擊加速並擲牌，命中主目標與最多兩個附近敵人，次要牌套用 30% 命中特效。'
});
const val=(u,k)=>u.ability[k][u.star-1];
const speed=OT.speed;
const cap=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
const living=p=>p&&p.hp>0;
const enemy=(ctx,u,p)=>living(p)&&p.team!==u.team&&!(p.gearHiddenUntil>ctx.t);
const tie=(p,q)=>(p.tie??p.i)-(q.tie??q.i);
function near(ctx,u,center,r=Infinity){
  return ctx.alive.filter(p=>enemy(ctx,u,p)&&ctx.D(center,p)<=r)
    .sort((a,b)=>ctx.D(center,a)-ctx.D(center,b)||tie(a,b));
}
const point=p=>[215*(p.c+.5*(p.r%2)),215*Math.sqrt(.75)*p.r];
function project(from,to,p){
  const [x,y]=point(from),[tx,ty]=point(to),[px,py]=point(p);
  const len=Math.hypot(tx-x,ty-y)||1;
  return {p,a:((tx-x)*(px-x)+(ty-y)*(py-y))/len,off:Math.abs((tx-x)*(py-y)-(ty-y)*(px-x))/len};
}
function line(ctx,u,from,to,length,width){
  return ctx.alive.filter(p=>enemy(ctx,u,p)).map(p=>project(from,to,p))
    .filter(h=>h.a>=-1e-6 && h.a<=length+1e-6 && h.off<=width/2+1e-6)
    .sort((a,b)=>a.a-b.a||tie(a.p,b.p));
}
function later(ctx,u,dt,fn,launched=false){
  if(dt<=0){fn(ctx);return}
  (ctx.queue[ctx.t+dt]??=[]).push({release:now=>{if(launched||living(u))fn(now)}});
}
function hit(ctx,u,v,amount,type='magic',kind='spell',id=++u.combat.sequence,at=null,meta){
  if(!enemy(ctx,u,v)||(kind==='attack'&&v.untargetable))return;
  const p=kind==='attack'||u.canSpellCrit?u.critChance:0;
  if(u.en==='TwistedFate'){
    Aim.trickContact(ctx,u,v,amount,type,kind,p,u.critMult,id,at,meta,kind==='attack'?u.projectile:2000);
    return;
  }
  const crit=ctx.hit(u,v,amount,type,kind,p,u.critMult,id,at,meta);
  if(u.combat.shadow&&type==='physical'){
    const expected=crit==null?1+p*(u.critMult-1):crit?u.critMult:1;
    ctx.hit(u,v,amount*expected*val(u,'HeartsteelStan_MagicDamagePostTransform'),'magic','trait');
  }
}
function fire(ctx,u,v,n,velocity,type='magic',kind='spell',id=++u.combat.sequence,source=u,meta){
  if(!enemy(ctx,u,v))return;
  const at=ctx.t;
  later(ctx,u,up(215*ctx.D(source,v)/velocity),now=>hit(now,u,v,n,type,kind,id,at,meta),true);
}
function init(u){
  if(!Object.hasOwn(skills,u.en))return;
  const caster=u.role.endsWith('Caster');
  u.combat={busyUntil:0,manaUntil:0,ready:Infinity,shots:0,casts:0,
    mpa:caster?7:10,regen:caster?2:0,regenIndex:1,activeTime:0,next:null,sequence:10000,
    extra:0,empowered:0,shadow:false,shadowUntil:0,marks:new Map(),swords:0};
  if(u.en==='Neeko'){
    const prior=Math.max(0,Math.floor(u.settings?.neekoKills??0));
    u.ap+=prior*val(u,'APGain')*(u.apFactor??1);
  }
  if(u.en==='Viego')u.combat.previous=Math.max(0,Math.floor(u.settings?.takedowns??0));
  // https://op.gg/tft/meta-trends/item/DA_Bard19_UniqueItem
  if(u.en==='Bard'&&u.settings?.bardHorn){
    u.combat.horn=true;
    u.maxMana+=130;
  }
}
function lock(ctx,u,n,m=n-1){
  const s=u.combat;
  s.busyUntil=ctx.t+n;s.manaUntil=ctx.t+m;
  if(n>1){s.next=null;s.activeTime=0}
}
function gain(ctx,u,raw){
  // Preserve the final regen pulse on the tick a cast consumes its mana.
  // Waiting out of range must not accumulate a second full cast.
  if(ctx.t<u.combat.manaUntil||u.mana>=cap(ctx,u)&&ctx.t>u.combat.ready||raw<=0)return;
  u.mana+=raw*(u.manaFactor??1);
}
function shadow(ctx,u){
  const s=u.combat;
  if(u.en!=='Kayn'||s.shadow||!u.heartsteelBias||!living(u)||
     u.hp>u.max*val(u,'HeartsteelStan_PercentHealthTrigger'))return;
  s.shadow=true;s.shadowUntil=ctx.t+15;
  ctx.evt('trait',u,u,{why:'慨影 · 闇影刺客'});
}
function taken(ctx,u){shadow(ctx,u)}
function tick(ctx,u){
  const s=u.combat;
  if(!s||!living(u))return;
  shadow(ctx,u);
  // A wind projectile carries the original target, never a board coordinate.
  // Cancel even a short period of untargetability between launch and arrival.
  if(s.wind&&!windTarget(ctx,u,s.wind.v))cancelWind(ctx,u,s.wind);
  if(ctx.t-1>=Math.ceil(7.5*s.regenIndex)){
    s.regenIndex++;
    gain(ctx,u,(s.regen+(u.manaRegen||0))*.25);
  }
  if(u.mana>=cap(ctx,u)&&s.ready===Infinity&&ctx.t>=s.manaUntil)s.ready=ctx.t+1;
}
// Attack replacements consume the same single attack hook as a regular shot.
function onAttack(){}
function shoot(ctx,u,v){
  const s=u.combat,id=++s.shots;
  v=ctx.pickAttack?.(u,v)??v;
  const eff=u.en==='Ashe'&&s.empowered?val(u,'OnHitEffectivenessPerFlurryArrow'):1;
  const bonus=ctx.attack(u,id,eff,v)??0;
  if(s.empowered>0){
    if(u.en==='Ashe'){
      for(const t of [0,.075,.15])later(ctx,u,up(t),now=>
        fire(now,u,v,val(u,'ArrowDamageAD')*u.adFactor,2100,'physical','spell',undefined,u,
          {onHit:eff,shot:id}));
    }else{
      const cards=[v,...near(ctx,u,v).filter(p=>p!==v).slice(0,2)];
      for(const p of cards)fire(ctx,u,p,val(u,p===v?'PrimaryTargetDamage':'APDamage')*u.ap,2000,
        'magic','spell',undefined,u,{onHit:p===v?1:val(u,'SecondaryOnHitEffectiveness'),shot:id});
    }
    if(--s.empowered===0){
      s.manaUntil=ctx.t+1;
      later(ctx,u,1,()=>{u.speedFactor-=s.extra;s.extra=0});
    }
    return;
  }
  const projectile=u.projectile||(u.en==='Kayle'?2250:0);
  if(projectile)fire(ctx,u,v,u.ad*u.adFactor,projectile,'physical','attack',id);
  else hit(ctx,u,v,u.ad*u.adFactor,'physical','attack',id);
  if(u.en==='Yunara'){
    const times=[.101,.1829,.2648,.3467,.4285,.5104,.5923,.6742,.756,.8379,.9198];
    const amount=val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap;
    // Match the reference's eleven projectiles and redistribute excess stacks.
    const count=Math.min(times.length,s.extra);
    const perOrb=amount*Math.max(1,s.extra/times.length);
    for(let n=0;n<count;n++)
      later(ctx,u,up(times[n]*.5/(1.0004*speed(u))),now=>fire(now,u,v,perOrb,1850,'physical'));
  }
  if(u.en==='Ziggs'||u.en==='Kayle'){
    fire(ctx,u,v,val(u,u.en==='Kayle'?'APDamage':'AADamageAP')*u.ap,projectile);
    if(s.counting)s.swords++;
  }
  gain(ctx,u,s.mpa+bonus+(s.horn?val(u,'ManaPerAttack')*u.ap:0));
  if(u.mana>=cap(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
}
function slow(ctx,u,p){
  if(p.gear?.mittens||ctx.unstoppable?.(p))return;
  const base=up(val(u,'SlowDuration')),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  const until=ctx.t+ticks;
  if(!p.slowed){p.slowed=true;p.speedFactor-=val(u,'SlowLevel')/100}
  p.slowUntil=Math.max(p.slowUntil||0,until);
  later(ctx,u,until-ctx.t,now=>{
    if(p.slowUntil<=now.t&&p.slowed){p.speedFactor+=val(u,'SlowLevel')/100;p.slowed=false}
  },true);
}
function bomb(ctx,u,v,coefficient,physical){
  const at=ctx.t,velocity=physical?1800:1900;
  later(ctx,u,up(215*ctx.D(u,v)/velocity),now=>{
    const center=physical?val(u,'DamageAD')*u.adFactor+val(u,'DamageAP')*u.ap:val(u,'InitialDamage')*u.ap;
    const splash=physical?center*val(u,'AOEDamagePercent'):val(u,'SecondaryDamageAP')*u.ap;
    for(const p of near(now,u,v,1)){
      hit(now,u,p,(p===v?center:splash)*coefficient,physical?'physical':'magic','spell',undefined,at);
      if(physical)slow(now,u,p);
    }
  },true);
}
function bounce(ctx,u,v){
  const at=ctx.t;
  later(ctx,u,up(215*ctx.D(u,v)/2400),now=>{
    hit(now,u,v,val(u,'PrimaryDamageAP')*u.ap,'magic','spell',undefined,at);
    const candidates=near(now,u,v).filter(p=>p!==v).map(p=>{
      const {a,off}=project(u,v,p);
      const [x,y]=point(p),[vx,vy]=point(v);
      const fwd=a-Math.hypot(vx-point(u)[0],vy-point(u)[1]);
      const angle=Math.atan2(off,fwd)*360/Math.PI;
      return {p,fwd,d:Math.hypot(x-vx,y-vy),cone:Math.max(0,Math.ceil((angle-val(u,'StartingBounceAngle')-1e-6)/val(u,'SearchAngleIncreasePerCheck')))};
    }).filter(h=>h.d<=1800).sort((a,b)=>a.cone-b.cone||
        (a.p.items?.length||0)-(b.p.items?.length||0)||b.fwd-a.fwd||a.d-b.d||tie(a.p,b.p));
    const damage=val(u,'SecondaryDamageAP')*u.ap;
    if(candidates.length)fire(now,u,candidates[0].p,damage,2000,'magic','spell',undefined,v);
    else later(now,u,15,end=>hit(end,u,v,damage),true);
  },true);
}
function pinball(ctx,u,v){
  const hitCount=val(u,'ProjectileHitNumBeforeExpire'),amount=val(u,'DamageAmountPhysical')*u.adFactor+val(u,'DamageAmountMagic')*u.ap;
  const at=ctx.t,first=up(215*ctx.D(u,v)/2600);
  // Keep the 26-tick interval from the published reference. At each impact,
  // reflect the incoming direction at the nearest board edge and use the
  // build's aiming window and angle variation. Wall shape is an estimate.
  let direction=heading(u,v);
  function heading(a,b){
    const [x,y]=point(a),[tx,ty]=point(b);
    return Math.atan2(ty-y,tx-x);
  }
  const castIndex=u.combat.casts;
  for(let k=0;k<hitCount;k++)later(ctx,u,first+26*k,now=>{
    if(k||!enemy(now,u,v)){
      const origin=v||u,pool=near(now,u,origin).filter(p=>p!==origin);
      const [x,y]=point(origin);
      const dx=Math.cos(direction),dy=Math.sin(direction);
      const tx=(dx>0?7*215-x:x+107.5)/(Math.abs(dx)||1e-9);
      const ty=(dy>0?7.5*215*Math.sqrt(.75)-y:y+215*Math.sqrt(.75)/2)/(Math.abs(dy)||1e-9);
      const reflected=Math.atan2(tx<ty?dy:-dy,tx<ty?-dx:dx);
      const roll=now.uniform?.(now.seed,u.i,0x6f0000+castIndex*16+k)??.5;
      const target=reflected+(2*roll-1)*val(u,'PinballBounceRandomAngleAmount')*Math.PI/180;
      const angle=p=>Math.acos(Math.cos(heading(origin,p)-target))*180/Math.PI;
      const aim=pool.filter(p=>angle(p)<=val(u,'PinballAimbotMaxAngleCheck'))
        .sort((a,b)=>angle(a)-angle(b)||tie(a,b));
      v=aim[0]||pool[0]||(enemy(now,u,origin)?origin:null);
      if(v&&v!==origin)direction=heading(origin,v);
    }
    if(v)hit(now,u,v,amount*Math.max(val(u,'MinimumDamagePercent'),(1-val(u,'DamageReductionPerHit'))**k),
             'physical','spell',undefined,at);
  },true);
}
function featherFan(ctx,u,v){
  const n=val(u,'NumFeathers'),half=n/2;
  for(let i=0;i<n;i++){
    const second=i>=half,k=i%half,r=second?250:100;
    const theta=(90+(second?half-1-k:k)*200/half)*Math.PI/180;
    const start=(second?.6989+.4:.2466+.88)+k*.8/n;
    later(ctx,u,up(start),now=>{
      const dist=Math.hypot(215*now.D(u,v)-r*Math.cos(theta),r*Math.sin(theta));
      const raw=val(u,'FeatherDamage')*u.adFactor+val(u,'FeatherDamageAP')*u.ap,at=now.t;
      later(now,u,up(start+dist/3200)-up(start),end=>{
        if(!enemy(end,u,v))return;
        hit(end,u,v,raw,'physical','spell',undefined,at);
        v.armor=Math.max(0,v.armor-val(u,'ArmorReduction'));
      },true);
    });
  }
}
function ascend(ctx,u,v){
  const s=u.combat,gainAS=val(u,'BonusAttackSpeed');
  const rate=Math.max(1,Math.min(2,speed(u)/u.as/(1+gainAS)));
  lock(ctx,u,up(.4929/rate)+1,Infinity);
  later(ctx,u,up(.1324/rate),now=>{
    const originalRange=u.range;
    u.speedFactor+=gainAS;u.range=20;s.counting=true;s.swords=0;
    // 19.2 fixes the empowered window at 4.5 s, independent of cast speed.
    later(now,u,up(val(u,'Duration')),end=>{
      u.speedFactor-=gainAS;u.range=originalRange;s.counting=false;
      const f=Math.max(1,Math.min(1.5,Math.sqrt(speed(u)/u.as/(1+gainAS))));
      const delay=up(1.048/f),duration=up(1.4532/f);
      lock(end,u,duration,duration);
      const target=enemy(end,u,v)?v:near(end,u,u)[0];
      if(!target)return;
      later(end,u,delay,nxt=>{
        for(const p of near(nxt,u,target,val(u,'AOEHexRange')))hit(nxt,u,p,val(u,'AOEDamageAP')*u.ap);
      });
      for(let i=1;i<=s.swords;i++)
        later(end,u,delay+up(i*.1),nxt=>hit(nxt,u,target,val(u,'SwordAPDamage')*u.ap));
    });
  });
}
function windTarget(ctx,u,v){
  return enemy(ctx,u,v)&&!v.untargetable;
}
function cancelWind(ctx,u,wind){
  u.combat.wind=null;
  ctx.evt?.('trait',u,wind.v,{why:'犽宿 · 旋風失去目標',phase:'wind-cancel'});
}
// DA_Yasuo19, build 6179554. UltKnockup and UltNoKnockup have identical
// damage and unlock offsets. Immunity only prevents the one-second CC.
// The two strikes share the listed UltDamageAD; the slam carries on-hit.
function lastBreath(ctx,u,v,ranged){
  const s=u.combat;
  lock(ctx,u,up(1.4317)+1);
  let connected=true;
  function valid(now){
    if(!connected)return false;
    if(!ranged||windTarget(now,u,v))return true;
    connected=false;
    return false;
  }
  later(ctx,u,up(.1273),now=>{
    if(!valid(now)||!enemy(now,u,v))return;
    if(now.unstoppable?.(v)){
      now.evt?.('trait',u,v,{why:'犽宿 · 目標免疫擊飛',phase:'no-knockup'});
      return;
    }
    const base=up(val(u,'UltKnockupDuration')),ticks=now.ccTicks?.(base)??base;
    if(ticks<=0)return;
    v.stun=Math.max(v.stun||0,now.t+ticks);
    now.evt('stun',u,v,{value:ticks/T});
  });
  for(const dt of [.1888,.5278])later(ctx,u,up(dt),now=>{
    if(valid(now))hit(now,u,v,.5*val(u,'UltDamageAD')*u.adFactor,'physical');
  });
  later(ctx,u,up(1.1514),now=>{
    if(!valid(now))return;
    now.launch?.(u,++s.sequence,v);
    const shot=++s.sequence;
    for(const p of near(now,u,v,val(u,'AOEHexRadius')))
      hit(now,u,p,val(u,'UltDamageAOEAD')*u.adFactor+val(u,'UltDamageAOEAP')*u.ap,'physical','spell',undefined,null,{onHit:1,shot});
  });
}
function yasuoUlt(ctx,u,v){
  // set19champs.py:2048 models an adjacent target only. The data exposes a
  // one-hex TargetSearchRadius but not the branch predicate. Use distance to
  // the target (not weapon range) so a ranged artifact still works in melee.
  if(ctx.D(u,v)<=val(u,'TargetSearchRadius'))return lastBreath(ctx,u,v,false);
  // UltWhirlwind: FireWind at .3025 s (the 30 Hz log says .3333 s).
  // WindMis uses TFTFixedTimeMovement without a public flight duration.
  // Estimate impact at the end of its .9999 s clip. There is no separate
  // wind damage row, second cast, mana payment, or extra item attack proc.
  const release=up(.3025),impact=up(.9999),s=u.combat;
  const wind=s.wind={v};
  // Tick regen precedes queued impacts; keep mana locked across the handoff.
  lock(ctx,u,impact+1,impact+1);
  later(ctx,u,release,now=>{
    if(s.wind!==wind)return;
    if(!windTarget(now,u,v))return cancelWind(now,u,wind);
    now.evt?.('trait',u,v,{why:'犽宿 · 旋風發射',phase:'wind-fire',arrival:now.t+impact-release});
  });
  later(ctx,u,impact,now=>{
    if(s.wind!==wind)return;
    if(!windTarget(now,u,v))return cancelWind(now,u,wind);
    s.wind=null;
    now.evt?.('trait',u,v,{why:'犽宿 · 旋風銜接連擊',phase:'wind-contact'});
    lastBreath(now,u,v,true);
  });
}
function cast(ctx,u,v){
  const s=u.combat;
  s.casts++;s.ready=Infinity;u.mana=Math.max(0,u.mana-cap(ctx,u));
  lock(ctx,u,u.lock);
  ctx.cast(u,v);
  switch(u.en){
    case 'Katarina':
      for(const p of near(ctx,u,u,val(u,'AoERadius'))){
        if(u.classic)ctx.captivate(p,val(u,'CaptivateDuration'));
        hit(ctx,u,p,val(u,'AoEDamageAp')*u.ap);
      }
      // The build gives two evisceration windows. Follow the target only
      // when it has left attack range before the movement check.
      later(ctx,u,up(.2484),now=>{
        if(!enemy(now,u,v))v=near(now,u,u).find(p=>!p.untargetable);
        if(!v)return;
        const moved=now.D(u,v)>1&&Aim.lineStep(now,u,v,2,100,1,up(.8994)-up(.2484),true);
        if(moved)lock(now,u,up(1.4251)+1-up(.2484));
        later(now,u,up(moved?1.285:.835)-up(.2484),end=>{
          if(!enemy(end,u,v))return;
          if(u.classic)end.captivate(v,val(u,'CaptivateDuration'));
          hit(end,u,v,val(u,'TargetDamageAP')*u.ap);
        });
      });
      break;
    case 'Kayn':
      Aim.lineStep(ctx,u,v,u.range+val(u,'ExtraDashRangeAboveAttackRange'),
        val(u,'SpellWidth'),val(u,'SpellHexLength'),up(.4816),true);
      later(ctx,u,up(.4591),now=>{
        const amount=val(u,'SpellPhysicalDamage')*u.adFactor+val(u,'SpellMagicDamage')*u.ap;
        for(const {p} of line(now,u,u,v,215*val(u,'SpellHexLength'),val(u,'SpellWidth')))
          hit(now,u,p,amount,'physical');
      });
      break;
    case 'Neeko':
      [.2331,.3467,.46,.5733,.6867,.8].forEach((time,i)=>{
        const m=i===2||i>3?u.encore:1;
        if(m)later(ctx,u,up(time),now=>fire(now,u,v,val(u,'DamageAP')*u.ap*m,2000));
      });
      break;
    case 'Varus':
      later(ctx,u,up(.4278),now=>bomb(now,u,v,1,true));
      if(u.encore)later(ctx,u,up(.6286),now=>bomb(now,u,v,u.encore,true));
      break;
    case 'Yunara':s.extra+=val(u,'NumOrbsToAdd');break;
    case 'Ziggs':later(ctx,u,up(.3183),now=>{
      now.launch?.(u,++s.sequence,v);bomb(now,u,v,1,false);
    });break;
    case 'Ashe':case 'TwistedFate':{
      const ashe=u.en==='Ashe';
      const delay=ashe?up(.33333-.18333*Math.max(0,speed(u)-1)/4)+1:0;
      lock(ctx,u,delay,Infinity);
      s.empowered=ashe?val(u,'NumFlurryAttacks'):5;
      s.extra=ashe?val(u,'SpellASBase')+val(u,'SpellASAP')*u.ap:val(u,'AttackSpeed');
      u.speedFactor+=s.extra;
      break;
    }
    case 'Jax':
      later(ctx,u,up(.42),now=>{
        s.bash=++s.sequence;
        hit(now,u,v,val(u,'APDamage')*u.ap,'magic','spell',s.bash);
        now.launch?.(u,++s.sequence,v);
        if(!u.edmUpgrade)return;
        const [x,y]=point(v),dist=p=>{const [a,b]=point(p);return (a-x)**2+(b-y)**2};
        const pool=near(now,u,v).filter(p=>p!==v).sort((a,b)=>dist(a)-dist(b)||tie(a,b));
        now.evt?.('trait',u,v,{why:'電子舞曲 · 兩道穿透光束'});
        for(let k=0;k<val(u,'EDM_NumBeams');k++){
          const path=pool.length?line(now,u,v,pool[k%pool.length],2200,220):[{p:v}];
          path.forEach(({p},i)=>hit(now,u,p,val(u,'EDM_APDamage')*u.ap*(1-val(u,'EDM_DamageReductionPerEnemyHit'))**i));
        }
      });
      later(ctx,u,up(.5581),now=>{
        const gain=val(u,'ASonCast');
        s.jaxHaste=(s.jaxHaste||0)+gain;
        u.speedFactor+=gain;
        now.evt?.('trait',u,u,{why:'賈克斯 · 累計攻速 +'+Math.round(s.jaxHaste*100)+'%'});
      });
      break;
    case 'Karthus':
      lock(ctx,u,42);
      later(ctx,u,up(1.1269),now=>requiem(now,u,v,1));
      break;
    case 'Tristana':{
      const others=near(ctx,u,u).filter(p=>p!==v);
      [21,37,54].forEach((dt,i)=>later(ctx,u,dt,now=>{
        let target=i===2?v:others[i]||v;
        if(!enemy(now,u,target))target=near(now,u,u).find(p=>!p.untargetable);
        if(!target)return;
        if(i===2)now.launch?.(u,++s.sequence,target);
        const amount=val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap;
        fire(now,u,target,amount*(i===2?val(u,'FinalShotPercentOfNormalShot'):1),1800,'physical');
      }));
      lock(ctx,u,70);
      break;
    }
    case 'Alune':
      if(u.heartsteelBias)for(let k=0;k<val(u,'HeartsteelStan_NumMissiles');k++)
        later(ctx,u,up(.9616+.04*k),now=>fire(now,u,v,val(u,'HeartsteelStan_APDamage')*u.ap,1900));
      later(ctx,u,up(1.0606),now=>{
        const pool=near(now,u,v,val(u,'HexRadius'));
        if(!pool.length)return;
        const split=val(u,'AOESplitDamage')/pool.length;
        s.spotlight=v;s.spotTick=now.t;
        for(const p of pool)hit(now,u,p,(split+(p===v?val(u,'Damage'):0))*u.ap);
      });
      break;
    case 'Bard':
      if(s.horn){
        lock(ctx,u,up(1.0552)+1);
        later(ctx,u,up(.391),now=>{
          now.reward?.(u,'xp',val(u,'MeepXP'),'巴德 · 米普出售可得經驗值');
          // The horn breaks after its first cast in overtime.
          if(now.t>=OT.start){s.horn=false;u.maxMana-=130}
        });
        break;
      }
      lock(ctx,u,27);
      later(ctx,u,up(.4381),now=>{
        const at=now.t,pool=near(now,u,u);
        const aim=pool.includes(v)?v:pool[0];
        if(!aim)return;
        const hits=Aim.beam(u,aim,pool,300,2000)
          .sort((a,b)=>now.D(u,a)-now.D(u,b)||tie(a,b));
        hits.forEach((p,i)=>{
          const a=now.D(u,p)*215;
          const amount=val(u,'Meeps Damage')*u.ap*Math.max(val(u,'MinimumDamagePercent'),(1-val(u,'FalloffPerUnit'))**i);
          for(const dt of [0,3])later(now,u,up((a+107.5)/1000)+dt,end=>
            hit(end,u,p,amount/2,'magic','spell',undefined,at),true);
        });
      });
      break;
    case 'Senna':{
      const marked=s.marks.get(v)>ctx.t;
      if(!marked)ctx.launch?.(u,++s.sequence,v);
      lock(ctx,u,marked?31:37);
      later(ctx,u,marked?9:24,now=>{
        const at=now.t;
        later(now,u,marked?0:up(now.D(u,v)*215/4000),end=>{
          if(!enemy(end,u,v))return;
          const amount=val(u,'SpellAD')*u.adFactor+val(u,'SpellAP')*u.ap;
          hit(end,u,v,amount*(marked?val(u,'MarkerPercentOfSpellAD'):1),'physical','spell',undefined,at);
          if(marked){s.marks.delete(v);u.amp+=val(u,'BonusDA')}
          else s.marks.set(v,end.t+up(val(u,'Duration')));
        },true);
      });
      break;
    }
    case 'Syndra':later(ctx,u,up(1.3085),now=>bounce(now,u,v));break;
    case 'Viego':{
      const participations=s.previous+(u.kills||0)+(u.assists||0);
      const n=val(u,'NumBaseSwords')+Math.floor(participations/val(u,'KillsToGainSword'))*val(u,'SwordPerStack');
      later(ctx,u,up(1.0579),now=>{
        now.launch?.(u,++s.sequence,v);
        const at=now.t;
        later(now,u,up(.25),end=>{
          const amount=val(u,'DamagePerSwordAD')*u.adFactor+val(u,'DamagePerSwordAP')*u.ap;
          for(let k=0;k<n;k++)hit(end,u,v,amount,'physical','spell',undefined,at);
        },true);
      });break;
    }
    case 'Kayle':ascend(ctx,u,v);break;
    case 'Xayah':
      later(ctx,u,up(.2466),now=>now.launch?.(u,++s.sequence,v));
      featherFan(ctx,u,v);break;
    case 'Yasuo':
      if(s.casts%val(u,'NumCastsToUlt')){
        const moved=Aim.lineStep(ctx,u,v,2,100,val(u,'SlashHexLength'),up(.2204));
        lock(ctx,u,moved?up(.8568)+1:21);
        later(ctx,u,up(moved?.4115:.194),now=>{
          const shot=++s.sequence;
          for(const {p} of line(now,u,u,v,215*val(u,'SlashHexLength'),100))
            hit(now,u,p,val(u,'SlashDamageAD')*u.adFactor,'physical','spell',undefined,null,{onHit:1,shot});
        });
      }else yasuoUlt(ctx,u,v);
      break;
    case 'MissFortune':later(ctx,u,up(.2862),now=>pinball(now,u,v));break;
    default:throw Error('尚未支援技能 '+u.en);
  }
}
function requiem(ctx,u,v,scale){
  u.combat.requiem={v,t:ctx.t,scale};
  hit(ctx,u,v,val(u,'APDamage')*u.ap*scale);
}
function onDamage(ctx,u,v,value,type,kind,critical,id){
  if(kind!=='spell'||!living(u))return;
  if(u.en==='Jax'&&id!=null&&id===u.combat.bash)u.drain+=value*val(u,'PercentHeal');
  if(u.en==='Neeko')u.combat.marks.set(v,ctx.t+up(val(u,'KillBuffer')));
}
function onAssist(ctx,u){
  if(u.en==='Viego')ctx.reward?.(u,'takedowns',1,'維爾戈 · 參與擊殺');
}
function onKill(ctx,u,v,overkill=0,finalHit=null){
  onAssist(ctx,u);
  if(!living(u))return;
  const s=u.combat;
  const spellKill=!finalHit||finalHit.kind==='spell';
  if(u.en==='Neeko'&&spellKill&&s.marks.get(v)>=ctx.t){
    u.ap+=val(u,'APGain')*(u.apFactor||1);
    ctx.reward?.(u,'ap',val(u,'APGain')*100,'妮可 · 永久魔攻');
  }
  if(u.en==='Senna'&&s.marks.get(v)>ctx.t){s.marks.delete(v);u.amp+=val(u,'BonusDA')}
  if(u.en==='Karthus'&&spellKill&&s.requiem?.v===v&&s.requiem.t===ctx.t){
    const scale=s.requiem.scale*val(u,'PercentDamageOfPreviousCast');
    lock(ctx,u,42);
    ctx.evt('trait',u,v,{why:'卡爾瑟斯 · 擊殺後重唱'});
    later(ctx,u,up(1.1269),now=>{
      const p=near(now,u,u).find(p=>!p.untargetable);
      if(p)requiem(now,u,p,scale);
    });
  }
  if(u.en==='Alune'&&spellKill&&s.spotlight===v&&s.spotTick===ctx.t&&overkill>0){
    const targets=near(ctx,u,v).filter(p=>p!==v).slice(0,val(u,'OverkillNumTargets'));
    for(const p of targets)fire(ctx,u,p,overkill/targets.length,2000,'magic','spell',undefined,v);
  }
}
// Attack release, clip duration and rate-scaling cutoff from the 19.2b
// timing records. Use fractional periods and round only at the final tick.
const timing={
  Katarina:[.2918,1.5,.5867],Kayn:[.3273,2.6,1.04],Neeko:[.4219,3.1,1.24],
  Varus:[.425,2.5,2.5],Yunara:[.2667,2.5666,1.12],Ziggs:[.4,1.001,.7007],
  Ashe:[.2971,2.1333,2.1333],Jax:[.3239,2.1333,.8532],Karthus:[.4582,1.8333,.7332],
  Tristana:[.2217,1.8333,.7333],Alune:[.3667,1.6667,.6667],Bard:[.29,2.0351,.7708],
  Senna:[.531,3.3,1.2,.6364,3],Syndra:[.1377,2.4667,.8667],Viego:[.30,2.9,.8],
  Kayle:[.3979,2.1667,.8667],Xayah:[.22,2.4667,.6],Yasuo:[.26,1.6333,.6533,.2775,1.6],
  MissFortune:[.2664,2.6667,1.0667],TwistedFate:[.2884,1.7,.68]
};
function windup(u){
  if(u.en==='Ashe'&&u.combat.empowered)return 0;
  if(!timing[u.en])return u.release;
  const [a,len,cut,b,alt]=timing[u.en],period=Math.round(T/speed(u))/T;
  const scale=(p,l)=>p*(period>=l?period/l:Math.min(1,period*len/(cut*l)));
  const base=scale(a,len);
  return T*(b?base+(scale(b,alt)-base)*u.critChance:base);
}
function act(ctx,u,v){
  const s=u.combat;
  if(!s||!living(u)||ctx.t<s.busyUntil||u.stun>ctx.t||u.stepUntil>ctx.t||
     !enemy(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range)return;
  if(ctx.t>=s.ready&&u.mana>=cap(ctx,u)){
    cast(ctx,u,v);
    if(s.busyUntil>ctx.t&&u.en!=='Yunara')return;
  }
  if(s.next===null){
    // Keep absolute fractional release times through the attack string.
    // A movement pause stops activeTime but never delays in-flight hits.
    s.activeTime=s.start=ctx.t-1;s.next=s.start+Math.max(1,Math.ceil(windup(u)-.06));
  }
  if(s.activeTime++>=Math.round(s.next)){
    const period=T/speed(u);
    shoot(ctx,u,v);
    if(u.en==='Ashe'||u.en==='Jax'){
      s.start+=period;s.next=Math.max(s.activeTime,s.start+windup(u));
    }else s.next+=period;
  }
}
const Carries=Object.freeze({skills,init,tick,act,taken,onKill,onDamage,onAttack,onAssist});
if(typeof module==='object'&&module.exports)module.exports=Carries;
else root.Carries=Carries;
})(globalThis);
