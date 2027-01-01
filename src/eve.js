// Reschedule only the 19.2b three-star Evelynn reference, with the listed
// Nashor's Tooth, Deathcap and Hand of Justice. No changes to damage amounts.
(function(root) {
  'use strict';
  // offset is a fixed delay in ticks, or a monotone callback mapping local
  // action tick -> world tick. K/DA follows world time, while attack starts,
  // mana regen and locks follow the active fighter clock. The initial 7 ticks
  // already include the opening dash, so do not add that delay twice.
  function EveSchedule(reference, isCrit, offset=0) {
    const auto = reference.hits.find(h => h[4] === 'attack');
    const strikes = reference.hits.filter(h => h[4] === 'spell');
    const first = strikes[0]?.[0];
    const cone = strikes.filter(h => h[0] === first);
    if (!auto || !cone.length || !reference.items.includes('NashorsTooth')) {
      throw Error('Expected the S19 Evelynn + Nashor reference trace');
    }
    const hits = [], casts = [], attacks = [];
    const end = 60 * 30, skillDelay = first - reference.casts[0];
    // K/DA: 9 stars, tier 7. Simulate both 8 s windows with the upstream
    // 0.25 s steps. Cost modifiers compound. Keep mana overflow on cast.
    const kda = reference.maxMana === 36.8;
    const world = typeof offset === 'function' ? offset : t => t + offset;
    // Stage 1–2, 3, 4, 5+ fighter role +5%, +10%, +20%, +30%. The
    // exported opening attack speed includes the first K/DA pulse.
    const sustained = Math.round(((reference.as ?? 1.08) - (kda ? .36 : 0)) * 100) / 100;
    // Find the exact local tick of the second song, including if crossing
    // that boundary during a pause. It can fill the mana bar between hits.
    let trigger = Infinity;
    if (kda) {
      let lo = 0, hi = 240;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (world(mid) < 240) lo = mid + 1;
        else hi = mid;
      }
      trigger = lo;
    }
    const cost = t => !kda ? 40 : t < trigger ? 36.8 : 33.856;
    function period(t) {
      const globalTick = world(t);
      if (!kda || globalTick >= 480) return 30 / sustained;
      const step = Math.floor((globalTick % 240) / 7.5);
      return 30 / (sustained + .8 * .45 * (1 - step / 32));
    }
    // After each cast the engine starts a fresh melee attack. Its wind-up
    // uses the rounded period at that tick, capped by the unlock time.
    function windup(t) {
      const ratio = Math.min(1, Math.round(period(t)) / (30 * .932));
      return Math.ceil(30 * .3514 * ratio - .06);
    }
    let mana = 0, regenIndex = 1, unlocked = 0, cast = Infinity;
    let exact = 7 + windup(7), attack = exact, song = trigger;
    while (true) {
      const regen = Math.ceil(regenIndex * 7.5);
      const t = Math.min(attack, regen, cast, song);
      if (t >= end) break;
      if (t === song) song = Infinity;
      if (t === regen) {
        regenIndex++;
        if (t >= unlocked) mana += .25;
      }
      if (t === cast) {
        casts.push(t);
        if (t + skillDelay < end) for (const h of cone) {
          // Renegade permits spell crits. Their IDs never collide with
          // auto rolls, and only critical autos proc Nashor's Tooth.
          const spellId = 10001 + (casts.length - 1) * 6 + h[1];
          hits.push([t + skillDelay, h[1], h[2], h[3], h[4], h[5], h[6], spellId]);
        }
        mana -= cost(t);
        cast = Infinity;
        unlocked = t + 18;
        attack = exact = t + 19 + windup(t + 19);
      } else if (t === attack) {
        const id = attacks.push(t);
        hits.push([t, auto[1], auto[2], auto[3], auto[4], auto[5], auto[6], id]);
        // DA_NashorsTooth GE_NashorsTooth_Mana adds two on a critical auto.
        mana += 12 + (isCrit(id) ? 2 : 0);
        exact += period(t);
        attack = Math.round(exact);
      }
      // A newly full bar is eligible on the following tick, before attacking.
      if (mana >= cost(t) && cast === Infinity) cast = t + 1;
    }
    return {...reference, hits, casts, attacks};
  }
  if (typeof module === 'object' && module.exports) module.exports = EveSchedule;
  else root.EveSchedule = EveSchedule;
})(globalThis);
