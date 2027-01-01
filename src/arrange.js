// Manual, pre-combat placement. Coordinates are in the 748 x 704 logical
// space used by view.js, after undoing the canvas scale and offsets.
(function(root) {
  'use strict';
  const valid = p => p && Number.isInteger(p.c) && p.c>=0 && p.c<7 &&
    Number.isInteger(p.r) && p.r>=0 && p.r<8;
  const key = p => 7*p.r+p.c;
  function move(roster,index,to) {
    if (!Array.isArray(roster) || !Number.isInteger(index) || index<0 ||
        index>=roster.length || !valid(to)) return roster;
    const from=roster[index];
    if (!valid(from) || key(from)===key(to)) return roster;
    const occupied=new Map();
    for (let i=0;i<roster.length;i++) {
      const u=roster[i];
      if (!valid(u) || Math.floor(u.r/4)!==u.team || occupied.has(key(u))) return roster;
      occupied.set(key(u),i);
    }
    const j=occupied.get(key(to));
    // The input is JSON roster data. Keep nested item/config arrays isolated
    // from the saved roster and preserve stable unit indexes even on a swap.
    const result=typeof structuredClone==='function' ? structuredClone(roster) :
      JSON.parse(JSON.stringify(roster));
    function place(p,where){
      p.c=where.c;p.r=where.r;p.team=Math.floor(where.r/4);
      if(p.en==='KSante')p.id='ksante'+(p.team+1);
    }
    place(result[index],to);
    if (j!==undefined)place(result[j],from);
    return result;
  }

  function pick(x,y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const radius=53, sqrt3=Math.sqrt(3);
    // Adjacent rows overlap vertically. Test the nearest column in each
    // possible row against all six sides rather than snapping gutters.
    for (let r=0;r<8;r++) {
      const dy=Math.abs(y-(61+83.14*r));
      if (dy>radius) continue;
      const left=62+48*(r%2);
      const c=Math.round((x-left)/96);
      if (c<0 || c>=7) continue;
      const dx=Math.abs(x-(left+96*c));
      if (dx<=radius*sqrt3/2 && dy+dx/sqrt3<=radius)
        return {c:c || 0,r}; // canonicalize Math.round(-0.1) to +0
    }
    return null;
  }
  const Arrange=Object.freeze({move,pick});
  if (typeof module!=='undefined' && module.exports) module.exports=Arrange;
  else root.Arrange=Arrange;
})(globalThis);
