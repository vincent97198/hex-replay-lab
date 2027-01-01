// Two-star Smeech analysis for the pictured loadout and 19.2b.
// Match the reference timer/lock interpretation in set19champs.py:Smeech.
// The tooltip alone does not establish the precise live-game lock window.
(function(root){
  'use strict';
  const T=30;
  const up=seconds=>Math.ceil(seconds*T-.06);
  const cache=new WeakMap();
  function templates(ref){
    if(cache.has(ref))return cache.get(ref);
    const autos=ref.hits.filter(h=>h[4]==='attack');
    const spells=ref.hits.filter(h=>h[4]==='spell');
    // A spin hits all four reference dummies. Each of the four subsequent
    // strikes has a variable Beat component, then a fixed main component.
    if(ref.stars!==2 || ref.targets!==4 || !ref.items.includes('GuinsoosRageblade') ||
       !autos.length || spells.length<6 || spells[4][0]!==spells[5][0]){
      throw Error('Expected the two-star 19.2b Smeech reference');
    }
    const values={autos,spin:spells[0][2]*2,strike:spells[5][2]*2};
    cache.set(ref,values);
    return values;
  }

  function init(u){
    if(u.id!=='smeech')return;
    const profile=templates(u.trace);
    u.sm={profile,busyUntil:0,manaUntil:0,ready:Infinity,
      windup:profile.autos[0][0],local:0,next:profile.autos[0][0],
      autoIndex:0,beatsFrom:0,sequence:null,as:u.trace.as};
    u.mana=0;
  }

  function start(ctx,u,v){
    const s=u.sm;
    // CT_Smeech19_ASToTotalStrikeTime, then the animation's final Strike
    // and Unlock fractions. Speed is sampled once when the cast begins.
    const ratio=Math.max(0,Math.min(1,(s.as-1)/(5.099999904632568-1)));
    const duration=(2-.5*ratio)/4;
    const step=up(.6322/.6356*duration);
    const startStrike=ctx.t+up(1.0885);
    s.manaUntil=startStrike+4*step;
    s.busyUntil=s.manaUntil+1;
    // Each auto contributes a uniform 1..4. With >=1 roll the sum mod 4
    // is uniform too. The Python model uses E[(sum + sum%4)/4].
    const beats=s.beatsFrom ? (2.5*s.beatsFrom+1.5)/4 : 0;
    // Same two-decimal training-dummy precision as each exported hit.
    const beatDamage=Math.round(15*beats*u.trace.adMult*u.trace.amp/2*100)/100*2;
    s.sequence={v,spin:ctx.t+up(.7235),remaining:4,beatDamage,
      next:startStrike+up(.2781/.6356*duration),step};
    s.beatsFrom=0;s.local=0;s.next=s.windup;
    s.ready=Infinity;u.mana=0;
    ctx.cast(u,v); // The board handles the delayed shield and cast event.
  }

  function tick(ctx,u){
    const s=u.sm;
    if(!s || u.hp<=0)return;
    const elapsed=ctx.t-1;
    // Rageblade stacks each elapsed second, even during a cast or a walk.
    // Reference AS includes Rageblade +10% and the flat 2 Slayer +20%.
    s.as=Math.min(5,u.trace.as+.9*.07*Math.floor(elapsed/T));
    // ResourcePerSecond is blocked by the mana lock, not by movement.
    // If the bar fills while unable to act, hold a single ready cast.
    if(elapsed>0 && elapsed%T===0 && ctx.t>=s.manaUntil && u.mana<4){
      if(++u.mana===4)s.ready=ctx.t+1;
    }
    const q=s.sequence;
    if(!q)return;
    // Once launched these effects resolve on world time, even under CC.
    const spell=(p,n)=>ctx.hit(u,p,n,'physical','spell',0,1,null);
    if(ctx.t===q.spin){
      for(const p of ctx.alive)if(p.team!==u.team&&p.hp>0&&ctx.D(u,p)<=2)spell(p,s.profile.spin);
    }
    if(ctx.t!==q.next)return;
    // Local targeting policy: if the primary is gone, another adjacent
    // visible enemy may be hit. A strike with nobody in reach is lost.
    const valid=p=>p && p.team!==u.team && p.hp>0 && !p.untargetable && ctx.D(u,p)===1;
    if(!valid(q.v)){
      q.v=ctx.alive.filter(valid).sort((a,b)=>(a.tie??a.i)-(b.tie??b.i))[0];
    }
    if(q.v){
      if(q.beatDamage)spell(q.v,q.beatDamage);
      spell(q.v,s.profile.strike);
    }
    if(--q.remaining===0)s.sequence=null;
    else q.next+=q.step;
  }

  function act(ctx,u,v){
    const s=u.sm;
    if(!s || u.hp<=0 || ctx.t<s.busyUntil || ctx.t<u.stepUntil || ctx.t<u.stun ||
       !v || v.hp<=0 || v.team===u.team || v.untargetable || ctx.D(u,v)!==1)return;
    if(ctx.t>=s.ready){start(ctx,u,v);return}
    // Attack recovery pauses during movement; fractional timing carries
    // across consecutive swings, and resets after a complete channel.
    if(s.local++ < Math.round(s.next))return;
    const auto=s.profile.autos[0], i=s.autoIndex++;
    const group=s.profile.autos[i]?.[7]??40001+i;
    ctx.hit(u,v,auto[2]*2,auto[3],auto[4],auto[5],auto[6],group);
    s.beatsFrom++;
    s.next+=T/s.as;
  }
  const Smeech=Object.freeze({init,tick,act});
  if(typeof module==='object'&&module.exports)module.exports=Smeech;
  else root.Smeech=Smeech;
})(globalThis);
