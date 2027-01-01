// Single-unit timing adapter for the 19.2b Qiyana reference and this loadout.
// Movement, collision, and Green's heal on actual damage are board-side.
(function(root){
  'use strict';
  const ring = ['Red','Green','Blue'];
  const referenceColour = t => ring[Math.floor(t / 45) % 3];

  // Pull both calibrated wave strengths from the original trace. The built-in
  // colour at each cast determines which sample includes the 20% Red bonus.
  // This avoids multiplying an already boosted or already rounded hit again.
  const samples = new WeakMap();
  function templates(ref){
    if (samples.has(ref)) return samples.get(ref);
    const autos = [], waves = [], normal = [], red = [];
    for (const h of ref.hits) {
      if (h[4] === 'attack') autos.push(h);
      if (h[4] !== 'spell') continue;
      if (h[1] === 0) waves.push(h);
      const cast = ref.casts[waves.length-1];
      const sample = referenceColour(cast) === 'Red' ? red : normal;
      if (!sample[h[1]]) sample[h[1]] = {hit:h, delay:h[0]-cast};
    }
    if (!autos.length || !normal[0] || !normal[1] || !red[0] || !red[1] ||
        ref.maxMana !== 36.8 || !ref.items.includes('KDAEmblem')) {
      throw Error('Expected the original 19.2b Qiyana K/DA reference');
    }
    const result = {autos,waves,normal,red};
    samples.set(ref,result);
    return result;
  }

  // offset = fixed delay in ticks, or a monotone local tick -> fight tick
  // function. pick(epoch) must return the resolved Red/Green/Blue for the
  // 1.5 s epoch (resolve a gold ring's combat effect in the caller).
  function QiyanaSchedule(ref, offset=0, pick=null){
    const {autos,waves,normal,red} = templates(ref);
    const world = typeof offset === 'function' ? offset : t => t + offset;
    const sustained = Math.round((ref.as - .36) * 100) / 100;
    const period = time => {
      const bonus = time >= 480 ? 0 : .36 * (1 - Math.floor((time % 240)/7.5)/32);
      return 30 / (sustained + bonus);
    };
    // First local tick of the second K/DA song. The reduced threshold alone
    // can fill the bar even when no attack landed.
    let lo=0, hi=240;
    while (lo < hi) {
      const mid=(lo+hi)>>1;
      if (world(mid) < 240) lo=mid+1;
      else hi=mid;
    }
    const cost = t => t < lo ? 36.8 : 33.856;
    const end = 60*30, windup = autos[0][0];
    const attacks=[], casts=[], colours=[], hits=[];
    let exact=windup, attack=exact, cast=Infinity, refund=Infinity, song=lo, mana=0;
    while (true) {
      const t = Math.min(attack, cast, refund, song);
      if (t >= end) break;
      if (t === song) song = Infinity;
      if (t === refund) { mana += 10; refund = Infinity; }
      if (t === cast) {
        const time = world(t);
        const colour = pick ? pick(Math.floor(time/45)) : referenceColour(time);
        if (!ring.includes(colour)) throw Error('Expected Red, Green or Blue');
        const index = casts.length;
        casts.push(t);
        colours.push(colour);
        mana -= cost(t);
        if (colour === 'Blue') refund = t + 26;
        // Both contacts of a wave share a single crit roll. When the chosen
        // sequence adds a cast, use a new ID outside the original ID range.
        const group = waves[index]?.[7] ?? 20001 + index;
        for (const {hit,delay} of (colour==='Red' ? red : normal)) {
          if (t + delay < end) hits.push([t+delay,...hit.slice(1,7),group]);
        }
        cast = Infinity;
        // 34-tick action lock and a fresh 9-tick windup. No passive mana
        // regeneration and no refund can by itself fill this bar during lock.
        attack = exact = t + 34 + windup;
      } else if (t === attack) {
        const index = attacks.length;
        attacks.push(t);
        const group = autos[index]?.[7] ?? 30001 + index;
        hits.push([t,...autos[0].slice(1,7),group]);
        mana += 10;
        exact += period(world(t));
        attack = Math.round(exact);
      }
      if (mana >= cost(t) && cast === Infinity) cast = t+1;
    }
    return {...ref,hits,casts,attacks,colours};
  }
  if (typeof module === 'object' && module.exports) module.exports = QiyanaSchedule;
  else root.QiyanaSchedule = QiyanaSchedule;
})(globalThis);
