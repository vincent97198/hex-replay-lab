// Fixed-board interaction adapters for the 19.2b reference damage records.
(function(root){
'use strict';
const H = typeof module==='object'?require('./hex.js'):root.Hex;
const flights=typeof module==='object'?require('./flights.json'):FLIGHTS;
const D=H.distance,cell=u=>({c:u.c,r:u.r});
const grid=Array.from({length:56},(_,k)=>({r:Math.floor(k/7),c:k%7}));
const xy=p=>[215*(p.c+(p.r%2)*.5),215*p.r*Math.sqrt(.75)];
function ray(from,to,pool,width,length,lower=0){
  const [x,y]=xy(from),[tx,ty]=xy(to), dx=tx-x,dy=ty-y,len=Math.hypot(dx,dy);
  if(!len)return [];
  const found=[];
  for(const p of pool){
    const [px,py]=xy(p), vx=px-x,vy=py-y;
    const a=(vx*dx+vy*dy)/len, off=Math.abs(vx*dy-vy*dx)/len;
    if(a>=lower-1e-7 && a<=length+1e-7 && off<=width+1e-7)found.push({p,a});
  }
  return found.sort((a,b)=>a.a-b.a||a.p.i-b.p.i);
}
function wave(u,v,pool){
  const [x,y]=xy(u),[tx,ty]=xy(v);
  return ray(u,v,pool,220,Math.hypot(tx-x,ty-y)+2*214.5).map(x=>x.p);
}
function castWave(ctx,u,v,primary,secondary,colour){
  // No-move cast: original target, origin, direction, and intersected cells
  // are sampled together. One delayed contact per enemy, never re-aim.
  const [x,y]=xy(u),[vx,vy]=xy(v),fire=ctx.t+12;
  const near=ctx.alive.filter(p=>p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t));
  const hits=ray(u,v,near,220,Math.hypot(vx-x,vy-y)+2*214.5);
  ctx.evt('wave',u,v,{colour,targets:hits.map(({p})=>p.i)});
  for(const {p,a} of hits){
    const row=p===v?primary:secondary;
    if(!row)continue;
    const dt=Math.max(0,Math.ceil((a-50)*30/1200-.06));
    (ctx.queue[fire+dt]??=[]).push({u,v:p,row,at:fire,wave:true});
  }
}
// Qiyana has separate Move / NoMove chronos. The landing choice is a
// heuristic: keep the current hex on ties, move only for more line contacts.
function dashWave(ctx,u,v,primary,secondary,colour){
  const enemies=ctx.alive.filter(p=>p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t));
  // No official width is documented. The live board defaults to one hex
  // across, including only centers within half a hex of the ray. The
  // numerical adapter's 220-unit half-width stays available for comparison.
  const width=u.waveWidth===220?220:107.25;
  const count=from=>{
    const [x,y]=xy(from),[tx,ty]=xy(v);
    return ray(from,v,enemies,width,Math.hypot(tx-x,ty-y)+2*215).length;
  };
  let best=count(u),dest=null;
  const options=H.neighbors(v).filter(p=>D(u,p)<=2&&!ctx.alive.some(q=>q.hp>0&&!D(p,q)));
  options.sort((a,b)=>D(u,a)-D(u,b)||a.r-b.r||a.c-b.c);
  for(const p of options){
    const n=count(p);
    if(n>best){best=n;dest=p}
  }
  if(dest){
    ctx.move(u,dest,true);u.move.duration=12;u.stepUntil=ctx.t+12;u.path=[];
  }
  const fire=ctx.t+(dest?24:12);
  const aim=cell(v);
  // Lock at release. A target that dies in the windup leaves its original
  // aim point; the blade never turns after it has left the caster.
  (ctx.queue[fire]??=[]).push({release:now=>{
    if(u.hp<=0)return;
    const from=cell(u),to=v.hp>0?cell(v):aim;
    if(!D(from,to))return;
    const pool=now.alive.filter(p=>p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>now.t));
    const [x,y]=xy(from),[tx,ty]=xy(to);
    const hits=ray(from,to,pool,width,Math.hypot(tx-x,ty-y)+2*215);
    now.evt('wave',u,v,{colour,from,to,width,gold:!!u.gold,dashed:!!dest,targets:hits.map(h=>h.p.i)});
    for(const {p,a} of hits){
      const row=p===v?primary:secondary;
      const eta=fire+Math.max(0,Math.ceil((a-50)*30/1200-.06));
      if(row)(now.queue[eta]??=[]).push({u,v:p,row,at:fire,wave:true});
    }
  }});
  return !!dest;
}
function pierce(u,v,pool){return ray(u,v,pool,150,3000,.0001)}
// Select an unoccupied adjacent landing without replacing an ally. The
// published simulator has static dummies and no general-purpose dash AI.
// Count enemies on the potential ray; preserve the no-dash case on ties.
function lineStep(ctx,u,v,max,width,reach,ticks,always=false){
  if(!ctx.move||!v||v.hp<=0||ctx.t<u.stepUntil)return false;
  const enemies=ctx.alive.filter(p=>p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t));
  const count=p=>ray(p,v,enemies,width/2,215*reach,.0001).length;
  const cells=H.neighbors(v).filter(p=>D(u,p)>0&&D(u,p)<=max&&
    !ctx.alive.some(other=>other.hp>0&&D(other,p)===0));
  const ranked=cells.map(p=>({p,n:count(p)})).sort((a,b)=>
    b.n-a.n||D(u,b.p)-D(u,a.p)||a.p.r-b.p.r||a.p.c-b.p.c);
  if(!ranked.length||ranked[0].n<count(u)||(!always&&ranked[0].n===count(u)))return false;
  ctx.move(u,ranked[0].p,true);
  if(u.move)u.move.duration=ticks;
  u.stepUntil=ctx.t+ticks;u.path=[];
  return true;
}

// A trick shot is a new impact, not the damage of an already rolled crit.
// Use a fresh roll on each bounce and propagate the relative on-hit weight.
// Endpoint selection follows layout.ricochet (fresh, then previously hit).
function trickContact(ctx,u,v,amount,type,kind,p,m,group,launch,meta,velocity,seen=[],depth=0){
  if(!v||v.hp<=0||v.gearHiddenUntil>ctx.t||(kind==='attack'&&v.untargetable))return;
  const effect={onHit:kind==='attack'?1:0,shot:group,...meta,skipRicochet:true};
  ctx.hit(u,v,amount,type,kind,p,m,group,launch,effect);
  if(!u.trickshot||depth>=(u.synergies?.Trickshot>=4?2:1))return;
  const pool=ctx.alive.filter(a=>a!==v&&a.team!==u.team&&a.hp>0&&
    !(a.gearHiddenUntil>ctx.t)&&(kind!=='attack'||!a.untargetable));
  const to=pool.sort((a,b)=>Number(seen.includes(a))-Number(seen.includes(b))||
    D(v,a)-D(v,b)||(a.tie??a.i)-(b.tie??b.i))[0];
  if(!to)return;
  const tick=ctx.t,dt=Math.max(1,Math.ceil(215*D(v,to)*30/velocity-.06));
  const id=++u.combat.sequence,scale=u.trickshot;
  const follow={...effect,onHit:effect.onHit*scale};
  (ctx.queue[tick+dt]??=[]).push({release:now=>
    trickContact(now,u,to,amount*scale,type,kind,p,m,id,tick,follow,velocity,[...seen,v],depth+1)});
}
const plans=new WeakMap();
function profile(ref,name,stage){
  if(plans.has(ref))return plans.get(ref);
  const rows=flights[name+(name==='Vladimir'&&stage!==4?stage:'')];
  const launches=[],direct=[],pairs=new Map();
  for(let i=0;i<ref.hits.length;i++){
    const h=ref.hits[i], f=rows?.[i];
    if(!f){direct.push(h);continue}
    if(f[1]!==h[0])throw Error('彈道與傷害時間未對齊 '+name);
    if(name==='Jhin'&&h[1]){pairs.set(h[7],h);continue}
    launches.push({at:f[0],h,f});
  }
  launches.sort((a,b)=>a.at-b.at);
  for(const shot of launches)shot.secondary=pairs.get(shot.h[7]);
  const output={...ref,hits:name==='Aurora'?[]:direct,beamMain:direct.find(h=>h[1]===0),beamOther:direct.find(h=>h[1]===2),launches,pierceAt:launches.find(x=>x.secondary)?.at??Infinity};
  plans.set(ref,output);return output;
}
function launch(ctx,u,main){
  const shots=u.trace.launches;
  if(!shots)return;
  while(shots[u.flightIndex]?.at<=u.clock){
    const shot=shots[u.flightIndex++],{h,f,secondary}=shot;
    const enemies=ctx.alive.filter(p=>p.team!==u.team&&p.hp>0);
    function fire(v,row,dt){
      if(!v)return;
      const eta=ctx.t+Math.max(1,Math.round(dt));
      (ctx.queue[eta]??=[]).push({u,v,row,at:ctx.t});
    }
    if(secondary){
      const hits=pierce(u,main,enemies);
      hits.forEach(({p,a},i)=>fire(p,i?secondary:h,Math.ceil(Math.max(0,a-50)*30/4000)));
    }else{
      let v=main;
      if(u.id==='mel'&&h[4]==='spell'){
        const targets=enemies.filter(p=>!(p.gearHiddenUntil>ctx.t)).sort((a,b)=>D(u,a)-D(u,b)||a.tie-b.tie).slice(0,3);
        if(targets.includes(main))targets.unshift(...targets.splice(targets.indexOf(main),1));
        v=targets[h[1]%targets.length]||main;
      }
      fire(v,h,(f[1]-f[0])*D(u,v)/f[2]);
    }
  }
}
function resolve(ctx){
  for(const {u,v,row,at,wave,release} of ctx.queue[ctx.t]||[]){
    if(release){release(ctx);continue}
    if(wave&&u.dead!=null&&u.dead<at)continue;
    if(v.hp<=0||v.gearHiddenUntil>ctx.t)continue;
    const [,,d,type,kind,p,m,group,meta]=row;
    if(kind==='attack'&&v.untargetable)continue;
    let raw=d*2;
    // The reference is recorded with Blues disabled. Keep stacks on actual recipients.
    if(u.id==='mel'&&kind==='spell'){
      raw*=1+.05*Math.floor(v.blues/3);v.blues++;
    }
    if(u.en==='Samira'&&u.combat){
      trickContact(ctx,u,v,raw,type,kind,p,m,group,at,meta,kind==='attack'?2800:1500);
    }else ctx.hit(u,v,raw,type,kind,p,m,group,at,meta);
  }
}
// Candidate beam directions include each enemy centre and both tangents to its
// hit radius. Test through the chosen target. Higher health wins primary slots.
function beam(from,main,pool,halfWidth=220,reach=2600){
  const [x,y]=xy(from);
  const dirs=[],pts=pool.map(p=>{
    const [px,py]=xy(p),a=Math.atan2(py-y,px-x),half=Math.asin(Math.min(1,halfWidth/Math.hypot(px-x,py-y)));
    dirs.push(a,a-half,a+half);
    return {p,dx:px-x,dy:py-y};
  });
  let best=[],bestOff=Infinity;
  for(const a of dirs){
    const dx=Math.cos(a),dy=Math.sin(a),inLine=[];
    let off=Infinity;
    for(const v of pts){
      const along=v.dx*dx+v.dy*dy,side=Math.abs(v.dx*dy-v.dy*dx);
      if(along<-1e-7||along>reach||side>halfWidth+.000001)continue;
      inLine.push(v.p);if(v.p===main)off=side;
    }
    if(Number.isFinite(off)&&(inLine.length>best.length||inLine.length===best.length&&off<bestOff)){
      best=inLine;bestOff=off;
    }
  }
  return best.sort((a,b)=>b.hp-a.hp||a.tie-b.tie);
}
function blink(ctx,u,main){
  const pool=ctx.alive.filter(p=>p.team!==u.team&&p.hp>0);
  if(!pool.length)return;
  const target=pool.includes(main)?main:pool[0];
  let best=-1,pos=cell(u);
  for(const p of grid){
    if(D(u,p)>4||ctx.alive.some(v=>v!==u&&D(v,p)===0))continue;
    const hit=beam(p,target,pool);
    const score=hit.length*100+Math.min(...pool.map(q=>D(q,p)))*5-D(u,p);
    if(score>best){best=score;pos=p}
  }
  const home=cell(u);
  if(D(pos,u))ctx.move(u,pos,true);
  return home;
}
function back(ctx,u,p){
  if(!p||!D(u,p))return;
  const dest=grid.filter(q=>D(q,u)<=4&&!ctx.alive.some(v=>v!==u&&!D(v,q)))
    .sort((a,b)=>D(a,p)-D(b,p)||D(a,u)-D(b,u))[0];
  if(dest&&D(dest,u))ctx.move(u,dest,true);
}
// Lucian 6179554: MinDashDistance=1. Destination weights are not exported.
// Avoid extra melee exposure, then prefer a strafe or retreat. At equal
// risk do not reverse the previous dash if another direction is possible.
function lucianDash(ctx,u,target){
  const live=ctx.alive.filter(p=>p.hp>0),range=D(u,target);
  const enemies=live.filter(p=>p.team!==u.team);
  const open=H.neighbors(u).filter(q=>!live.some(p=>D(p,q)===0));
  const options=open.filter(q=>D(q,target)<=u.range);
  if(!options.length)return {to:null,why:open.length?'移動後會超出射程':'相鄰格已滿'};
  const last=u.combat?.lastDash;
  const score=q=>{
    const adjacent=enemies.reduce((n,p)=>n+Number(D(p,q)===1),0);
    const closer=Number(D(q,target)<range);
    const back=Number(!!last&&!D(u,last.to)&&!D(q,last.from));
    // Lexicographic priorities. A prior tile remains legal when safer.
    return 4*adjacent+2*closer+back;
  };
  const best=Math.min(...options.map(score));
  const tied=options.filter(q=>score(q)===best);
  // An inverted board has its row-major enumeration reversed.
  if(u.team)tied.reverse();
  const draw=ctx.uniform(ctx.seed,u.i,0x518000+u.castCount);
  const to=tied[Math.floor(draw*tied.length)];
  const diff=D(to,target)-range;
  return {to,why:(diff>0?'後撤':diff<0?'前移':'側移')+
    (tied.length>1?' · '+tied.length+' 格同分抽選':''),choices:tied.length};
}
const Aim={castWave,dashWave,profile,launch,resolve,pierce,wave,beam,blink,back,lineStep,trickContact,lucianDash};
if(typeof module==='object')module.exports=Aim;else root.Aim=Aim;
})(globalThis);
