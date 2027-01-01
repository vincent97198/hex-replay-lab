// Ten additional analytical profiles. Ability coefficients come from
// champs.json (build 6179554). Chrono timings below are seconds or ticks
// on the same 30 Hz clock as the rest of the board. Damage and effects
// use the current fight context, never the launch tick's damage queue.
(function(root){
  'use strict';
  const OT=typeof module==='object'?require('./overtime'):root.Overtime;
  const T=30, ticks=s=>Math.max(0,Math.ceil(T*s-.06));
  const val=(u,key)=>u.star===4?(u.fourth?.[key]??u.ability[key][2]):u.ability[key][u.star-1];
  const cost=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
  const speed=OT.speed;
  const live=u=>u&&u.hp>0;
  const eligible=(ctx,u,v)=>live(v)&&v.team!==u.team&&!(v.gearHiddenUntil>ctx.t);
  const byTie=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
  const nearby=(ctx,u,center,radius=Infinity)=>ctx.alive
    .filter(p=>eligible(ctx,u,p)&&ctx.D(p,center)<=radius)
    .sort((a,b)=>ctx.D(a,center)-ctx.D(b,center)||byTie(a,b));
  const group=u=>++u.combat.sequence;
  const flight=(ctx,u,v,velocity)=>ticks(215*ctx.D(u,v)/velocity);
  // attack_launch, attack_len, first threshold (unlock) from the pinned
  // attack chronos. Vi rotates 3 fist strikes; Kai'Sa switches 4 animation
  // slots at 1.75 AS. Carry fractional starts rather than rounding each shot.
  const timing={
    Jinx:[.2402,1.5333,.6133],Shyvana:[.3328,2.7,1.0533],
    Ahri:[.3067,3.2,1.2],Lux:[.24,.9667,.3867],Lillia:[.2617,1.9,.76],
    Ezreal:[.3371,2.7333,1.0932],Yone:[.26,2.5,.9864],Braum:[.3538,1.7,.68]
  };
  function windup(u,as){
    const s=u.combat,period=Math.round(T/as)/T;
    let data=timing[u.en];
    if(u.en==='Vi')data=[[.3526,.2924,.2724][(s.shots-s.startShot)%3],1.6333,.4533];
    if(u.en==='Shyvana'&&s.dragon)data=[.3942,2.2113,.8845];
    if(u.en==='Kaisa'){
      const k=s.shots%4;
      const length=as>=1.75?[2.7667,2.8,2.8,2.8333][k]:2.6333;
      const launch=(as>=1.75?[.1361,.3219,.169,.3425]:[.3255,.4242,.3578,.4242])[k];
      data=[launch,length,length*.1976493841104013];
    }
    const [release,length,cut]=data;
    return release*(period>=length?period/length:Math.min(1,period/cut));
  }
  function init(u){
    if(!u.ability)return;
    const caster=u.role.endsWith('Caster'),tank=u.role.endsWith('Tank');
    u.combat={busyUntil:0,manaUntil:0,ready:Infinity,shots:0,casts:0,
      sequence:10000,regenIndex:1,mpa:caster?7:tank?5:10,regen:caster?2:0,
      activeTime:0,next:null,startShot:0,startExact:0,missiles:0,dragon:false,dragonAttacks:0,
      fox:u.en==='Ahri'?val(u,'BaseFoxFires'):0};
  }
  function gain(ctx,u,n){
    if(ctx.t<u.combat.manaUntil||u.mana>=cost(ctx,u)||n<=0)return;
    u.mana+=n*(u.manaFactor??1);
    if(u.mana>=cost(ctx,u))u.combat.ready=ctx.t+1;
  }
  function taken(ctx,u,raw,lost,absorbed=0){
    if(!u.combat||!u.role.endsWith('Tank')||!live(u))return;
    gain(ctx,u,Math.min(42.5,.01*raw+.03*(lost+absorbed)));
  }
  function tick(ctx,u){
    const s=u.combat;
    if(!s||!live(u))return;
    if(u.en==='Shyvana'&&!s.dragon&&u.hp<=u.max*val(u,'TransformHealthThreshold')){
      s.dragon=true;
      const extra=val(u,'DragonHealth');
      u.hp+=extra;u.max+=extra;u.speedFactor+=val(u,'DragonAttackSpeed');
      s.busyUntil=Math.max(s.busyUntil,ctx.t+ticks(1.4761));
      s.next=null;s.activeTime=0;
      ctx.evt('trait',u,u,{why:'希瓦娜 · 變身龍形態'});
    }
    while(ctx.t-1>=Math.ceil(s.regenIndex*7.5)){
      s.regenIndex++;
      gain(ctx,u,(s.regen+u.manaRegen)*.25);
    }
    if(s.ready===Infinity&&u.mana>=cost(ctx,u))s.ready=ctx.t+1;
  }
  // A delayed cast needs a live source. A projectile already in flight
  // survives its caster, but never transfers to a replacement target.
  function later(ctx,u,dt,fn,inFlight=false){
    if(dt<=0){fn(ctx);return}
    (ctx.queue[ctx.t+dt]??=[]).push({release:now=>{
      if(inFlight||live(u))fn(now);
    }});
  }
  function hit(ctx,u,v,amount,type='magic',kind='spell',id=group(u),at=null){
    if(!eligible(ctx,u,v)||(kind==='attack'&&v.untargetable))return;
    ctx.hit(u,v,amount,type,kind,kind==='attack'||u.canSpellCrit?u.critChance:0,
      u.critMult,id,at);
  }
  function fire(ctx,u,v,amount,velocity,type='magic',kind='spell',id=group(u),delay=0){
    if(!eligible(ctx,u,v))return;
    const at=ctx.t, dt=delay+flight(ctx,u,v,velocity);
    later(ctx,u,dt,now=>hit(now,u,v,amount,type,kind,id,at),true);
  }
  function lock(ctx,u,duration){
    const s=u.combat;
    s.busyUntil=ctx.t+duration;
    s.manaUntil=s.busyUntil-1;
    if(duration>1){s.next=null;s.activeTime=0;s.startShot=s.shots}
  }
  const primary=(k,p)=>Math.floor(k*Math.fround(p))!==Math.floor((k-1)*Math.fround(p));
  function shoot(ctx,u,v){
    v=ctx.pickAttack?.(u,v)??v;
    const s=u.combat,id=++s.shots;
    const extra=ctx.attack(u,id,1,v)??0;
    const magic=u.en==='Yone'&&u.ap>u.adFactor;
    const amount=u.ad*(magic?u.ap:u.adFactor);
    if(u.projectile)fire(ctx,u,v,amount,u.projectile,'physical','attack',id);
    else hit(ctx,u,v,amount,magic?'magic':'physical','attack',id);
    gain(ctx,u,s.mpa+extra);
    if(u.en==='Shyvana'&&s.dragon&&++s.dragonAttacks%val(u,'NumAttacksDragon')===0){
      for(const p of nearby(ctx,u,v,1))hit(ctx,u,p,val(u,'DamageAP')*u.ap);
    }
    if(u.en==='Kaisa'&&id%val(u,'NumAttacksForMissiles')===0){
      const pool=nearby(ctx,u,v,val(u,'HexSearchRangeAroundCurrentTarget'))
        .filter(p=>p!==v).slice(0,val(u,'MaxSecondaryTargets'));
      const raw=val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap;
      for(let i=0;i<val(u,'NumMissiles');i++){
        const k=s.missiles++;
        const to=pool.length&&!primary(k,val(u,'PercentMissilesOnCurrentTarget'))?
          pool[Math.floor(k/2)%pool.length]:v;
        fire(ctx,u,to,raw,1900,'physical');
      }
    }
  }
  function jinx(ctx,u,v){
    const n=Math.round(val(u,'BaseMissiles')+Math.max(0,speed(u)/u.as-1)/val(u,'BonusASPerBonusMissile'));
    const first=nearby(ctx,u,v,val(u,'NHex')).filter(p=>p!==v);
    const far=nearby(ctx,u,v).filter(p=>p!==v&&!first.includes(p));
    const pools=[[v],first.length?first:[v],far.length?far:first.length?first:[v]];
    // Round the three quotas, interleave evenly, then cycle recipients.
    const a=Math.round(n*val(u,'PercentMissilesOnCurrentTarget'));
    const b=Math.round(n*val(u,'PercentMissilesOnNHexWithinTarget'));
    const c=Math.min(n-a-b,Math.round(n*val(u,'PercentMissilesEveryoneElse')));
    const plan=[n-b-c,b,c].flatMap((count,j)=>Array.from({length:count},(_,k)=>
      ({p:pools[j][k%pools[j].length],order:(k+.5)/count}))).sort((x,y)=>x.order-y.order);
    plan.forEach(({p},i)=>later(ctx,u,ticks(.5604+i*1.2/(n-1)),now=>{
      const to=eligible(now,u,p)?p:nearby(now,u,u).find(x=>!x.untargetable);
      if(!to)return;
      if((i+1)%val(u,'NumMissilesPerSimulatedAuto')===0)now.attack(u,group(u),0,to);
      fire(now,u,to,val(u,'DamagePerMissileAD')*u.adFactor+val(u,'DamagePerMissileAP')*u.ap,
        2400,'physical');
    }));
  }
  function vi(ctx,u,v){
    if(u.edmUpgrade)ctx.evt?.('trait',u,v,{why:'電子舞曲 · 追加重擊與治療'});
    const n=val(u,'BoardSlamsTotal')+(u.edmUpgrade?val(u,'EDMExtraSlams'):0);
    const start=ticks(.5664),step=ticks(.5468/1.5);
    lock(ctx,u,start+n*step+ticks(.5997)+1);
    later(ctx,u,ticks(.3051),now=>{
      const duration=val(u,'ShieldDuration');
      now.guard(u,val(u,'ShieldAmountAP')*u.ap,duration);
      const friends=now.alive.filter(p=>p.team===u.team&&p!==u&&live(p))
        .sort((a,b)=>now.D(a,u)-now.D(b,u)||byTie(a,b));
      for(const p of friends.slice(0,val(u,'NumBonusAlliesForShield')))
        now.guard(p,val(u,'AllyShieldPercentAP')*u.ap,duration,'vi'+u.i);
    });
    for(let k=1;k<=n;k++)later(ctx,u,start+k*step,now=>{
      if(!eligible(now,u,v))v=nearby(now,u,u,1).find(p=>!p.untargetable);
      if(!v)return;
      hit(now,u,v,val(u,'ADDamageOnTarget')*u.adFactor,'physical');
      for(const p of nearby(now,u,v,2))if(p!==v)
        hit(now,u,p,val(u,'ADDamageOnOtherUnits')*u.adFactor,'physical');
      if(k%val(u,'NumStrikesForSimulatedAuto')===0)now.attack(u,group(u),0,v);
    });
  }
  function ahri(ctx,u,v){
    const s=u.combat,n=s.fox,cap=val(u,'MaxFoxFires');
    if(n<cap){
      const next=Math.min(cap,n+val(u,'FoxFiresPerCast'));
      later(ctx,u,ticks(.9981),()=>{s.fox=next;s.flow=next===cap});
      lock(ctx,u,ticks(.9981)+(next===cap?ticks(.7512):0)+1);
      for(let i=0;i<n;i++)later(ctx,u,ticks(.1398+i*.5/n),now=>
        fire(now,u,v,val(u,'APDamage')*u.ap,2100,'magic','spell',group(u),3));
      return;
    }
    const others=nearby(ctx,u,v,val(u,'HexRangeAroundTarget')).filter(p=>p!==v);
    ctx.evt?.('trait',u,v,{why:'阿璃 · 愛心與狐火分射',nearby:others.length,fox:n});
    later(ctx,u,ticks(.5642),now=>fire(now,u,v,val(u,'APDamage_Secondary')*u.ap,1600));
    for(let i=0;i<n;i++){
      const p=i%2&&others.length?others[Math.floor(i/2)%others.length]:v;
      later(ctx,u,ticks(.5561+.01616*(i%8)),now=>{
        // Approximate the midpoint split with half the first leg and the
        // remaining path to the chosen recipient in world coordinates.
        const x=q=>q.c+.5*(q.r%2);
        const tail=Math.hypot(x(p)-(x(u)+x(v))/2,Math.sqrt(.75)*(p.r-(u.r+v.r)/2));
        const first=Math.hypot(x(u)-x(v),Math.sqrt(.75)*(u.r-v.r));
        const dt=ticks(215*first/3200+.15+215*tail/2100);
        const raw=val(u,'APDamage')*u.ap,at=now.t;
        later(now,u,dt,laterCtx=>hit(laterCtx,u,p,raw,'magic','spell',group(u),at),true);
      });
    }
  }
  function ezreal(ctx,u,v){
    const radius=u.heartsteelBias&&u.combat.casts%3===0?2:1;
    const bonus=u.heartsteelBias?1+val(u,'HeartsteelStan_PercentIncreasedAbilityDamage'):1;
    const s=u.combat,mark=s.casts;
    // CastAnim mark fires before CastAnim2. Each cast owns its mark, so
    // a delayed second shot can't consume another Ezreal's target.
    const pool=nearby(ctx,u,v,radius).filter(p=>p!==v);
    const markAt=ctx.t+ticks(.3074)+flight(ctx,u,v,1800);
    ctx.attack(u,group(u),0,v);
    later(ctx,u,markAt-ctx.t,now=>{
      if(eligible(now,u,v)){s.mark=mark;s.markTarget=v}
    },true);
    later(ctx,u,20,now=>now.attack(u,group(u),0,v));
    for(const [dt,amount] of [[26,1],[30,u.encore]])if(amount)later(ctx,u,dt,now=>{
      if(!eligible(now,u,v))return;
      const raw=(val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap)*bonus*amount,at=now.t;
      later(now,u,flight(now,u,v,2200),land=>{
        if(s.mark!==mark||s.markTarget!==v||!eligible(land,u,v))return;
        for(const p of [v,...pool])
          hit(land,u,p,raw*(p===v?1:val(u,'AoEPercentDamage')),'physical','spell',group(u),at);
      },true);
    });
  }
  function yone(ctx,u,v){
    const base=val(u,'NumSpirits'),n=base+(u.heartsteelBias?val(u,'HeartsteelStan_ExtraClones'):0);
    const interval=.085*base/n/(1+Math.min(2,.5*Math.max(0,speed(u)/u.as-1)));
    const last=.4992+(n-1)*interval;
    lock(ctx,u,ticks(last+.6661)+1);
    let other=0;
    function strike(now,p,key,dt){
      const isAP=u.ap>u.adFactor;
      const raw=val(u,key)*(isAP?u.ap:u.adFactor),at=now.t;
      later(now,u,dt,end=>hit(end,u,p,raw,isAP?'magic':'physical','spell',group(u),at),true);
    }
    for(let i=0;i<n;i++)later(ctx,u,ticks(.4992+i*interval),now=>{
      const pool=nearby(now,u,v,val(u,'AOERangeAroundCurrentTarget'));
      const extra=pool.filter(p=>p!==v).slice(0,val(u,'NumBonusEnemies'));
      const p=extra.length&&(!eligible(now,u,v)||!primary(i,val(u,'PercentStrikesOnTarget')))?
        extra[other++%extra.length]:v;
      strike(now,p,'PrimaryDamage',[2,3,3,5][i%4]);
      if((i+1)%3===0)now.attack(u,group(u),0,p);
    });
    later(ctx,u,ticks(last+.3814),now=>strike(now,v,'SecondaryDamage',0));
  }
  function cast(ctx,u,v){
    const s=u.combat;
    u.mana=Math.max(0,u.mana-cost(ctx,u));s.ready=Infinity;s.casts++;
    lock(ctx,u,u.lock);
    ctx.cast(u,v);
    switch(u.en){
      case 'Jinx':jinx(ctx,u,v);break;
      case 'Vi':vi(ctx,u,v);break;
      case 'Ahri':ahri(ctx,u,v);break;
      case 'Ezreal':ezreal(ctx,u,v);break;
      case 'Yone':yone(ctx,u,v);break;
      case 'Kaisa':u.speedFactor+=val(u,'ASOnCast');break;
      case 'Lux':
        lock(ctx,u,ticks(1.5625)+1);
        later(ctx,u,ticks(1.0416),now=>{
          const more=nearby(now,u,u).filter(p=>p!==v);
          hit(now,u,v,val(u,'PrimaryDamageAP')*u.ap);
          hit(now,u,more[0]||v,val(u,'SecondaryDamageAP')*u.ap);
        });
        break;
      case 'Braum':case 'Shyvana':
        ctx.guard(u,val(u,'ShieldAP')*u.ap+val(u,'ShieldHPPercent')*u.max,val(u,'ShieldDuration'));
        if(u.en==='Braum')later(ctx,u,ticks(.5693),now=>{
          for(const p of nearby(now,u,u,1)){
            hit(now,u,p,val(u,'DamageAP')*u.ap);
            if(now.unstoppable?.(p))continue;
            const base=val(u,'StunDuration')*T,ticks=now.ccTicks?.(base)??base;
            if(ticks<=0)continue;
            p.stun=Math.max(p.stun||0,now.t+ticks);
            now.evt('stun',u,p,{value:ticks/T});
          }
        });
        break;
      case 'Lillia':
        ctx.hp(u,val(u,'HealAmount')*u.ap);
        later(ctx,u,ticks(.789),now=>{
          for(const p of nearby(now,u,v,1)){
            hit(now,u,p,val(u,'Damage')*u.ap);
            p.weakenUntil=Math.max(p.weakenUntil||0,now.t+val(u,'WeakenDuration')*T);
          }
        });
        break;
      default:throw Error('未支援的額外技能 '+u.en);
    }
  }
  function act(ctx,u,v){
    const s=u.combat;
    if(!s||!live(u)||s.busyUntil>ctx.t||u.stun>ctx.t||u.stepUntil>ctx.t||
       !eligible(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range)return;
    if(ctx.t>=s.ready&&u.mana>=cost(ctx,u)){
      cast(ctx,u,v);
      if(u.lock>1)return;
    }
    if(s.next===null){
      s.startExact=0;
      s.next=Math.max(1,ticks(windup(u,speed(u))));
    }
    if(s.activeTime++>=Math.round(s.next)){
      shoot(ctx,u,v);
      const as=speed(u);
      if(u.en==='Kaisa'||u.en==='Vi'){
        s.startExact+=T/as;
        s.next=Math.max(s.activeTime,s.startExact+T*windup(u,as));
      }else s.next+=T/as;
    }
  }
  const Guests=Object.freeze({init,tick,act,taken});
  if(typeof module==='object'&&module.exports)module.exports=Guests;
  else root.Guests=Guests;
})(globalThis);
