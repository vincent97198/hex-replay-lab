// Front-line estimates for these eight slots. All times use a 30 Hz clock.
// 19.2b build: DA_*19.ability.rows, .chronos, .timing, roles.*Tank.
// Riot 19.2 confirms Ekko rewind, K'Sante shields and Thresh healing:
// https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/
// Thresh/Ekko are missing in this checkout. Remaining numbers from:
// https://tft.tools/info/units/da_thresh19 and https://tft.tools/info/units/da_ekko19
(function(root) {
  'use strict';
  const OT=typeof module==='object'?require('./overtime'):root.Overtime;
  const T=30;
  // First attack windup (local Timing at base AS), action/mana lock.
  // K'Sante lock is composed from Charge, TargetArrived and Slam/Unlock.
  // Ekko and Thresh are absent from the local animation dump. Ekko's
  // 1.1 s cast is reported by tftflow.com/champions/set19/ekko and
  // tftraits.com/champions/ekko. Use a separate estimated impact delay.
  const timing={Galio:[11,76],KSante:[10,54],Kennen:[23,0],Nasus:[11,61],
    Gragas:[21,22],Thresh:[12,90],Ekko:[12,33]};
  const stat=(u,values,key)=>u.displayStar===4?(u.fourth?.[key]??values[2]):values[u.star-1];
  const ap=u=>u.ap??1;
  const ad=u=>u.adFactor??1;
  const cost=(ctx,u)=>u.maxMana>0?(ctx.maxMana?.(u)??u.maxMana):0;
  const alive=p=>p?.hp>0;
  const enemy=(u,p)=>alive(p) && p.team!==u.team;
  // Edge of Night blocks hostile effects, including queued impacts. Evelynn's
  // attack-only shroud instead affects regular acquisition, not area damage.
  const spellTarget=(ctx,u,p)=>enemy(u,p) && !(p.gearHiddenUntil>ctx.t);
  const selectable=(ctx,u,p)=>spellTarget(ctx,u,p) && !p.untargetable;
  const byTie=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
  const kd=u=>1+.12*(u.kdaStars3??3);
  const nextRegen=t=>Math.ceil(t*7.5);
  function init(u){
    if (u.trace || !timing[u.en]) return;
    u.front={busyUntil:0, regenIndex:1, elapsed:0, release:null, shieldLockEnd:0,
      manaAt:-1, previousCost:u.maxMana, effects:[], drainUntil:0, gragasUntil:0, rewind:[], bank:0};
    u.autos??=0;
  }
  function mana(ctx,u,points){
    const cap=cost(ctx,u);
    const f=u.front;
    if (!cap || ctx.t<f.busyUntil || points<=0) return;
    // An ability shield locks Galio/K'Sante mana until broken or expired.
    // See tftflow.com/champions/set19/galio and /ksante (experimental).
    if (ctx.t<f.shieldLockEnd && (u.shields?u.shields.has('skill'):u.shield>0)) return;
    // The board resolves all damage on a tick together. Keep the overflow
    // for the entire batch, independently of the attacker's array index.
    if (u.mana>=cap && f.manaAt!==ctx.t) return;
    u.mana+=points*(u.manaFactor??1);
    if(u.mana>=cap)u.front.manaAt=ctx.t;
  }
  function taken(ctx,u,raw,lost,absorbed=0){
    if(!u.front || !u.maxMana || !alive(u))return;
    // Estimate per instance from https://tftraits.com/roles/ad-tank/
    // Shield-absorbed damage contributes to post-mitigation mana but not rewind.
    mana(ctx,u,Math.min(42.5,.01*raw+.03*(lost+absorbed)));
    if(u.en==='Ekko' && lost>0){
      // Each packet is restored in 16 quarter-second installments. A cast
      // consumes the unpaid balance, not damage already healed by the passive.
      const sum=.35*lost;
      u.front.rewind.push({at:ctx.t,part:sum/16,i:1});
      u.front.bank+=sum;
    }
  }
  function reduce(ctx,u,n,type){
    if(!u.front || type==='true')return n;
    if(u.en==='Kennen')return Math.max(0,n-7-ap(u)*stat(u,[6,9,14],'APDR'));
    if(u.en==='Thresh' && u.front.drainUntil>ctx.t)return .85*n;
    return n;
  }
  function stun(ctx,u,v,ticks){
    if(ctx.unstoppable?.(v))return;
    ticks=ctx.ccTicks?.(ticks)??ticks;
    if(ticks<=0)return;
    v.stun=Math.max(v.stun||0,ctx.t+ticks);
    ctx.evt('stun',u,v,{value:ticks/T});
  }
  function after(ctx,u,ticks,apply){
    u.front.effects.push({due:ctx.t+ticks,apply});
  }
  function tick(ctx,u){
    const f=u.front;
    if(!f || !alive(u))return;
    const t=ctx.t;
    // K/DA's second cost cut may itself fill the bar, even with no incoming
    // packet. Like a mana gain, a newly full bar may cast on the next tick.
    // A unit already full before the cut must not lose its queued cast.
    if(u.kda){
      const cap=cost(ctx,u);
      if(cap>0 && u.mana>=cap && u.mana<f.previousCost)f.manaAt=t;
      f.previousCost=cap;
    }
    while(t>=nextRegen(f.regenIndex)){
      f.regenIndex++;
      mana(ctx,u,(u.manaRegen||0)/4);
    }
    // Auras, queued impacts and recovery run on world time, even during
    // movement or crowd control. Their source must still be alive.
    if(u.en==='Kennen' && t>0 && t%T===0){
      for(const p of ctx.alive)if(spellTarget(ctx,u,p)&&ctx.D(u,p)<=1)
        ctx.hit(u,p,stat(u,[12,18,30],'Damage')*ap(u),'magic');
    }
    // One Fan Clubbing state grants both healing and empowered attacks.
    // Recasting refreshes the duration, not a second independent heal stream.
    // Whether a refresh resets the quarter-second phase is not documented.
    if(f.gragasUntil>=t && f.healPulse<=t){
      ctx.hp(u,kd(u)*(.02*u.max+(u.displayStar===4?u.fourth.HealAP:stat(u,[55,60,65]))*ap(u))/4);
      f.healPulse+=7.5;
    }
    if(u.en==='Thresh' && t>0 && t%(6*T)===0){
      const far=ctx.alive.filter(p=>spellTarget(ctx,u,p)&&!(p.captivatedUntil>t))
        .sort((a,b)=>ctx.D(b,u)-ctx.D(a,u)||byTie(a,b))[0];
      if(far)ctx.captivate(far,12);
    }
    if(f.rewind.length){
      let amount=0;
      for(let k=f.rewind.length-1;k>=0;k--){
        const packet=f.rewind[k];
        while(packet.i<=16 && packet.at+nextRegen(packet.i)<=t){
          amount+=packet.part;packet.i++;
        }
        if(packet.i>16)f.rewind.splice(k,1);
      }
      if(amount>0){ctx.hp(u,amount);f.bank=Math.max(0,f.bank-amount)}
      if(!f.rewind.length)f.bank=0;
    }
    // Callbacks accept the CURRENT tick context. Do not retain a previous
    // context's hit queue, alive list, or path reservations.
    for(let j=0;j<f.effects.length;){
      if(f.effects[j].due>t){j++;continue}
      const task=f.effects.splice(j,1)[0];
      task.apply(ctx,u);
    }
  }

  function charge(ctx,u,v){
    if(u.live&&(!spellTarget(ctx,u,v)||ctx.D(u,v)!==1)){
      // If the locked unit stepped away in the windup, close one hex if
      // possible. Otherwise try an adjacent enemy. Never displace an ally.
      if(spellTarget(ctx,u,v)&&ctx.D(u,v)===2){
        const cells=[];
        for(let r=Math.max(0,u.r-1);r<=Math.min(7,u.r+1);r++)for(let c=0;c<7;c++){
          const p={c,r};
          if(ctx.D(u,p)===1&&ctx.D(v,p)===1&&!ctx.alive.some(x=>x.hp>0&&!ctx.D(x,p)))cells.push(p);
        }
        if(cells.length)ctx.move(u,cells[0],true);
      }
      if(!spellTarget(ctx,u,v)||ctx.D(u,v)!==1)
        v=ctx.alive.filter(p=>selectable(ctx,u,p)&&ctx.D(u,p)===1).sort(byTie)[0];
    }
    if(!spellTarget(ctx,u,v)||ctx.D(u,v)!==1){
      if(u.live)ctx.evt('miss',u,v,{why:'衝撞落空 · 目標離開或已退場'});
      return;
    }
    const from={c:v.c,r:v.r};
    // Extend the line from caster to target by one axial step. Distance is
    // estimated. At walls or on collision stun in place, never overlap cells.
    const r=2*v.r-u.r;
    const c=2*(v.c-Math.floor(v.r/2))-(u.c-Math.floor(u.r/2))+Math.floor(r/2);
    const blocker=ctx.alive.find(p=>alive(p)&&p.r===r&&p.c===c);
    const immune=ctx.unstoppable?.(v)||(v.en==='KSante' && v.front?.busyUntil>ctx.t);
    const push=r>=0&&r<8&&c>=0&&c<7&&!blocker&&!immune;
    stun(ctx,u,v,38);
    if(push){
      ctx.move(v,{c,r},true);
      ctx.move(u,from,true);
      u.path=[];v.path=[];
    }else if(blocker&&spellTarget(ctx,u,blocker)&&!immune){
      stun(ctx,u,blocker,38);
    }
    if(u.live&&push){
      for(const p of [u,v]){p.move.duration=15;p.stepUntil=ctx.t+15}
    }
    ctx.evt('charge',u,v,{value:push?1:0,origin:from,to:{c:v.c,r:v.r},immune:!!immune});
    after(ctx,u,15,(now,source)=>{
      const targets=[],ticks=now.ccTicks?.(45)??45;
      if(ticks<=0)return;
      for(const p of now.alive)if(selectable(now,source,p)&&now.D(source,p)===1&&!now.unstoppable?.(p)){
        p.taunt={from:source,until:now.t+ticks};
        targets.push(p.i);
      }
      now.evt('taunt',source,v,{targets,seconds:ticks/T});
    });
    after(ctx,u,24,(now,source)=>{
      if(spellTarget(now,source,v)){
        now.evt('slam',source,v,{});
        now.hit(source,v,stat(source,[150,225,360],'ADDamage')*ad(source),'physical');
      }
    });
  }

  function field(ctx,u){
    // Ten 0.5s pulses, centered on the holder's current hex. Captivation is
    // refreshed for 0.55s on enemies with lower maximum health.
    for(let i=1;i<=10;i++)after(ctx,u,i*15,(now,s)=>{
      for(const p of now.alive){
        if(!alive(p)||now.D(s,p)>2)continue;
        if(p.team===s.team)now.hp(p,.5*ap(s)*stat(s,p===s?[100,130,225]:[20,30,50],p===s?'SelfHPSAP':'HealPerSecondAP'));
        else if(spellTarget(now,s,p)) {
          if(p.max<s.max)now.captivate(p,.55);
          now.hit(s,p,.5*ap(s)*stat(s,[30,45,70],'DamagePerSecondAP'),'magic');
        }
      }
    });
  }

  function drain(ctx,u){
    ctx.hp(u,ap(u)*stat(u,[340,475,1500],'APHeal'));
    const targets=ctx.alive.filter(p=>spellTarget(ctx,u,p)&&ctx.D(p,u)<=2)
      .sort((a,b)=>ctx.D(u,a)-ctx.D(u,b)||byTie(a,b)).slice(0,3);
    if(!targets.length)return;
    u.front.drainUntil=ctx.t+90;
    // Live battles use twelve quarter-second pulses over 90 frames. Only the
    // archived trace-based reference replay uses the old six-pulse cadence.
    const parts=u.live?12:6;
    const portion=ap(u)*stat(u,[50,75,1000],'APHealthToSteal')/parts;
    for(let i=1;i<=parts;i++)after(ctx,u,Math.ceil(i*90/parts),(now,s)=>{
      for(const p of targets){
        if(!spellTarget(now,s,p))continue;
        const amount=Math.min(portion,p.max-1);
        if(amount<=0)continue;
        p.max-=amount;
        p.hp=Math.max(Math.min(1,p.hp),p.hp-amount);
        s.max+=amount;
        now.hp(s,amount);
        now.evt('drain',s,p,{value:amount});
      }
    });
  }

  function skill(ctx,u,v){
    const f=u.front;
    u.mana=Math.max(0,u.mana-cost(ctx,u));
    f.busyUntil=ctx.t+timing[u.en][1];
    f.elapsed=0;f.release=null;
    ctx.cast(u,v);
    switch(u.en){
      case 'Galio': {
        ctx.guard(u,stat(u,[300,350,550],'ShieldAP')*ap(u)+.1*u.max,4);
        f.shieldLockEnd=ctx.t+4*T;
        const p=ctx.alive.filter(x=>spellTarget(ctx,u,x)).sort((a,b)=>b.dealt-a.dealt||byTie(a,b))[0]||v;
        // Local timeline fires at 1.2333 s; estimate two ticks' travel per hex.
        after(ctx,u,37+2*ctx.D(u,p),(now,s)=>{
          if(!spellTarget(now,s,p))return;
          stun(now,s,p,T);
          now.hit(s,p,stat(s,[120,180,300],'Damage')*ap(s),'magic');
        });
        break;
      }
      case 'KSante':
        after(ctx,u,8,(now,s)=>{
          now.guard(s,stat(s,[600,700,850],'APShield')*ap(s),4);
          s.front.shieldLockEnd=now.t+4*T;
        });
        after(ctx,u,15,(now,s)=>charge(now,s,v));
        break;
      case 'Nasus':
        after(ctx,u,6,(now,s)=>{
          for(const p of now.alive)if(spellTarget(now,s,p)&&now.D(s,p)<=2&&p.max<s.max)now.captivate(p,.55);
        });
        after(ctx,u,29,field);
        break;
      case 'Gragas':
        if(f.gragasUntil<=ctx.t)f.healPulse=ctx.t+7.5;
        f.gragasUntil=ctx.t+5*T;
        break;
      case 'Thresh':
        drain(ctx,u);
        break;
      case 'Ekko':
        ctx.hp(u,f.bank+stat(u,[125,150,200],'BaseHealAP')*ap(u));
        f.rewind=[];f.bank=0;
        after(ctx,u,12,(now,s)=>{
          if(spellTarget(now,s,v))now.hit(s,v,stat(s,[230,345,675],'BaseDamageAP')*ap(s),'magic');
        });
    }
  }
  function act(ctx,u,v){
    const f=u.front;
    if(!f || !alive(u) || !selectable(ctx,u,v) || f.busyUntil>ctx.t ||
      u.stepUntil>ctx.t || u.stun>ctx.t || ctx.D(u,v)>u.range)return;
    const required=cost(ctx,u);
    if(required>0 && u.mana>=required && ctx.t>f.manaAt){
      skill(ctx,u,v);
      return;
    }
    // The first in-range update begins the windup at local time 0. The
    // upstream Champion._release samples AS at launch for the next shot;
    // round each exact release to a tick, rather than rounding each period.
    const period=T/OT.speed(u,0), elapsed=f.elapsed++;
    if(f.release===null){
      // Only Gragas has a variable AS buff among these eight. Apply the
      // pinned build's .47 s launch and 1.2607 s clip, as in Timing._stretched.
      f.release=u.en==='Gragas'
        ? Math.ceil(.47*Math.max(T,Math.round(period)/1.2607)-.06)
        : timing[u.en][0];
    }
    if(elapsed<Math.round(f.release))return;
    f.release+=period;
    const bonus=u.en==='KSante'&&u.heartsteelBias?stat(u,[.5,.75,1.2],'HeartsteelStan_ArmorMRPercentDamageOnAttack')*
      (ctx.resist?ctx.resist(u,'physical')+ctx.resist(u,'magic'):u.armor+u.mr):0;
    v=ctx.pickAttack?.(u,v)??v;
    const id=++u.autos,extra=ctx.attack?.(u,id,1,v)??0;
    ctx.hit(u,v,u.ad*ad(u)+bonus,'physical','attack',.25,1.4,id);
    mana(ctx,u,5+extra);
    if(u.en==='Gragas'&&f.gragasUntil>ctx.t)
      ctx.hit(u,v,kd(u)*(.06*u.max+(u.displayStar===4?u.fourth.DamageAP:stat(u,[60,80,100]))*ap(u)),'magic');
  }
  const Front=Object.freeze({init,tick,act,taken,reduce});
  if(typeof module==='object'&&module.exports)module.exports=Front;
  else root.Front=Front;
})(globalThis);
