// A pointy-top 7 by 8 board. Row 1 is half a hex to the right of row 0.
(function (root) {
  'use strict';

  const W = 7, H = 8, N = W * H;
  const index = p => p.r * W + p.c;
  const valid = p => p && Number.isInteger(p.c) && Number.isInteger(p.r) &&
    p.c >= 0 && p.c < W && p.r >= 0 && p.r < H;
  const live = p => valid(p) && (p.hp == null || p.hp > 0);
  const enemy = (unit, p) => live(p) && !p.untargetable && p.team !== unit.team;
  const reachOf = unit => Math.max(1, Math.floor(unit.range || 1));
  const point = i => ({ c: i % W, r: Math.floor(i / W) });

  // Convert odd-row offsets to axial coordinates before measuring distance.
  function distance(a, b) {
    const dq = a.c - Math.floor(a.r / 2) - b.c + Math.floor(b.r / 2);
    const dr = a.r - b.r;
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
  }

  const cells = Array.from({ length: N }, (_, i) => point(i));
  const dist = cells.map(a => Uint8Array.from(cells, b => distance(a, b)));
  const edges = dist.map(row => cells.map((_, i) => i).filter(i => row[i] === 1));

  function neighbors(a) {
    return valid(a) ? edges[index(a)].map(point) : [];
  }

  // Riot 15.1: classes resolve equal-distance ties only. TW splits the
  // middle group, whereas EN puts all four in the same tier.
  const roles=['Tank','Fighter','Marksman','Caster','Specialist','Assassin'];
  const classOf=p=>roles.find(k=>p.role?.includes(k))||'';
  const title=p=>['坦克','鬥士','射手','法師','專家','刺客'][roles.indexOf(classOf(p))]||'其他';
  function rank(p,mode='en'){
    const i=roles.indexOf(classOf(p));
    if(i<0)return 1;
    return mode==='en' && i>0 && i<5 ? 1 : i;
  }
  function compare(u,a,b){
    return distance(u,a)-distance(u,b) || rank(a,u.policy)-rank(b,u.policy)
      || (u.order?.[a.i]??a.tie??0)-(u.order?.[b.i]??b.tie??0) || (a.id<b.id?-1:a.id>b.id?1:0);
  }
  // Pick the nearest reachable opponent first. A route is allowed to go
  // around a blocker, but never through one or through the target.
  function search(unit, targets, alive){
    if(live(unit))for(const target of targets.sort((a,b)=>compare(unit,a,b))){
      const path=walk(unit,target,alive);
      if(path)return {target,path};
    }
    return {target:null,path:null};
  }
  function walk(unit,target,alive) {
    const start=index(unit),goal=index(target),reach=reachOf(unit);
    if(dist[start][goal]<=reach)return [];
    const prev=new Int8Array(N).fill(-1);
    for(const p of alive)if(live(p))prev[index(p)]=-2;
    prev[goal]=-2;
    prev[start]=start;
    const queue=[start];
    for(let k=0;k<queue.length;k++){
      const here=queue[k];
      for(const to of edges[here]){
        if(prev[to]!==-1)continue;
        prev[to]=here;
        if(dist[to][goal]<=reach){
          const path=[];
          for(let i=to;i!==start;i=prev[i])path.push(point(i));
          return path.reverse();
        }
        queue.push(to);
      }
    }
    return null;
  }

  function route(unit, target, alive) {
    if (!live(target) || target.untargetable || !live(unit) || index(unit) === index(target)) return null;
    return search(unit, [target], alive).path;
  }

  function find(unit, alive) {
    return search(unit, alive.filter(p => enemy(unit, p)), alive);
  }

  function choose(unit, alive, previousTarget, wasInRange) {
    if (!live(unit)) return { target: null, path: null };
    const id = previousTarget?.id ?? previousTarget;
    // Within a live fight duplicates can share a champion ID. Reacquiring
    // by ID after a dash could silently swap a valid lock to another copy.
    const previous = previousTarget?.i!=null&&previousTarget.live
      ? (alive.includes(previousTarget)&&enemy(unit,previousTarget)?previousTarget:null)
      : id == null ? null : alive.find(p => p.id === id && enemy(unit, p));
    if (!previous) return find(unit, alive);
    const reach = reachOf(unit);
    const d = distance(unit, previous);
    if (d <= reach) return { target: previous, path: [] };

    // A new enemy already in range has priority over chasing a displaced
    // target. Only allow a one-step chase on the tick it left attack range.
    const fresh = find(unit, alive);
    if (fresh.path?.length === 0 || wasInRange !== true || d !== reach + 1) return fresh;
    for (const to of edges[index(unit)]) {
      if (dist[to][index(previous)] > reach) continue;
      if (!alive.some(p => live(p) && index(p) === to)) {
        return { target: previous, path: [point(to)] };
      }
    }
    return fresh;
  }

  const Hex = Object.freeze({ distance, neighbors, route, find, choose, rank, title, compare });
  if (typeof module !== 'undefined' && module.exports) module.exports = Hex;
  else root.Hex = Hex;
})(globalThis);
