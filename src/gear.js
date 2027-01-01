// 19.2b, the fixed loadouts in units.json. Trace damage includes static items,
// high-HP Justice, Giant Slayer against a tank and time-based item stacks.
// Only adjust those where the live state differs from the reference fight.
(function (root) {
  'use strict';
  const T = 30;
  const item = {
    '石像鬼磐核': 'plate', '振奮盔甲': 'visage', '離子星火': 'spark',
    '日炎斗篷': 'sunfire', '黑魔禁書': 'morello', '巨人殺手': 'giant',
    '夜色緣界': 'edge', '正義手套': 'justice', '殺戮者徽章': 'slayer',
    '大天使之杖': 'archangel',
  };

  function init(u) {
    const g = u.gear = {};
    for (const name of u.items || []) {
      const k = item[name];
      if (k) g[k] = (g[k] || 0) + 1;
    }
    u.gearHiddenUntil = 0;
    u.ap ??= 1;
    u.speedFactor ??= 1;
    u.adFactor ??= 1;
    u.manaRegen ??= 0;
    u.drain ??= 0;
    // units.json already includes flat HP, armor and MR, as well as Sunfire's
    // 8% max HP (rounded). The caster export includes Slayer emblem AS.
    // Tank item stats absent from the single-attacker catalog:
    // https://tftraits.com/items/{spirit-visage,ionic-spark,slayer-emblem}
    if (g.visage) u.manaRegen += 2;
    if (g.spark) u.ap += .15;
    if (g.slayer) {
      u.armor += 20;
      u.mr += 20;
    }
  }

  // DA_Morellonomicon.GE_Burn: one instance, t+1 s first damage, no
  // period reset on refresh. Keep the source even after its death.
  function burning(ctx, v) {
    return !!v.gear?.burn && v.gear.burn.until >= ctx.t;
  }
  function ignite(ctx, u, v) {
    const next = burning(ctx, v) ? v.gear.burn.next : ctx.t + T;
    v.gear.burn = {source: u, next, until: ctx.t + 10*T};
  }

  function sparkNear(ctx, source, target) {
    return source.gear?.spark && source.hp > 0 && source.team !== target.team &&
      ctx.D(source, target) <= 2;
  }
  function shredded(ctx, v) {
    return ctx.alive.some(p => sparkNear(ctx, p, v));
  }
  function debuffed(ctx, v) {
    return burning(ctx, v) || shredded(ctx, v);
  }

  // 19.2b DA_EdgeOfNight.script_effects.GE_EdgeOfNight_MinHealthBuff
  // sets HealthMin=0.4*HealthMax until the first trigger. Apply this floor
  // to the simultaneous packet after shields, before overkill attribution.
  function loss(u, incoming) {
    const floor = u.gear.edge && !u.gear.edgeUsed ? .4*u.max : 0;
    return Math.min(Math.max(0,u.hp-floor), Math.max(0,incoming));
  }
  function afterDamage(ctx, u) {
    const g = u.gear;
    if (g.edge && !g.edgeUsed && u.hp>0 && u.hp <= .4*u.max+1e-8) {
      g.edgeUsed = true;
      // GE_EdgeOfNight_Untargetable grants both UntargetableByEnemies
      // and InvulnerableToEnemies. hit() gates all hostile damage for 1s.
      u.gearHiddenUntil = ctx.t + T;
      u.untargetable = true;
      u.stun = 0;
      u.taunt = null;
      u.captivatedUntil = 0;
      g.burn = null;
      ctx.hp(u, (u.max-u.hp)*.15);
      ctx.evt('gear', u, u, {why:'夜色緣界 · 淨化與隱身'});
    }
  }
  function tick(ctx, u) {
    const g = u.gear, t = ctx.t;
    if (u.hp <= 0) return;
    // Also handle non-hit HP changes (e.g. max-health theft).
    if (g.edge) afterDamage(ctx,u);
    if (g.burn && g.burn.until < t) g.burn = null;
    if (g.burn && g.burn.next <= t) {
      g.burn.next += T;
      ctx.hit(g.burn.source, u, .01*u.max, 'true', 'item');
    }
    if (t > 0 && t % T === 0 && g.visage) ctx.hp(u, (u.max-u.hp)*.02);
    if (t > 0 && t % (2*T) === 0 && g.sunfire) {
      // Sunfire's exact target lottery is unpublished. Prefer fresh targets,
      // then the earliest expiration, distance and a stable tie draw.
      const v = ctx.alive.filter(p => p.hp>0 && p.team!==u.team && !p.untargetable &&
        !(p.gearHiddenUntil > t) && ctx.D(u,p)<=2).sort((a,b) =>
          (a.gear.burn?.until || 0) - (b.gear.burn?.until || 0) ||
          ctx.D(u,a)-ctx.D(u,b) || (a.tie || 0) - (b.tie || 0))[0];
      if (v) {
        ignite(ctx,u,v);
        ctx.evt('gear', u, v, {why:'日炎斗篷 · 灼燒與重創'});
      }
    }
  }

  function cast(ctx, u) {
    if (/_(Time|Ammo)$/.test(u.role)) return;
    const spent = ctx.maxMana ? ctx.maxMana(u) : u.maxMana;
    if (!(spent > 0)) return;
    for (const source of ctx.alive) if (sparkNear(ctx,source,u)) {
      ctx.hit(source,u,1.5*spent,'magic','item');
      ctx.evt('gear',source,u,{why:'離子星火 · 施法反擊'});
    }
  }

  function onDamage(ctx,u,v,value,dtype,kind) {
    if (kind === 'item' || value <= 0) return;
    if (u.gear.morello && v.hp > 0) ignite(ctx,u,v);
    if (u.gear.justice && u.hp > 0) u.drain += value*((u.beforeImpact??u.hp) < .5*u.max ? .24 : .12);
  }

  function out(ctx,u,v,raw,dtype,kind) {
    if (kind === 'item') return raw;
    const g = u.gear;
    // Giant Slayer adds .15 Damage Amp on top of all existing amp.
    if (g.giant && !/Tank/.test(v.role)) {
      const amp = u.trace?.amp ?? 1.30;
      raw *= (amp-.15)/amp;
    }
    // The build gives two mutually exclusive effects. Keep exact equality
    // in the high-health state, matching the choice used for omnivamp.
    if (g.justice && u.hp < .5*u.max) {
      // Evelynn's autos scale only with AD, her strike only with AP.
      // Deathcap multiplies the lost 18 AP by 1.15.
      if (kind === 'attack') raw *= 1-.18/(u.trace?.adMult ?? 1.36);
      else if (dtype === 'magic') raw *= 1-(.18*1.15)/(u.trace?.ap ?? 2.2765);
    }
    if (g.archangel && dtype === 'magic' && kind !== 'attack') {
      // Combat time continues during walks, windups and crowd control.
      const base = u.trace?.ap ?? 1.50;
      const simulated = Math.floor(u.clock/(5*T));
      const actual = Math.floor(ctx.t/(5*T));
      raw *= (base+.2*actual)/(base+.2*simulated);
    }
    // Slayer emblem: linear interpolation of the stated maximum is a model
    // assumption. The underlying curve isn't in the published build.
    if (g.slayer) raw *= 1+.40*Math.max(0,1-v.hp/v.max);
    return raw;
  }

  function resist(ctx,u,v,base,dtype) {
    if (v.gear.plate) {
      let count = 0;
      for (const p of ctx.alive) if (p.hp>0 && p.team!==v.team && p.target===v) count++;
      base += 10*v.gear.plate*count;
    }
    if (dtype === 'magic' && shredded(ctx,v)) base *= .70;
    return base;
  }

  function reduce(ctx,v,n,dtype) {
    return v.gear.visage && dtype !== 'true' ? n*.9 : n;
  }
  function heal(ctx,u,n) {
    return burning(ctx,u) ? n*.67 : n;
  }
  const Gear = Object.freeze({init,tick,cast,loss,afterDamage,onDamage,out,resist,reduce,heal,
                              burning,shredded,debuffed});
  if (typeof module !== 'undefined' && module.exports) module.exports = Gear;
  else root.Gear = Gear;
})(globalThis);
