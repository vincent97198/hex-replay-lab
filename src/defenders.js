// Numerical profiles from DA_*19.ability.rows, .timing and .chronos in the
// pinned 6179554 export. Durations below use the board's 30 ticks per second.
(function(root){
'use strict';
const OT=typeof module==='object'?require('./overtime'):root.Overtime;
const H=typeof module==='object'?require('./hex'):root.Hex;
const skills=Object.freeze({
  Elise:'首次施法變身並提高最大生命，之後改為治療。朝輸出最高的敵人射網，暈眩並傷害第一名命中者。',
  Olaf:'普攻回復生命。首次致命傷時回滿生命並提高攻速，之後每秒流失 22% 最大生命。',
  Sett:'最大生命提高 30%。治療後連打兩拳，傷害依最大生命計算。本命每 4 秒另依損失生命回血。',
  Taric:'為自己和附近一名受傷友軍提供 4 秒護盾。',
  Illaoi:'治療自己，重擊前方兩格直線。施法累積名望，達 175 後減傷 15%。',
  Renekton:'提高本場最大生命，再旋轉攻擊鄰格敵人。傷害依成長後的生命與物攻計算。',
  Amumu:'開場未緊鄰友軍時提高雙防。治療自己並向最近 4 名敵人發射繃帶，造成傷害與暈眩。',
  Garen:'先回復生命並向前發射弱化波。首次降至 35% 生命時，依本場收到的治療與護盾產生護盾。',
  Yorick:'獨奏時回血並持續傷害兩格內敵人，尾奏追加傷害並降低敵人 20% 攻速，持續 4 秒。',
  DrMundo:'最大生命達 3000 時提高生命並強化普攻。施法時逐步回血、傷害周圍敵人。'
});
const T=30,up=s=>Math.ceil(s*T-.06),val=(u,key)=>u.ability[key][u.star-1];
const live=u=>u?.hp>0;
const enemy=(ctx,u,p)=>live(p)&&p.team!==u.team&&!(p.gearHiddenUntil>ctx.t);
const order=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
function foes(ctx,u,r=Infinity){
  return ctx.alive.filter(p=>enemy(ctx,u,p)&&ctx.D(u,p)<=r)
    .sort((a,b)=>ctx.D(u,a)-ctx.D(u,b)||order(a,b));
}
const cost=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
function delay(ctx,u,t,fn,launched=false){
  (ctx.queue[ctx.t+t]??=[]).push({release:now=>{if(launched||live(u))fn(now)}});
}
function damage(ctx,u,p,n,dtype='magic',launch=null){
  if(enemy(ctx,u,p))ctx.hit(u,p,n,dtype,'spell',u.canSpellCrit?u.critChance:0,
    u.critMult,++u.combat.sequence,launch);
}
function stun(ctx,u,p,duration){
  if(!enemy(ctx,u,p)||ctx.unstoppable?.(p))return;
  const base=up(duration),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  p.stun=Math.max(p.stun||0,ctx.t+ticks);
  ctx.evt('stun',u,p,{value:ticks/T});
}
// Straight ray through the selected target. Projectile half-width is an
// estimate in hexes. Select collisions on launch, never on a future target.
function ray(ctx,u,target,length,width){
  const x=p=>p.c+.5*(p.r%2), y=p=>p.r*Math.sqrt(.75);
  const dx=x(target)-x(u),dy=y(target)-y(u),len=Math.hypot(dx,dy);
  if(!len)return [];
  const hits=[];
  for(const p of ctx.alive)if(enemy(ctx,u,p)){
    const px=x(p)-x(u),py=y(p)-y(u),along=(dx*px+dy*py)/len;
    if(along>0&&along<=length+1e-7&&Math.abs(dx*py-dy*px)<=width*len)hits.push({p,along});
  }
  return hits.sort((a,b)=>a.along-b.along||order(a.p,b.p));
}
function grow(u,amount){u.max+=amount;u.hp+=amount}
function pump(u){
  if(u.combat.pumped||u.max<val(u,'PumpedUp_MaxHealthReq'))return;
  u.combat.pumped=true;grow(u,u.max*(val(u,'PumpedUp_PercentHealthGain')-1));
}
function init(u){
  if(!Object.hasOwn(skills,u.en))return;
  u.combat={busyUntil:0,manaUntil:0,ready:Infinity,casts:0,shots:0,sequence:10000,
    next:null,activeTime:0,regenIndex:1};
  if(u.en==='Sett'){
    // Only the opening pool here. The live board intercepts later max-HP gains.
    const ratio=val(u,'BonusMaxHealth');
    grow(u,u.max*(ratio-1));
  }
  if(u.en==='DrMundo')pump(u);
  if(u.en==='Illaoi'){
    u.fame=Math.max(0,Number(u.fame)||0);u.platinum=u.fame>=val(u,'BlingRequired');
  }
}
function gain(ctx,u,amount){
  const s=u.combat,cap=cost(ctx,u);
  if(!cap||amount<=0||ctx.t<s.manaUntil||(u.mana>=cap&&s.ready!==ctx.t+1))return;
  u.mana+=amount*(u.manaFactor??1);
  if(u.mana>=cap)s.ready=ctx.t+1;
}
function taken(ctx,u,raw,lost,absorbed=0){
  if(!live(u)||!u.combat)return;
  gain(ctx,u,Math.min(42.5,.01*raw+.03*(lost+absorbed)));
  if(u.en==='Garen'&&!u.combat.synth&&u.hp<=val(u,'UniqueTrait_HealthThreshold')*u.max){
    u.combat.synth=true;
    const amount=((u.healed||0)+(u.shieldReceived||0))*val(u,'UniqueTrait_PercentHealShieldRepeat');
    if(amount>0)ctx.guard(u,amount,val(u,'UniqueTrait_ShieldDuration'),'synthwave');
  }
}
function beforeDeath(ctx,u){
  if(u.en!=='Olaf'||u.hp>0||u.combat.revived)return false;
  const s=u.combat;
  s.revived=true;u.hp=u.max;u.healed=(u.healed||0)+u.max;
  u.speedFactor+=val(u,'BonusAS');u.stun=0;u.taunt=null;
  s.busyUntil=ctx.t+up(1.4879);s.next=null;s.activeTime=0;
  s.bleed=ctx.t+up(val(u,'HealthDrainTickRate'));
  ctx.evt('trait',u,u,{why:'歐拉夫 · 回滿生命，進入狂暴'});
  return true;
}
function tick(ctx,u){
  const s=u.combat;
  if(!s||!live(u))return;
  const t=ctx.t;
  if(u.en==='Olaf'){
    if(s.revived&&t>=s.bleed){
      const step=val(u,'HealthDrainTickRate');
      s.bleed+=up(step);u.hp=Math.max(0,u.hp-u.max*step*val(u,'HealthDrainPercent'));
      if(!u.hp){
        u.dead=t;u.target=null;u.path=[];u.contact=false;u.move=null;
        ctx.evt('ko',u,u,{why:'歐拉夫 · 狂暴耗盡生命'});
      }
    }
    return;
  }
  if(u.en==='Amumu'&&!s.emoChecked){
    s.emoChecked=true;
    if(!ctx.alive.some(p=>p.team===u.team&&p!==u&&live(p)&&ctx.D(p,u)<=1)){
      const bonus=val(u,'BonusArmorMR');u.armor+=bonus;u.mr+=bonus;
      ctx.evt('trait',u,u,{why:'阿姆姆 · 開場獨處增加雙防'});
    }
  }
  if(u.en==='Sett'&&u.heartsteelBias&&t>0&&t%up(val(u,'HeartsteelStan_RefreshDuration'))===0){
    const scale=1+(1-u.hp/u.max)*val(u,'HeartsteelStan_PercentIncreaseMaxBasedOnMissingHealth');
    ctx.hp(u,scale*u.max*val(u,'HeartsteelStan_PercentHealth'));
  }
  if(u.en==='DrMundo'&&!s.pumped)pump(u);
  while(t-1>=Math.ceil(s.regenIndex*7.5)){
    s.regenIndex++;gain(ctx,u,(u.manaRegen||0)/4);
  }
  if(s.ready===Infinity&&u.mana>=cost(ctx,u))s.ready=t+1;
}
function elise(ctx,u){
  if(u.combat.casts===1)grow(u,val(u,'BonusHealth')*u.ap);
  else ctx.hp(u,val(u,'HealAmount')*u.ap);
  delay(ctx,u,up(.3051),now=>{
    const carry=foes(now,u).sort((a,b)=>b.dealt-a.dealt||order(a,b))[0];
    if(!carry)return;
    const first=ray(now,u,carry,now.D(u,carry),.5)[0];
    if(!first)return;
    const {p,along}=first,at=now.t,raw=val(u,'Damage')*u.ap;
    delay(now,u,up(along*215/2000),land=>{
      damage(land,u,p,raw,'magic',at);stun(land,u,p,val(u,'StunDuration'));
    },true);
  });
}
function amumu(ctx,u){
  delay(ctx,u,8,now=>{
    now.hp(u,val(u,'HealAP')*u.ap);
    const at=now.t,raw=val(u,'SpellDamageAP')*u.ap;
    for(const p of foes(now,u).slice(0,val(u,'NumTargets'))){
      delay(now,u,up(now.D(u,p)*215/1500),land=>{
        damage(land,u,p,raw,'magic',at);stun(land,u,p,val(u,'StunDuration'));
      },true);
    }
  });
}
function garen(ctx,u,v){
  const total=val(u,'HealAP')*u.ap+u.max*val(u,'HealPercentHealth');
  const fraction=val(u,'PercentHealUpFront'),duration=up(val(u,'HealOverSeconds'));
  ctx.hp(u,total*fraction);
  for(let i=1;i<=duration;i++)delay(ctx,u,i,now=>now.hp(u,total*(1-fraction)/duration));
  delay(ctx,u,up(1.0075),now=>{
    const at=now.t,raw=val(u,'Damage')*u.adFactor;
    for(const {p,along} of ray(now,u,v,val(u,'HexRange'),.7)){
      // The export contains maximum projectile speed only.
      delay(now,u,up(along*215/2200),land=>{
        if(!enemy(land,u,p))return;
        damage(land,u,p,raw,'physical',at);
        p.weakenUntil=Math.max(p.weakenUntil||0,land.t+up(val(u,'WeakenDuration')));
      },true);
    }
  });
}
function yorick(ctx,u){
  const total=val(u,'APHeal')*u.ap+u.max*val(u,'HPHeal'),first=val(u,'UpfrontHealPercent');
  const rate=val(u,'ZoneTickRate'),end=up(2.3942),count=Math.floor(end/T/rate);
  delay(ctx,u,5,now=>now.hp(u,total*first));
  for(let k=1;k<=count;k++)delay(ctx,u,up(k*rate),now=>{
    now.hp(u,total*(1-first)/count);
    for(const p of foes(now,u,val(u,'HexRange')))damage(now,u,p,val(u,'APDamagePerSecondInZone')*u.ap*rate);
  });
  delay(ctx,u,end,now=>{
    for(const p of foes(now,u,val(u,'HexRange'))){
      damage(now,u,p,val(u,'DamageAmount')*u.ap);
      if(!p.gear?.mittens&&!now.unstoppable?.(p)){
        const base=up(val(u,'DebuffDuration')),ticks=now.ccTicks?.(base)??base;
        if(ticks>0)p.slowUntil=Math.max(p.slowUntil||0,now.t+ticks);
      }
    }
  });
}
function mundo(ctx,u){
  // A recast refreshes the aura.
  const duration=val(u,'Duration'),interval=val(u,'TickRate');
  const count=Math.round(duration*4),token=u.combat.casts;
  delay(ctx,u,8,now=>{
    u.combat.aura=token;
    const total=val(u,'FlatHealing')+u.max*val(u,'PercentHealthHeal');
    now.hp(u,total*val(u,'ActiveHealInitialPercent'));
    for(let k=1;k<=count;k++)delay(now,u,up(k/4),pulse=>{
      if(u.combat.aura===token)pulse.hp(u,total*val(u,'ActiveHealOverTimePercent')/count);
    });
  });
  for(let k=0;k*interval<duration;k++)delay(ctx,u,19+up(k*interval),now=>{
    if(u.combat.aura!==token)return;
    for(const p of foes(now,u,val(u,'AOEHexRadius')))
      damage(now,u,p,val(u,'AOEDamageHealth')*u.max+val(u,'AOEDamageAP')*u.ap);
  });
}
// Re-evaluate the original target and the destination at each movement gate.
// Adjacent targets do not extend the cast. A dash only reserves time, never
// a hex: a different unit can still get to that hex before the landing.
function closeGap(ctx,u,v,duration,then){
  const p=enemy(ctx,u,v)&&!v.untargetable?v:foes(ctx,u).find(x=>!x.untargetable);
  const open=()=>H.neighbors(p).filter(cell=>!ctx.alive.some(x=>live(x)&&ctx.D(x,cell)===0));
  if(!p||ctx.D(u,p)<=1||!ctx.move||!open().length){then(ctx,p);return}
  u.combat.busyUntil+=duration;u.combat.manaUntil+=duration;
  delay(ctx,u,duration,now=>{
    if(enemy(now,u,p)&&!p.untargetable&&ctx.D(u,p)>1&&!(u.stun>now.t)){
      const cell=H.neighbors(p).filter(q=>!now.alive.some(x=>live(x)&&!now.D(x,q)))
        .sort((a,b)=>now.D(a,u)-now.D(b,u))[0];
      if(cell){now.move(u,cell,true);u.path=[];u.target=p}
    }
    then(now,p);
  });
}
function punches(ctx,u,v,second=false){
  closeGap(ctx,u,v,up(.2966),(now,p)=>{
    delay(now,u,up(second?.2824:.2148),land=>{
      const q=enemy(land,u,p)&&land.D(u,p)===1?p:foes(land,u,1)[0];
      if(q)damage(land,u,q,val(u,'MaxHealthDamage')*u.max,'physical');
    });
    if(!second)delay(now,u,up(.4339),again=>punches(again,u,p,true));
  });
}
const locks={Sett:67,Illaoi:36,Renekton:55,Amumu:31};
function cast(ctx,u,v){
  const s=u.combat;
  u.mana=Math.max(0,u.mana-cost(ctx,u));s.ready=Infinity;s.casts++;
  s.busyUntil=ctx.t+(locks[u.en]??u.lock);s.manaUntil=s.busyUntil-1;
  s.next=null;s.activeTime=0;ctx.cast(u,v);
  switch(u.en){
    case 'Elise':elise(ctx,u);break;
    case 'Amumu':amumu(ctx,u);break;
    case 'Garen':garen(ctx,u,v);break;
    case 'Yorick':yorick(ctx,u);break;
    case 'DrMundo':mundo(ctx,u);break;
    case 'Sett':
      delay(ctx,u,9,now=>now.hp(u,val(u,'HealAmount')*u.ap+val(u,'HealthScalePercent')*u.max));
      delay(ctx,u,up(.5666),now=>punches(now,u,v));
      break;
    case 'Taric':
      delay(ctx,u,8,now=>{
        const value=val(u,'ShieldAmountAP')*u.ap,duration=val(u,'Duration');
        now.guard(u,value,duration);
        const ally=now.alive.filter(p=>p!==u&&p.team===u.team&&live(p)&&p.hp<p.max)
          .sort((a,b)=>now.D(u,a)-now.D(u,b)||a.hp/a.max-b.hp/b.max||order(a,b))[0];
        if(ally)now.guard(ally,value,duration,'taric'+u.i);
      });
      break;
    case 'Illaoi':
      if(!u.platinum){
        const gold=Math.min(Math.max(0,u.bankGold??u.gold??0),val(u,'MaxGoldToEarnBlingFrom'));
        const earned=val(u,'BlingBaseGainPerCast')+Math.floor(gold/val(u,'GoldPerBlingVFX'));
        const gained=Math.min(earned,val(u,'BlingRequired')-u.fame);
        u.fame+=gained;ctx.reward?.(u,'fame',gained,'伊羅旖施法');
        u.platinum=u.fame>=val(u,'BlingRequired');
        if(u.platinum)ctx.evt('trait',u,u,{why:'伊羅旖 · 白金名望'});
      }else ctx.reward?.(u,'gold',val(u,'BlingGoldAmount'),'伊羅旖白金演出');
      delay(ctx,u,up(.7691),now=>{
        now.hp(u,val(u,'APHeal')*u.ap);
        for(const {p} of ray(now,u,v,2,.5))damage(now,u,p,val(u,'APDamage')*u.ap);
      });
      break;
    case 'Renekton':
      delay(ctx,u,7,()=>grow(u,val(u,'MaxHealthAP')*u.ap));
      delay(ctx,u,up(.5726),now=>closeGap(now,u,v,up(.3976),(at)=>{
        delay(at,u,up(.4532),land=>{
          const raw=val(u,'DamageHPPercent')*u.max+val(u,'DamageAD')*u.adFactor;
          for(const p of foes(land,u,val(u,'AOEHexRange')))damage(land,u,p,raw,'physical');
        });
      }));
      break;
  }
}
function act(ctx,u,v){
  const s=u.combat;
  if(!s||!live(u)||s.busyUntil>ctx.t||u.stun>ctx.t||u.stepUntil>ctx.t||
    !enemy(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range)return;
  if(u.maxMana&&s.ready<=ctx.t&&u.mana>=cost(ctx,u)){cast(ctx,u,v);return}
  const speed=OT.speed(u);
  if(s.next===null)s.next=Math.max(1,Math.round(u.release/Math.max(1,speed/u.as)));
  if(s.activeTime++<Math.round(s.next))return;
  s.next+=T/speed;
  v=ctx.pickAttack?.(u,v)??v;
  if(!enemy(ctx,u,v)||v.untargetable)return;
  const id=++s.shots,extra=ctx.attack(u,id,1,v)??0;
  ctx.hit(u,v,u.ad*u.adFactor,'physical','attack',u.critChance,u.critMult,id,null,{onHit:1,shot:id});
  gain(ctx,u,5+extra);
  if(u.en==='Olaf')ctx.hp(u,val(u,'HealPerAutoAP')*u.ap+val(u,'HealPerAutoHP')*u.max);
  if(u.en==='DrMundo'&&s.pumped)
    damage(ctx,u,v,val(u,'PumpedUp_DamagePercentHealth')*u.max+val(u,'PumpedUp_FlatDamage'));
}
const Defenders=Object.freeze({init,tick,act,taken,beforeDeath,skills});
if(typeof module==='object'&&module.exports)module.exports=Defenders;
else root.Defenders=Defenders;
})(globalThis);
