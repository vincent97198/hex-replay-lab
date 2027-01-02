// The combat clock remains at 30 Hz. All sessions, including the worker
// evaluations, use the same shared, immutable samples. See docs/overtime.md.
(function(root){
'use strict';
const tps=30,start=30*tps,end=45*tps,immunity=38*tps;
// AttackSpeed and FinalDamageMultiplier, 19.2 (6144448) overtimeStats.
// Use the actual sampled values, which differ slightly from powers of 1.1.
const multipliers=[1.1,1.21,1.331,1.4641,1.61051,1.771,1.9481,2.1428,2.35708,
  2.5927,2.8512,3.1361,3.443,3.7873,4.16603];
const states=multipliers.map((mult,i)=>{
  const recovery=Math.max(3,9-i)/10;
  const immune=start+i*tps>=immunity;
  return Object.freeze({stack:i+1,mult,recovery,immune,cc:immune?0:recovery,move:700});
});
function at(t){
  if(t<start||t>end)return null;
  // The frame at 45.00 resolves the final impacts, never a sixteenth stack.
  return states[Math.min(states.length-1,Math.floor((t-start)/tps))];
}
function speed(u,min=.05){
  if(u.dummy)return 0;
  if(u.gear?.silvermere)return .5;
  if(u.en==='Jhin')return u.displayStar===4?(u.fourth?.BaseAttackSpeed??1.04):u.star===3?1.04:.84;
  return Math.min(5,Math.max(min,u.as*(u.speedFactor??1)*(u.ot?.mult??1)));
}
function ccTicks(ot,ticks){
  if(!ot||ticks<=0)return ticks;
  if(ot.immune)return 0;
  return Math.ceil(ticks*ot.cc-1e-8);
}
function apply(u,ot){
  u.ot=ot;
  // CC immunity at 38s is a community observation, not a duration modifier.
  if(ot?.immune){u.stun=0;u.taunt=null;u.slowUntil=0}
}
const Overtime=Object.freeze({tps,start,end,immunity,at,speed,ccTicks,apply});
if(typeof module==='object')module.exports=Overtime;
else root.Overtime=Overtime;
})(globalThis);
