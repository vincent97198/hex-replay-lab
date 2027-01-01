// Combat-only estimates for the additional high-cost profiles in champs.json.
// The 19.2b build supplies the coefficient rows, ranges and animation markers.
// Paths of spawned entities are approximated by delayed impacts. Neither the
// bench nor rewards outside the battle are represented by these profiles.
(function(root){
'use strict';
const OT=typeof module==='object'?require('./overtime'):root.Overtime;
const H=typeof module==='object'?require('./hex'):root.Hex;
const skills=Object.freeze({
  Rell:'召喚音箱並獲得護盾。首次降至半血時上馬、回復生命、降低魔耗。騎乘後每第三次普攻追加直線傷害，施法撞擊人群。',
  Zeri:'首次命中每名敵人會吸取物攻。衝刺後從六個方向掃射雷射，無視 35% 物防。',
  BaronNashor:'免疫控制。召喚八名樂手和預示者，各自攻擊四次。擊飛全場並分攤雙屬傷害，首次施法偷取敵方屬性。',
  Gwen:'前 12 秒的霧保護周圍隊友。換目標時衝刺，普攻附加錐形傷害。剪切目標整排，至多命中一人時退還魔力。',
  Akali_TrueDamage:'連斬對坦克增傷，期間隱蔽並獲得減傷。越過敵人後以炸彈分攤魔法傷害。',
  AkaliKDA:'沿未塗色敵人最多的直線滑行，讓敵人和沿途格位易傷。每第三次施法引爆塗漆。',
  Yuumi:'投擲唱片並逐步降低魔防，累計五張時引爆。目標陣亡後將剩餘唱片轉給其他敵人。',
  Mordekaiser:'巨爪沿直線拉近最多四人。強化後增加射程、吸血，普攻改為範圍魔法重擊。',
  Aphelios:'每四次普攻增加飛輪，疊滿後提升物攻並獲得無限射程。技能對最近三人發射分裂彈，短暫提升攻速。',
  Teemo:'普攻傳染病毒。蘑菇造成範圍傷害，離中心越遠傷害越低。感染者陣亡時向未感染敵人傳播並爆炸。'
});
const T=30,up=s=>Math.max(0,Math.ceil(s*T-.06)),slot=p=>7*p.r+p.c;
const val=(u,key)=>u.star===4?(u.fourth?.[key]??u.ability[key][2]):u.ability[key][u.star-1];
const cost=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
const live=p=>p&&p.hp>0;
const allowed=(ctx,u,v)=>live(v)&&v.team!==u.team&&!(v.gearHiddenUntil>ctx.t);
const nearest=(ctx,u,to=u,n=Infinity)=>ctx.alive.filter(p=>allowed(ctx,u,p)&&ctx.D(p,to)<=n)
  .sort((a,b)=>ctx.D(a,to)-ctx.D(b,to)||(a.tie??a.i)-(b.tie??b.i));
const speed=OT.speed;
// Release, attack clip, rate threshold in seconds, optional crit clip.
// For empowered Morde use the CustomLaunchAttack1 threshold (0.52).
const clips={
  Zeri:[.0759,1.0667,.64002,.1996,1.0667],Yuumi:[.3671,2.6667,1.0667],
  Mordekaiser:[.6,2.9333,1.1732],Aphelios:[.3342,2.3,.6],
  Gwen:[.3377,3.0666,1.2267],Rell:[.3077,4.0333,0],BaronNashor:[.4224,1.3333,.76],
  AkaliKDA:[.2964,3,.4532,.3832,1.1333],Akali_TrueDamage:[.3385,2.3,.6664,.3685,1.6667],
  Teemo:[.3,2,.9,.3,1.9667]
};
function windup(u){
  const [normal,len,threshold,crit,critLen]=u.en==='Mordekaiser'&&u.combat.empowered?
    [.8,2.6,2.6*.52]:clips[u.en];
  const period=Math.round(T/speed(u))/T;
  const stretch=(x,l)=>x*(period>=l?period/l:threshold?Math.min(1,period*len/(threshold*l)):1);
  const p=crit?Math.min(1,Math.max(0,u.critChance)):0;
  return Math.max(1,up(stretch(normal,len)*(1-p)+(p?stretch(crit,critLen)*p:0)));
}
const xy=u=>[u.c+.5*(u.r%2),u.r*Math.sqrt(.75)];
const grid=Array.from({length:56},(_,i)=>({c:i%7,r:Math.floor(i/7)}));
const free=(ctx,p)=>!ctx.alive.some(q=>live(q)&&slot(q)===slot(p));
const group=u=>++u.combat.sequence;
const resists=(ctx,u)=>ctx.resist?ctx.resist(u,'magic')+ctx.resist(u,'physical'):u.armor+u.mr;
function line(from,to,pool,width=.55,range=20){
  const [x,y]=xy(from),[a,b]=xy(to),dx=a-x,dy=b-y,l=Math.hypot(dx,dy);
  if(!l)return [];
  return pool.flatMap(p=>{
    const [c,r]=xy(p),d=((c-x)*dx+(r-y)*dy)/l;
    return d>0&&d<=range&&Math.abs((c-x)*dy-(r-y)*dx)<=width*l?[{p,d}]:[];
  }).sort((a,b)=>a.d-b.d).map(x=>x.p);
}
function later(ctx,u,dt,fn,fired=false){
  if(dt<=0)return fn(ctx);
  (ctx.queue[ctx.t+dt]??=[]).push({release:now=>{if(fired||live(u))fn(now)}});
}
function hit(ctx,u,v,n,type='magic',kind='spell',id=group(u),at=null,meta){
  if(!allowed(ctx,u,v)||n<=0||(kind==='attack'&&v.untargetable))return;
  ctx.hit(u,v,n,type,kind,kind==='attack'||u.canSpellCrit?u.critChance:0,u.critMult,id,at,meta);
}
function flight(ctx,u,v,n,type,velocity,kind='spell',id=group(u)){
  if(!allowed(ctx,u,v))return;
  const t=ctx.t,dt=Math.max(1,up(ctx.D(u,v)*215/velocity));
  later(ctx,u,dt,now=>hit(now,u,v,n,type,kind,id,t),true);
}
function stun(ctx,u,v,duration){
  if(ctx.unstoppable?.(v)||!allowed(ctx,u,v))return;
  const base=Math.round(T*duration),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  v.stun=Math.max(v.stun||0,ctx.t+ticks);
  ctx.evt('stun',u,v,{value:ticks/T});
}
function init(u){
  if(!skills[u.en])return;
  const caster=/Caster/.test(u.role),tank=/Tank/.test(u.role);
  u.combat={sequence:10000,shots:0,casts:0,next:null,elapsed:0,busyUntil:0,
    ready:Infinity,manaUntil:0,regenIndex:1,mpa:caster?7:tank?5:10,regen:caster?2:0,
    shadowUntil:0,durabilityUntil:0,durability:0};
  const s=u.combat;
  if(u.en==='Aphelios')s.chakrams=u.heartsteelBias?val(u,'HeartsteelStan_CombatStartChakrams'):0;
  if(u.en==='AkaliKDA'){s.painted=new Set();s.tiles=new Set()}
  if(u.en==='Zeri')s.bats=new Set();
}
function gain(ctx,u,amount){
  const s=u.combat;
  if(s.empowered||ctx.t<s.manaUntil||u.mana>=cost(ctx,u)||amount<=0)return;
  u.mana+=amount*(u.manaFactor??1);
  if(u.mana>=cost(ctx,u))s.ready=ctx.t+1;
}
function lock(ctx,u,ticks){
  const s=u.combat;
  s.busyUntil=ctx.t+ticks;s.manaUntil=ctx.t+ticks-1;s.next=null;s.elapsed=0;
}
function strongest(ctx,u){
  return !ctx.units.some(p=>p!==u&&p.team===u.team&&p.en===u.en&&
    (p.star>u.star||(p.star===u.star&&((p.items?.length||0)>(u.items?.length||0)||
      (p.items?.length===u.items?.length&&p.i<u.i)))));
}
function reduce(ctx,v,n){
  const source=ctx.alive.find(p=>p.en==='Gwen'&&p.team===v.team&&p.combat?.mist&&
    ctx.t<val(p,'UniqueTraitSeconds')*T&&ctx.D(v,p)<=val(p,'UniqueTraitHexRange'));
  return source?n*(1-val(source,'UniqueTraitDR')):n;
}
function dash(ctx,u,v,path,reserved){
  if(!path?.length||u.en!=='Gwen'||!live(v)||v.untargetable||u.combat.lastDashTarget===v)return false;
  const landing=path.at(-1);
  if(reserved.has(slot(landing))||!free(ctx,landing)||ctx.D(landing,v)>u.range)return false;
  reserved.add(slot(landing));
  u.combat.lastDashTarget=v;
  ctx.move(u,landing,true);
  // CD_Gwen19_DashMove.Arrived
  u.stepUntil=ctx.t+up(.2667);
  if(u.move)u.move.duration=up(.2667);
  u.path=[];
  return true;
}
function maxLoss(u){
  if(u.en!=='Rell'||u.combat?.mounted)return u.hp;
  return Math.max(0,u.hp-u.max*val(u,'Trait_PercentHealthTransform'));
}
function beforeDeath(ctx,u){
  if(u.en!=='Rell'||u.combat.mounted||u.hp>u.max*val(u,'Trait_PercentHealthTransform')+1e-7)return false;
  const s=u.combat;
  s.mounted=true;s.horseHits=0;
  const time=up(val(u,'Trait_ReviveTime'));
  lock(ctx,u,time);s.shadowUntil=ctx.t+time;u.untargetable=true;
  u.hp=Math.max(1,u.hp);
  u.maxMana=Math.max(10,u.maxMana-val(u,'Trait_MaxManaReduction'));
  const per=(u.max-u.hp)/6;
  for(let i=1;i<=6;i++)later(ctx,u,Math.ceil(i*time/6),now=>now.hp(u,per));
  ctx.evt('trait',u,u,{why:'銳兒 · 上馬並回復生命'});
  return true;
}
function taken(ctx,u,raw,lost,absorbed=0){
  if(!u.combat||!live(u)||!/Tank/.test(u.role))return;
  gain(ctx,u,Math.min(42.5,.01*raw+.03*(lost+absorbed)));
  beforeDeath(ctx,u);
}
function tick(ctx,u){
  const s=u.combat;
  if(!s||!live(u))return;
  if(u.en==='Gwen'&&ctx.t===1&&strongest(ctx,u)){
    s.mist=true;s.shadowUntil=T*val(u,'UniqueTraitSeconds');u.untargetable=true;
  }
  if(u.en==='Rell'&&!s.mounted)beforeDeath(ctx,u);
  if(u.en==='AkaliKDA'&&s.tiles.size){
    for(const p of ctx.alive)if(allowed(ctx,u,p)&&(s.painted.has(p)||s.tiles.has(slot(p))))
      p.vulnerableUntil=ctx.t+1;
  }
  if(s.boostUntil&&ctx.t>=s.boostUntil){u.speedFactor-=val(u,'PostCaseAS');s.boostUntil=0}
  while(ctx.t-1>=Math.ceil(s.regenIndex*7.5)){
    s.regenIndex++;
    gain(ctx,u,(s.regen+u.manaRegen)*.25);
  }
  if(!s.empowered&&u.mana>=cost(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
}
function apheliosShot(ctx,u,v){
  const s=u.combat,cap=val(u,'HeartsteelStan_MaxChakrams');
  if(s.shots%val(u,'HeartsteelStan_NumAttacksForChakram')===0)
    s.chakrams=Math.min(cap,s.chakrams+1);
  const amount=val(u,'HeartsteelStan_ADDamage')*u.adFactor;
  const leg=Math.min(.4,Math.max(.03,.175/speed(u)));
  const dt=up([.05,.085,.1,.13,.16,.2,.25,.3,.375].findLast(x=>x<=leg)??.05),at=ctx.t;
  if(s.chakrams) {
    const count=s.chakrams;
    later(ctx,u,dt,now=>{
      for(let j=0;j<count;j++)hit(now,u,v,amount,'physical','spell',group(u),at);
    },true);
  }
  if(s.chakrams===cap&&!s.maxed){
    s.maxed=true;u.range=20;
    u.adFactor+=val(u,'MaxChakramsExtraAD')*(u.deathbladeFactor??1);
  }
}
function shoot(ctx,u,v){
  v=ctx.pickAttack?.(u,v)??v;
  const s=u.combat,id=++s.shots,extra=ctx.attack(u,id,1,v)??0;
  if(u.en==='Mordekaiser'&&s.empowered){
    // The main slam is ON_SPELL and ON_HIT in set19champs.py:_slam_hit.
    hit(ctx,u,v,val(u,'SlamDamage')*u.ap,'magic','spell',id,null,{onHit:1,shot:id});
    for(const p of nearest(ctx,u,v,val(u,'SlamRadius')))if(p!==v)
      hit(ctx,u,p,val(u,'SlamAOE')*u.ap);
    return;
  }
  if(u.projectile)flight(ctx,u,v,u.ad*u.adFactor,'physical',u.projectile,'attack',id);
  else hit(ctx,u,v,u.ad*u.adFactor,'physical','attack',id);
  gain(ctx,u,s.mpa+extra);
  if(u.en==='Aphelios')apheliosShot(ctx,u,v);
  if(u.en==='Rell'&&s.mounted&&++s.horseHits%3===0){
    const ratio=val(u,'Trait_LineDamagePercentArmorMR_Level'+Math.min(u.star,3));
    for(const p of line(u,v,nearest(ctx,u)))hit(ctx,u,p,ratio*resists(ctx,u));
  }
  if(u.en==='Gwen'){
    s.lastDashTarget=v;
    hit(ctx,u,v,val(u,'BonusAutoDamageAP')*u.ap);
    const [x,y]=xy(u),[a,b]=xy(v);
    for(const p of nearest(ctx,u,u,2))if(p!==v){
      const [h,k]=xy(p);
      if((a-x)*(h-x)+(b-y)*(k-y)>=.5*Math.hypot(a-x,b-y)*Math.hypot(h-x,k-y))
        hit(ctx,u,p,val(u,'BonusConeDamageAP')*u.ap,'magic','spell',group(u),null,
          {onHit:val(u,'ConeOnHitEffectiveness'),shot:id});
    }
  }
}
function rell(ctx,u,v){
  const source=now=>val(u,'PercentArmorMRSpeakerDamage')*resists(now,u);
  if(!u.combat.mounted){
    lock(ctx,u,17);
    later(ctx,u,15,now=>now.guard(u,val(u,'ShieldAmount')*u.ap,val(u,'ShieldDuration')));
    // Three 120-degree speaker sectors oriented toward the cast target.
    // Recheck positions on each pulse. The captured CD_Rell19_Cone has
    // no cone angle/radius metadata; three-hex reach is a model choice.
    for(let i=1;i<=4;i++)later(ctx,u,15+i*T,now=>{
      const [x,y]=xy(u),[tx,ty]=xy(v),angle=Math.atan2(ty-y,tx-x);
      const arcs=[[],[],[]];
      for(const p of nearest(now,u,u,3)){
        const [px,py]=xy(p);
        const direction=(Math.atan2(py-y,px-x)-angle)/(Math.PI*2);
        arcs[(Math.floor(direction*3+.5)+3)%3].push(p);
      }
      for(const [sector,contacts] of arcs.entries()){
        now.evt('speaker',u,v,{sector,pulse:i,targets:contacts.map(p=>p.i)});
        for(const p of contacts)hit(now,u,p,source(now));
      }
    });
  }else{
    const aim=nearest(ctx,u).map(p=>({p,n:nearest(ctx,u,p,2).length})).sort((a,b)=>b.n-a.n)[0]?.p||v;
    later(ctx,u,26,now=>{
      const cell=H.neighbors(aim).filter(p=>free(now,p)).sort((a,b)=>now.D(a,u)-now.D(b,u))[0];
      if(cell)now.move(u,cell,true);
    });
    later(ctx,u,28,now=>{
      const pool=nearest(now,u,aim,2);
      hit(now,u,aim,source(now)*val(u,'SlamSingleTargetDamageMultOfConeDamage'));
      for(const p of pool)hit(now,u,p,source(now)*val(u,'SlamDamageMultOfConeDamage')/pool.length);
    });
  }
}
function zeri(ctx,u,v){
  // Six sectors, seven candidate ray angles in each, 250 world-unit width.
  const [x,y]=xy(v),[a,b]=xy(u),start=Math.atan2(b-y,a-x);
  const foes=nearest(ctx,u),count=val(u,'NumLasers');
  for(let k=0;k<count;k++){
    let best=[],dir=start;
    for(let j=0;j<7;j++){
      const angle=start+(2+k*7+j)*Math.PI*2/(count*7);
      const pool=foes.filter(p=>{
        const [h,w]=xy(p);
        return Math.abs((h-x)*Math.sin(angle)-(w-y)*Math.cos(angle))<=125/215;
      });
      if(pool.length>best.length){best=pool;dir=angle}
    }
    later(ctx,u,30+3*k,now=>{
      const goal=grid.filter(p=>now.D(u,p)<=4&&free(now,p)).sort((p,q)=>{
        const dist=r=>{const [m,n]=xy(r);return Math.hypot(m-x-3*Math.cos(dir),n-y-3*Math.sin(dir))};
        return dist(p)-dist(q);
      })[0];
      if(goal)now.move(u,goal,true);
    });
    later(ctx,u,up(2.4159+.05*k),now=>{
      // Laser telegraphs the selected direction, then checks live contacts
      // along that ray at firing. A unit can move out or into the beam.
      for(const p of nearest(now,u)){
        const [px,py]=xy(p);
        if(Math.abs((px-x)*Math.sin(dir)-(py-y)*Math.cos(dir))<=125/215)
          hit(now,u,p,val(u,'LaserDamageAD')*u.adFactor+val(u,'LaserDamageAP')*u.ap,'physical');
      }
      if((k+1)%val(u,'SimulateAutoEveryXLasers')===0)now.attack(u,group(u),0,v);
    });
  }
}
function baron(ctx,u){
  later(ctx,u,15,now=>{
    const pool=nearest(now,u);
    for(const p of pool){
      stun(now,u,p,val(u,'KnockupDuration'));
      hit(now,u,p,val(u,'ADDamage')*u.adFactor/pool.length,'physical');
      hit(now,u,p,val(u,'APDamage')*u.ap/pool.length);
    }
    if(!u.combat.stolen){
      u.combat.stolen=true;
      const pct=val(u,'UniqueTrait_StatSteal');
      for(const p of pool)for(const key of ['adFactor','ap','speedFactor','critChance']){
        const amount=Math.min(pct,Math.max(0,p[key]-(key==='critChance'?0:.05)));
        p[key]-=amount;u[key]+=amount;
      }
      if(u.critChance>1){u.critMult+=(u.critChance-1)*.5;u.critChance=1}
    }
  });
  // The build has 8 SummonMinionMissile events and 1 SummonShelleyMissile
  // at 0.5s. It supplies Attack/Unlock chronos but no targetable HP or
  // collision data. Use non-blocking emitters, two per instrument + Herald.
  const rhythms=[['手風琴',.2671,.6667],['斑鳩琴',.4,.75],['鼓',.26,.4],
    ['小號',.27,.452],['預示者',.2372,.9332]];
  const pool=nearest(ctx,u).slice(0,val(u,'NumEnemiesToTarget'));
  const performers=Array.from({length:9},(_,i)=>{
    const [name,release,unlock]=rhythms[i===8?4:i%4];
    const spot=H.neighbors(u)[i%H.neighbors(u).length];
    return {i,name,spot,focus:pool[i%pool.length],shots:0,release,unlock};
  });
  u.combat.orchestra=performers;
  for(const musician of performers){
    const {spot,release,unlock}=musician;
    for(let n=0;n<val(u,'NumAttacksPerSummon');n++){
      const dt=15+up(release+n*unlock);
      later(ctx,u,dt,now=>{
        const choices=nearest(now,u,spot).slice(0,val(u,'NumEnemiesToTarget'));
        if(!choices.includes(musician.focus))musician.focus=choices[musician.i%choices.length];
        const p=musician.focus;
        if(!p)return;
        musician.shots++;
        now.evt('musician',u,p,{index:musician.i,name:musician.name,shot:musician.shots,origin:spot});
        hit(now,u,p,val(u,'ADDamagePerSummonAttack')*u.adFactor,'physical');
      });
    }
  }
}
function trueAkali(ctx,u,v){
  const s=u.combat,n=val(u,'NumSlashes');
  later(ctx,u,5,now=>{
    s.shadowUntil=s.durabilityUntil=now.t+T*val(u,'ShroudDuration');
    s.durability=val(u,'ShroudDurability');u.untargetable=true;
  });
  const [sx,sy]=xy(u),[tx,ty]=xy(v);
  const axis=Math.atan2(sy-ty,sx-tx);
  for(let k=1;k<=n;k++)later(ctx,u,5+Math.ceil(k*val(u,'StrikeDuration')*T/n),now=>{
    if(!allowed(now,u,v))return;
    const [x,y]=xy(v);
    const direction=axis+(k%2?Math.PI:0)+Math.floor((k-1)/2)*Math.PI/3;
    const score=p=>{const [a,b]=xy(p);return (a-x)*Math.cos(direction)+(b-y)*Math.sin(direction)};
    const step=H.neighbors(v).filter(p=>free(now,p)).sort((a,b)=>score(b)-score(a))[0];
    if(step)now.move(u,step,true);
    hit(now,u,v,val(u,'SlashTotalDamage')*u.ap*(/Tank/.test(v.role)?val(u,'TankDamageIncrease'):1)/n);
  });
  later(ctx,u,36,now=>{
    const dest=H.neighbors(v).filter(p=>free(now,p)).sort((a,b)=>now.D(u,b)-now.D(u,a))[0];
    if(dest)now.move(u,dest,true);
  });
  later(ctx,u,49,now=>{
    const pool=nearest(now,u,v,val(u,'ShroudHexRadius'));
    for(const p of pool)hit(now,u,p,val(u,'ExplosionDamage')*u.ap/pool.length);
  });
}
function skate(ctx,u,v){
  const s=u.combat,raw=val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap;
  const tagged=p=>s.painted.has(p)||s.tiles.has(slot(p));
  if(s.casts%val(u,'NumCastsForMegaCast')===0){
    later(ctx,u,12,now=>{
      for(const p of nearest(now,u))if(tagged(p))hit(now,u,p,raw*val(u,'MegaCastPercentDamage'),'physical');
      s.painted.clear();s.tiles.clear();
    });
    return;
  }
  later(ctx,u,10,now=>{
    const foes=nearest(now,u);
    let chosen=null,best=-1;
    for(const end of grid){
      const vacant=free(now,end);
      // A board-edge target may have no empty tile behind it. Still paint
      // the ray through it and land in the last free tile along the path.
      if(!vacant && !foes.some(p=>slot(p)===slot(end)))continue;
      const path=line(u,end,grid,.53,now.D(u,end));
      const hits=foes.filter(p=>path.some(t=>slot(t)===slot(p)));
      const score=100*hits.filter(p=>!tagged(p)).length+hits.length+(vacant?.25:0);
      if(score>best){
        best=score;
        chosen={end:vacant?end:path.findLast(p=>free(now,p)),path};
      }
    }
    const path=chosen?.path||[v];
    const touched=new Set();
    path.forEach((cell,index)=>later(now,u,Math.ceil(6*(index+1)/path.length),cross=>{
      const k=slot(cell);
      s.tiles.add(k);
      const p=cross.alive.find(q=>allowed(cross,u,q)&&slot(q)===k);
      if(p&&!touched.has(p)){
        hit(cross,u,p,raw,'physical');
        touched.add(p);s.painted.add(p);p.vulnerableUntil=cross.t+1;
      }
    }));
    if(chosen?.end)now.move(u,chosen.end,true);
  });
}
function disc(ctx,u,v,ratio,transferred=false,encore=false){
  if(!allowed(ctx,u,v))return;
  const amount=()=>val(u,'DoTDamageAP')*u.ap;
  if(!transferred)hit(ctx,u,v,amount()*ratio);
  if(encore)v.mr=Math.max(0,v.mr-val(u,'TickRate')*val(u,'MRShredPerSecond'));
  const map=v.discStacks??=new Map();
  if(!map.has(u))map.set(u,[]);
  const stack=map.get(u);stack.push(ratio);
  if(stack.length>val(u,'NumDiscsToPop')){
    const total=stack.reduce((a,b)=>a+b,0);
    map.delete(u);
    ctx.evt?.('trait',u,v,{why:'悠咪 · 五張唱片引爆',discs:stack.length,weight:total});
    later(ctx,u,18,now=>hit(now,u,v,amount()*total*val(u,'PoppedDotPercentToMainTarget')),true);
    const n=val(u,'NumTargetsToDistributeDiscs');
    for(const p of nearest(ctx,u,v).filter(p=>p!==v).slice(0,n)){
      const dt=up(ctx.D(p,v)*215/1450);
      later(ctx,u,dt,now=>hit(now,u,p,amount()*total*val(u,'PoppedDotPercentToOtherTargets')/n),true);
    }
  }else{
    // Each live disc has its own starting tick. The first pulse is
    // immediate. A topple or transfer invalidates all old callbacks.
    const begin=ctx.t,rate=val(u,'TickRate');
    function shred(now,k){
      if(!live(v)||map.get(u)!==stack)return;
      v.mr=Math.max(0,v.mr-rate*val(u,'MRShredPerSecond'));
      const next=begin+up((k+1)*rate);
      later(now,u,next-now.t,at=>shred(at,k+1),true);
    }
    shred(ctx,0);
  }
}
function morde(ctx,u,v){
  const s=u.combat;s.durability=val(u,'Durability');s.durabilityUntil=ctx.t+u.lock;
  s.manaUntil=Infinity;
  if(u.star===3){
    s.busyUntil=ctx.t+271;
    for(const t of [64,119,170,220])later(ctx,u,t,now=>{
      for(const p of nearest(now,u))hit(now,u,p,val(u,'SlamDamage')*u.ap);
    });
  }else later(ctx,u,30,now=>{
    const pool=line(u,v,nearest(now,u),340/215,1600/215);
    for(const [i,p] of pool.entries()){
      const pulled=i<val(u,'NumToYeet');
      hit(now,u,p,val(u,'YeetDamage')*u.ap*(pulled?1+val(u,'ClawBonusDamageAmp'):1));
      if(!pulled||now.unstoppable?.(p))continue;
      const dest=H.neighbors(p).find(q=>free(now,q)&&now.D(q,u)<now.D(p,u));
      if(dest)now.move(p,dest,true);
      stun(now,u,p,val(u,'StunDuration'));
    }
  });
  later(ctx,u,45,()=>{s.empowered=true;u.range+=val(u,'RangeBonus')});
}
function aphelios(ctx,u){
  const raw=()=>val(u,'ADDamage')*u.adFactor+val(u,'APDamage')*u.ap;
  if(u.star===3){
    u.combat.busyUntil=u.combat.manaUntil=Infinity;
    function barrage(now){
      const index=Math.floor((now.uniform?.(now.seed,u.i,0x639a00+now.t)??.5)*grid.length);
      const center=grid[index];
      for(const p of nearest(now,u,center,2))hit(now,u,p,raw(),'physical');
      later(now,u,6,barrage);
    }
    later(ctx,u,63,barrage);
    return;
  }
  lock(ctx,u,66);u.combat.manaUntil=ctx.t+66+val(u,'PostCaseASDuration')*T;
  const targets=nearest(ctx,u).slice(0,val(u,'NumEnemies'));
  later(ctx,u,30,now=>{
    for(let i=0;i<val(u,'NumEnemies')&&targets.length;i++){
      const p=targets[i%targets.length],at=now.t,damage=raw();
      later(now,u,up(now.D(u,p)*215/2600),land=>{
        if(!allowed(land,u,p))return;
        hit(land,u,p,damage,'physical','spell',group(u),at);
        // At 16 directions and a 540-unit limit, use a 50-unit contact
        // radius plus half-beam width. Each contact counts at most once
        // per explosion, consistent with the reference's bolt_victims().
        const rays=val(u,'NumBoltsToSplitTo'),[x,y]=xy(p),touched=new Set([p]);
        const departure=land.t,step=1600/T,reach=540;
        for(let k=1;k<=Math.ceil(reach/step);k++)later(land,u,k,end=>{
          const from=(k-1)*step,to=Math.min(k*step,reach);
          for(const q of end.alive)if(!touched.has(q)&&allowed(end,u,q)){
            const [a,b]=xy(q),dx=215*(a-x),dy=215*(b-y);
            const angle=Math.atan2(dy,dx),dir=Math.round(angle*rays/(2*Math.PI))*2*Math.PI/rays;
            const along=dx*Math.cos(dir)+dy*Math.sin(dir);
            if(along<=from||along>to||Math.abs(dx*Math.sin(dir)-dy*Math.cos(dir))>80)continue;
            touched.add(q);
            hit(end,u,q,damage*val(u,'PercentSecondaryDamage'),'physical','spell',group(u),departure);
          }
        },true);
      },true);
    }
  });
  later(ctx,u,65,now=>{
    u.speedFactor+=val(u,'PostCaseAS');u.combat.boostUntil=now.t+val(u,'PostCaseASDuration')*T;
  });
}
function infect(ctx,u,v,lethal=false){
  if(!allowed(ctx,u,v)&&!(lethal&&v.hp===0&&v.dead==null))return;
  const end=ctx.t+T*val(u,'ViralDuration');
  v.discStacks?.clear();
  if(v.viral?.end>=ctx.t){
    v.viral.source=u;v.viral.end=end;return;
  }
  const infection=v.viral={source:u,end};
  const step=up(val(u,'DOTTickRate'));
  function pulse(now){
    const inf=v.viral;
    if(!live(v)||inf!==infection||inf.end<now.t)return;
    const s=inf.source;
    hit(now,s,v,val(s,'ViralDamage')*s.ap*val(s,'DOTTickRate')/val(s,'ViralDuration'));
    later(now,s,step,pulse,true);
  }
  later(ctx,u,step,pulse,true);
}
function cast(ctx,u,v){
  const s=u.combat;
  u.mana=Math.max(0,u.mana-cost(ctx,u));s.ready=Infinity;s.casts++;
  lock(ctx,u,u.lock);ctx.cast(u,v);
  switch(u.en){
    case 'Rell':rell(ctx,u,v);break;
    case 'Zeri':zeri(ctx,u,v);break;
    case 'BaronNashor':baron(ctx,u);break;
    case 'Gwen':
      later(ctx,u,45,now=>{
        const row=nearest(now,u).filter(p=>p.r===v.r);
        for(const p of row)hit(now,u,p,(val(u,'RowDamageAP')+val(u,'SplitDamageAP')/row.length)*u.ap);
        if(row.length<=val(u,'RefundManaNumEnemies'))later(now,u,14,()=>{
          u.mana+=val(u,'RefundManaAmount')*u.manaFactor;
        });
      });
      break;
    case 'Akali_TrueDamage':trueAkali(ctx,u,v);break;
    case 'AkaliKDA':skate(ctx,u,v);break;
    case 'Yuumi':
      lock(ctx,u,31);
      for(const [dt,ratio] of [[11,1],[14,u.encore]])if(ratio)later(ctx,u,dt,now=>{
        later(now,u,up(now.D(u,v)*215/1800),land=>disc(land,u,v,ratio,false,dt===14),true);
      });
      break;
    case 'Mordekaiser':morde(ctx,u,v);break;
    case 'Aphelios':aphelios(ctx,u);break;
    case 'Teemo':
      later(ctx,u,27,now=>{
        const target=nearest(now,u).map(p=>({p,n:nearest(now,u,p,3).length}))
          .sort((a,b)=>b.n-a.n)[0]?.p;
        if(!target)return;
        later(now,u,15,land=>{
          for(const p of nearest(land,u,target,3)){
            hit(land,u,p,val(u,'CastDamage')*u.ap*(1-val(u,'PercentReductionFromCenter')*land.D(p,target)));
            infect(land,u,p);
          }
        },true);
      });break;
    default:throw Error('不支援的技能 '+u.en);
  }
}
function onDamage(ctx,u,v,n,dtype,kind,critical,id){
  if(!(n>0)||kind==='item'||kind==='trait')return;
  if(u.en==='Teemo'&&kind==='attack')infect(ctx,u,v,true);
  if(u.en==='Mordekaiser'&&u.combat.empowered&&live(u))u.drain+=val(u,'Omnivamp')*n;
  if(u.en==='Zeri'&&!u.combat.bats.has(v)&&strongest(ctx,u)){
    u.combat.bats.add(v);
    const steal=val(u,'UniqueTraitADSteal');
    const dt=Math.max(1,up(ctx.D(u,v)*215/400));
    later(ctx,u,dt,()=>{
      v.adFactor=Math.max(.05,v.adFactor-steal);u.adFactor+=steal*(u.deathbladeFactor??1);
    });
  }
}
function onKill(ctx,killer,v){
  if(v.discStacks)for(const [u,stack] of v.discStacks){
    const target=nearest(ctx,u,v).find(p=>p!==v);
    if(target)later(ctx,u,up(.1499),now=>{
      const p=allowed(now,u,target)?target:nearest(now,u,v)[0];
      if(p)for(const ratio of stack)disc(now,u,p,ratio,true);
    },true);
  }
  if(v.viral?.end>=ctx.t){
    const u=v.viral.source,expires=ctx.t+3*T;
    // CD_Teemo19_ViralZombieMissile is a 400 world-unit/s projectile.
    // Reacquire if the chosen enemy dies, becomes infected or disappears.
    let [x,y]=xy(v),target;
    function pursue(now){
      const valid=p=>p!==v&&allowed(now,u,p)&&!(p.viral?.end>=now.t);
      const distance=p=>{const [px,py]=xy(p);return Math.hypot(x-px,y-py)};
      if(!valid(target))target=now.alive.filter(valid).sort((a,b)=>distance(a)-distance(b)||a.i-b.i)[0];
      if(!target)return;
      const [tx,ty]=xy(target),d=distance(target),step=400/(215*T);
      if(d<=step+1e-8){
        for(const p of nearest(now,u,target,1)){
          hit(now,u,p,val(u,'ZombieExplosionDamage')*u.ap);infect(now,u,p);
        }
      }else if(now.t<expires){
        x+=(tx-x)*step/d;y+=(ty-y)*step/d;
        later(now,u,1,pursue,true);
      }
    }
    later(ctx,u,1,pursue,true);
  }
}
function act(ctx,u,v){
  const s=u.combat;
  if(!s||!live(u)||ctx.t<s.busyUntil||ctx.t<u.stun||ctx.t<u.stepUntil||
    !allowed(ctx,u,v)||v.untargetable||ctx.D(u,v)>u.range)return;
  if(!s.empowered&&s.ready<=ctx.t&&u.mana>=cost(ctx,u)){cast(ctx,u,v);return}
  if(s.next===null)s.next=windup(u);
  if(s.elapsed++>=Math.round(s.next)){
    s.next+=T/speed(u);
    shoot(ctx,u,v);
  }
}
const Legends=Object.freeze({skills,init,tick,act,taken,reduce,maxLoss,beforeDeath,onKill,onDamage,dash});
if(typeof module==='object'&&module.exports)module.exports=Legends;
else root.Legends=Legends;
})(globalThis);
