// Set 19.2b (6179554). Per-side state is rebuilt for every simulation.
// Optional controls describe the choices made before the fight. The supplied
// settings and champion data are never used as stores for mutable counters.
(function(root){
'use strict';
const T=30;
const tie=(a,b)=>(a.tie??a.i??0)-(b.tie??b.i??0);
const living=u=>u&&u.hp>0;
const foes=(ctx,u)=>ctx.alive.filter(p=>p.team!==u.team&&living(p)&&!(p.gearHiddenUntil>ctx.t));
const is=(u,name)=>u.activeTags?.includes(name);
const number=(n,f=0)=>Number.isFinite(+n)?+n:f;
const bounded=(n,cap)=>Math.max(0,Math.min(cap,Math.floor(number(n))));
const coordinate=(p,team)=>p&&Number.isInteger(p.r)&&Number.isInteger(p.c)&&
  p.c>=0&&p.c<7&&p.r>=team*4&&p.r<team*4+4;
function distance(a,b){
  const x=a.c-(a.r>>1)-b.c+(b.r>>1),z=a.r-b.r;
  return Math.max(Math.abs(x),Math.abs(z),Math.abs(x+z));
}
function bandOf(ctx,team){
  return (ctx.units||ctx.alive||[]).find(u=>u.team===team&&u.band)?.band;
}
function link(u,band){
  Object.defineProperty(u,'band',{configurable:true,value:band});
}
const roll=(ctx,u,offset)=>ctx.uniform?.(ctx.seed??1,u.i??0,offset)??.5;
const reward=(ctx,u,kind,n,note)=>{if(u&&n)ctx.reward?.(u,kind,n,note)};
// CT_Illbeats19_PercentAtEachTick. Fill omitted curve points by interpolation.
const curves=[
  [.035,.035,.032,.032,.028,.028,.025,.025,.020,.020],
  [.032,.032,.030,.030,.025,.025,.023,.023,.020,.020],
  [.018,.018,.016,.016,.016,.016,.016,.016,.014,.014],
  [.030,.030,.026,.026,.024,.022,.022,.022,.020,.020]
];
function decibels(count,sliders){
  let left=count>=4?18:count===3?16:count===2?10:0;
  const input=Array.isArray(sliders)?sliders:[left/2,left/2,0,0];
  return curves.map((curve,i)=>{
    const ticks=bounded(input[i],Math.min(10,left));
    left-=ticks;
    return curve.slice(0,ticks).reduce((a,b)=>a+b,0)*(count>=4?1.5:1);
  });
}
function instruments(roster,a,settings){
  if(!a.BeachPop||!Array.isArray(settings.instruments))return [];
  const allowed=['rainstick','maracas','bongos','steeldrum','panflute','ukelele'];
  const list=[];
  for(const raw of settings.instruments){
    if(list.length===(a.BeachPop>=5?2:1))break;
    const obj=raw?.type==='ukulele'?{...raw,type:'ukelele'}:raw;
    if(!coordinate(obj,roster[0].team)||!allowed.includes(obj.type))continue;
    const group=allowed.indexOf(obj.type)<3?3:5;
    if(a.BeachPop<group||list.some(p=>p.group===group))continue;
    if([...roster,...list].some(p=>distance(p,obj)===0))continue;
    list.push({...obj,group,near:roster.filter(u=>distance(u,obj)===1)});
  }
  return list;
}
function prepare(roster,a,members,s,stage){
  const lead=tag=>roster.find(p=>is(p,tag));
  const scroll=a.GuFeng>=4?roster.find(p=>is(p,'GuFeng')&&
    (!s.scrollHolder||s.scrollHolder===p.en||s.scrollHolder===p.id)):null;
  const band={
    a,s,roster,lead,stage:Math.max(1,bounded(stage,7)),level:Math.max(1,bounded(s.level||roster[0].playerLevel||8,11)),
    mix:decibels(a.Illbeats,s.mix),instruments:instruments(roster,a,s),
    scroll,scrollDanger:!!scroll&&s.scroll==='danger',
    rockTier:a.Rock>=7?4:a.Rock===5||a.Rock===6?3:a.Rock===4?2:a.Rock===3?1:0,
    rockStars:[...(members.get('Rock')?.values()||[])].reduce((n,k)=>n+k,0),
    rockDamage:0,quota:a.Pentakill>=7?4:a.Pentakill>=5?3:a.Pentakill>=3?2:0,
    raised:0,kills:0,ascended:new Set(),inspiration:bounded(s.inspirations,6),
    misses:bounded(s.classicalMisses,29),lastHits:new WeakMap(),
    heartPrismatic:!!s.heartPrismatic&&a.Heartsteel>=7,
    pentPrismatic:!!s.pentPrismatic&&a.Pentakill>=7,
    tdPrismatic:!!s.tdPrismatic&&a.TrueDamage>=5,tdSide:s.tdSide==='B'?'B':s.tdSide==='A'?'A':null
  };
  if(a.RnB>=2){
    band.mel=roster.find(u=>u.en==='Mel');band.rell=roster.find(u=>u.en==='Rell');
  }
  if(band.instruments.some(p=>p.type==='ukelele')){
    band.campfires=[];band.fallen=new WeakSet();
  }
  for(const u of roster){
    link(u,band);
    u.tdSide=band.tdSide??u.tdSide;
    u.collabEvents=0;
    Object.defineProperty(u,'beachNearby',{configurable:true,value:band.instruments.filter(p=>p.near.includes(u))});
    u.empowered=!!a.BeachPop&&(Array.isArray(s.instruments)?u.beachNearby.length>0:is(u,'BeachPop'));
    u.steelDrum=band.instruments.some(p=>p.type==='steeldrum')?200:0;
  }
}
function stats(u){
  const b=u.band,mix=b.mix,share=is(u,'Illbeats')?1:.5;
  const giant=u.giantBonusApplied=is(u,'TrueDamage')&&b.tdPrismatic&&u.tdSide==='B';
  const car=is(u,'Heartsteel')&&b.heartPrismatic;
  const danger=b.scroll===u&&b.scrollDanger;
  const extra=mix[0]*share+(car?.75:0)+(danger?.2:0);
  u.adFactor+=extra;u.ap+=extra+(mix[1]-mix[0])*share;
  u.illGold=mix[3]*share;
  if(danger){u.manaRegen+=3;u.yoneVamp+=.15}
  const resists=u.steelDrum+(car?75:0);
  u.armor+=resists;u.mr+=resists;
  if(car)u.speedFactor+=1.5;
  if(u.empowered)u.speedFactor+=[0,.25,.45,.45][u.beach];
  return {flat:giant?2000:0,percent:mix[2]*share};
}
function stun(ctx,u,v,seconds){
  if(ctx.unstoppable?.(v)||v.gearHiddenUntil>ctx.t)return;
  const base=Math.ceil(seconds*T),ticks=ctx.ccTicks?.(base)??base;
  if(ticks<=0)return;
  v.stun=Math.max(v.stun||0,ctx.t+ticks);
  ctx.evt?.('stun',u,v,{value:ticks/T});
}
// Opening summons must also exist in zero-time, single-side previews.
function opening(ctx){
  for(const team of [0,1]){
    const b=bandOf(ctx,team);
    if(b?.rockTier&&!b.idolAttempted)idol(ctx,b);
  }
}
function setup(ctx){
  for(const team of [0,1]){
    const b=bandOf(ctx,team);
    if(!b||b.started)continue;
    b.started=true;
    const {a,s,roster,lead}=b;
    b.tdSide??=ctx.side==='B'?'B':'A';
    for(const p of roster){
      p.tdSide=b.tdSide;
      if(p.td&&b.tdPrismatic&&b.tdSide==='B'&&!p.giantBonusApplied){
        p.max+=2000;p.hp+=2000;p.giantBonusApplied=true;
      }
      if(p.managerSpot&&a.Manager>=4&&!p.managerPaid){
        reward(ctx,p,'gold',1,'經紀人聚光燈');p.managerPaid=true;
      }
    }
    if(b.rockTier&&!b.idolAttempted)idol(ctx,b);
    if(b.heartPrismatic){
      const from=lead('Heartsteel');
      for(const v of foes(ctx,from)){
        ctx.hit(from,v,v.max*.4,'physical','trait');
        // Model the opening knock-up as a short interruption, not a displacement.
        stun(ctx,from,v,1);
      }
    }
    if(b.scrollDanger&&s.scrollNew!==false&&s.health>0)
      reward(ctx,b.scroll,'xp',Math.floor(.2*s.health),'首次選擇猛獸卷軸');
  }
}
// AlphaJCC/data/tft_official/chess.json DA_OceanSong19_* skillIntroduce
// specifies team-wide instrument effects, distinct from the adjacency aura.
// Death resolution follows state(). Capture each KO on the next frame, after
// any death-prevention effect, and retain that hex and the fallen unit's HP.
function campfires(ctx,b){
  const t=ctx.t;
  for(const u of b.roster){
    if(living(u)||b.fallen.has(u)||!Number.isFinite(u.dead)||u.dead>=t)continue;
    b.fallen.add(u);
    const end=u.dead+4*T;
    if(t>end)continue;
    b.campfires.push({c:u.c,r:u.r,end,heal:.20*u.max/(4*T)});
    ctx.evt?.('trait',u,u,{why:'烏克麗麗 · 陣亡處留下四秒篝火'});
  }
  if(!b.campfires.length)return;
  for(const fire of b.campfires){
    if(t>fire.end)continue;
    for(const ally of ctx.alive)
      if(ally.team===b.roster[0].team&&living(ally)&&distance(ally,fire)<=2)ctx.hp(ally,fire.heal);
  }
  b.campfires=b.campfires.filter(fire=>t<fire.end);
}
function beach(ctx,b,grantMana){
  const t=ctx.t;
  for(const u of b.roster){
    if(!living(u))continue;
    if(u.empowered&&t%90===0){
      ctx.hp(u,u.max*.02);
      if(u.beach)grantMana(u,u.beach>=2?9:5);
    }
    if(u.beach>=3&&t%300===0){ctx.hp(u,u.max*.20);grantMana(u,30)}
    if(u.steelDrum){
      const bonus=200*Math.max(0,1-t/450);
      u.armor+=bonus-u.steelDrum;u.mr+=bonus-u.steelDrum;u.steelDrum=bonus;
    }
  }
  if(b.campfires)campfires(ctx,b);
  for(const p of b.instruments){
    if(p.type==='rainstick'&&t>=150&&t%150<90){
      const amount=.15+.05*(Math.floor(t/150)-1);
      for(const u of ctx.alive)if(u.team===b.roster[0].team&&living(u))
        grantMana(u,(ctx.maxMana?.(u)??u.maxMana)*amount/90);
    }
    if(p.type==='bongos'&&t%240===0){
      const from=b.lead('BeachPop');
      for(const v of foes(ctx,from))stun(ctx,from,v,1);
    }
  }
}
function state(ctx,grantMana){
  const t=ctx.t;
  if(!(t>0))return;
  for(const team of [0,1]){
    const b=bandOf(ctx,team);
    if(!b)continue;
    const {a,roster}=b;
    if(a.BeachPop)beach(ctx,b,grantMana);
    if(a.KDA>=21&&t%75===0&&ctx.ascend){
      const candidate=roster.filter(p=>living(p)&&is(p,'KDA')&&!b.ascended.has(p))
        .sort((x,y)=>(x.cost??0)-(y.cost??0)||tie(x,y))[0];
      if(candidate){b.ascended.add(candidate);ctx.ascend(candidate)}
    }
    if(a.IonicSpark>=10&&t%45===0){
      const from=roster.find(u=>living(u)&&u.ionic);
      if(from)for(const v of foes(ctx,from))ctx.hit(from,v,700,'magic','trait');
    }
    if(b.pentPrismatic&&t%T===0){
      const from=roster.find(u=>living(u)&&is(u,'Pentakill'));
      if(from){
        for(const v of foes(ctx,from))ctx.hit(from,v,.12*v.max,'physical','trait');
        for(const u of roster)if(living(u)&&is(u,'Pentakill'))ctx.hp(u,.10*u.max);
      }
    }
    const interval=1.9355*T;
    if(b.tdPrismatic&&Math.floor(t/interval)>Math.floor((t-1)/interval)){
      const from=roster.find(u=>living(u)&&u.td);
      if(from&&b.tdSide==='A')for(const v of foes(ctx,from))ctx.hit(from,v,400,'true','trait');
      if(b.tdSide==='B')for(const u of roster)if(living(u)&&u.td)ctx.hp(u,.1*u.max);
    }
    if(b.rockTier)tickIdol(ctx,b);
    if(b.ghouls)for(const p of b.ghouls)if(living(p)&&p.asBuff){
      const bonus=2*Math.max(0,1-(t-p.raisedAt)/120);
      p.speedFactor+=bonus-p.asBuff;p.asBuff=bonus;
    }
  }
}
function inspire(ctx,u){
  if(!is(u,'Collab')||++u.collabEvents!==8)return;
  const b=u.band,bonus=b.a.Collab>=5?.25:.12;
  u.adFactor+=bonus*(u.deathbladeFactor??1);u.ap+=bonus*(u.apFactor??1);
  ctx.evt?.('trait',u,u,{why:'合作曲 · 獲得靈感'});
  if(++b.inspiration>=7){
    b.inspiration=0;reward(ctx,u,'copy',1,'合作曲累計 7 次靈感，複製獎勵待分配');
  }
}
function proc(ctx,u,v,n,kind){
  if(!(n>0))return;
  const b=u.band;
  if(!b)return;
  if(u===b.mel&&living(b.rell))b.rell.drain=(b.rell.drain||0)+n*.25;
  if(b.rockTier>=2&&living(b.idol)&&is(u,'Rock')){
    b.idol.drain=(b.idol.drain||0)+n*.10;
    if(b.rockTier===4)b.rockDamage+=n;
  }
  if(u.illGold){
    const hits=b.lastHits.get(v)??new Map();
    hits.set(u,ctx.t);b.lastHits.set(v,hits);
  }
  if(kind!=='item'&&kind!=='trait'){inspire(ctx,u);inspire(ctx,v)}
}
function redirect(ctx,v,n){
  const b=v.band;
  return b?.mel===v&&living(b.rell)&&!(b.rell.gearHiddenUntil>ctx.t)?
    {to:b.rell,amount:.7*n}:null;
}
function copy(ctx,u,v){
  const b=u.band;
  if(!b||v.ensembleKind||v.summoned)return;
  if(roll(ctx,u,0xa30000+(v.i??0))<.15+.03*b.misses){
    b.misses=0;reward(ctx,u,'copy',1,'古典樂 · '+(v.name||v.en));
  }else b.misses++;
}
function finish(ctx,winner){
  for(const team of [0,1]){
    const b=bandOf(ctx,team);
    if(!b||b.finished)continue;
    b.finished=true;
    const {a,s,lead}=b,won=winner===team;
    if(a.Collab)reward(ctx,lead('Collab'),'inspirations',b.inspiration-bounded(s.inspirations,6),'合作曲 · 靈感進度');
    if(a.Classical>=6)reward(ctx,lead('Classical'),'classicalMisses',b.misses-bounded(s.classicalMisses,29),'古典樂 · 連續落空次數');
    const td=lead('TrueDamage');
    if(td){
      if(b.tdSide==='B'){
        if(won&&!b.tdPrismatic)reward(ctx,td,'bling',-Math.floor(.1*number(s.bling)),'True Damage B 面勝利');
        if(winner===1-team)reward(ctx,td,'bling',22+4*bounded(s.losses,99),'True Damage B 面落敗');
        if(a.TrueDamage>=5){
          reward(ctx,td,'health',2,'True Damage B 面玩家生命');
          reward(ctx,td,'xp',2,'True Damage B 面');
        }
      }else if(won)reward(ctx,td,'bling',b.tdPrismatic?40:a.TrueDamage>=5?20:15,'True Damage A 面勝利');
    }
    if(a.IonicSpark>=7&&s.match>0&&s.match%2===0)
      reward(ctx,lead('IonicSpark'),'item',1,'Ionic Spark 消耗品，額外金幣數量未知');
    if(b.scrollDanger){
      if(won)reward(ctx,b.scroll,'xp',b.level>=10?200:4,'猛獸卷軸勝利');
      else if(winner===1-team&&s.losses>=1)reward(ctx,b.scroll,'health',-100,'猛獸卷軸連敗');
    }
  }
}
// The server exports the summon rows separately from champion data. Empty
// stages in the curve tables are linearly interpolated here.
const idolHP=[
  [],
  [0,.75,1.05,1.35,2.4,3.05,3.75],
  [0,1,1.225,1.45,2.6,3.85,5.25],
  [0,.8,1.25,1.7,3.3,5,6.5],
  [0,1.2,2.225,3.25,4.75,7.5,8.5]
];
function spawn(ctx,owner,b,kind,spec){
  const u=ctx.summon?.(owner,{...spec,ensembleKind:kind});
  if(!u)return;
  u.ensembleKind=kind;
  link(u,b);
  u.speedFactor??=1;
  return u;
}
function idol(ctx,b){
  b.idolAttempted=true;
  const index=b.rockTier,at=coordinate(b.s.idol,b.roster[0].team)?b.s.idol:{};
  // Both multipliers are exported, their order of application is inferred.
  const hp=350*idolHP[index][Math.min(6,b.stage)]*(1+.35*b.rockStars);
  const u=spawn(ctx,b.lead('Rock'),b,'idol',{openingKey:'idol',name:'地獄神像',hp,as:.7,range:1,
    ad:[0,40,60,110,175][index],armor:60,mr:60,c:at.c,r:at.r});
  if(!u)return;
  u.gearHiddenUntil=(ctx.t||0)+T;u.idolSwings=0;u.mana=index>=3?10:0;u.maxMana=index>=3?70:0;
  b.idol=u;
}
function summonTaken(ctx,u,raw,lost,absorbed=0){
  if(u.ensembleKind==='idol'&&u.maxMana)
    u.mana=Math.min(70,u.mana+Math.min(42.5,.01*raw+.03*(lost+absorbed)));
}
// One-hex line past the target, projected in odd-row hex coordinates.
function line(u,v,pool){
  const dx=p=>p.c-u.c+.5*((p.r&1)-(u.r&1)),dy=p=>(p.r-u.r)*Math.sqrt(.75);
  const x=dx(v),y=dy(v),len=Math.hypot(x,y)||1;
  const along=p=>x*dx(p)+y*dy(p);
  return pool.filter(p=>along(p)>0&&Math.abs(dx(p)*y-dy(p)*x)<=.5*len+1e-6)
    .sort((a,b)=>along(a)-along(b)||tie(a,b));
}
function summonAttack(ctx,u,v){
  if(u.ensembleKind!=='idol')return false;
  const index=u.band.rockTier;
  if(u.maxMana)u.mana=Math.min(70,u.mana+5);
  if(++u.idolSwings%3)return false;
  for(const p of line(u,v,foes(ctx,u)))ctx.hit(u,p,[0,50,75,115,175][index],'physical','spell');
  ctx.hp(u,[0,30,50,85,120][index]);
  return true;
}
function tickIdol(ctx,b){
  const u=b.idol;
  if(!living(u))return;
  if(b.rockTier===4&&ctx.t%90===0){
    if(b.rockDamage>0){
      const pool=foes(ctx,u).sort((a,c)=>distance(a,u)-distance(c,u)||tie(a,c));
      for(const p of pool.slice(0,2))ctx.hit(u,p,.18*b.rockDamage,'magic','trait');
    }
    b.rockDamage=0;
  }
  if(u.mana<70||u.stun>ctx.t)return;
  const pool=foes(ctx,u);
  const ray=pool.map(p=>line(u,p,pool)).sort((x,y)=>y.length-x.length)[0];
  if(!ray?.length)return;
  u.mana=0;
  const high=b.rockTier===4;
  ctx.evt?.('cast',u,ray[0],{why:'地獄神像 · 光束'});
  u.castCount=(u.castCount||0)+1;
  for(const [i,p] of ray.entries())ctx.hit(u,p,(high?650:450)*.6**i,'magic','spell');
  ctx.hp(u,high?275:200);
}
function execute(ctx,v,hpLeft){
  if(!(hpLeft>0&&hpLeft<.1*v.max)||v.ensembleKind||v.summoned)return false;
  const b=bandOf(ctx,1-v.team);
  return !!b&&b.raised<b.quota;
}
function grave(ctx,b,v,maiden){
  const stage=b.stage;
  const spec=maiden?
    {name:'鋼鐵仕女',hp:[600,1000,1200,1300,1750,2500,3000,3000][stage],ad:140,as:.8,range:2,armor:80,mr:80}:
    {name:'食屍鬼',hp:[100,300,300,400,500,650,800,800][stage],ad:[0,25,37.5,56.25,85][bounded(v.star||1,4)],
      as:.8,range:1,armor:30,mr:30};
  const p=spawn(ctx,b.lead('Pentakill'),b,maiden?'maiden':'ghoul',{...spec,r:v.r,c:v.c});
  if(p&&maiden)b.maiden=p;
  else if(p){
    (b.ghouls??=[]).push(p);
    p.raisedAt=ctx.t;p.asBuff=2;p.speedFactor+=p.asBuff;
  }
}
function kill(ctx,u,v){
  const b=u.band??bandOf(ctx,u.team);
  if(!b||v.ensembleKind||v.summoned||u.team===v.team)return;
  const {a}=b;
  b.kills++;
  if(b.raised<b.quota){
    const maiden=b.raised===0&&a.Pentakill>=7;
    b.raised++;
    grave(ctx,b,v,maiden);
  }
  if(a.Pentakill>=7&&b.kills===5){
    if(!living(b.maiden))grave(ctx,b,b.maiden??v,true);
    if(living(b.maiden)){
      b.maiden.hp=b.maiden.max;
      for(const p of ctx.units||ctx.alive)if(p.team===u.team&&living(p))p.speedFactor+=.30;
      ctx.evt?.('trait',b.maiden,b.maiden,{why:'鋼鐵仕女 · 五次擊殺，全隊提升攻速'});
    }
  }
  if(a.TrueDamage){
    const lead=b.lead('TrueDamage');
    if(b.tdSide==='B'){
      if(b.tdPrismatic)reward(ctx,lead,'gold',3,'True Damage B 面擊殺');
    }else reward(ctx,lead,'bling',b.tdPrismatic?8:a.TrueDamage>=5?4:2,'True Damage A 面擊殺');
  }
  const hits=b.lastHits.get(v);
  if(hits)for(const [p,tick] of hits)if(ctx.t-tick<=90&&roll(ctx,p,0xa10000+(v.i??0))<p.illGold)
    reward(ctx,p,'gold',b.stage>=5?2:1,'ILLBEATS 參與擊殺');
  if(u.beachNearby?.some(p=>p.type==='maracas')&&roll(ctx,u,0xa20000+(v.i??0))<.04)
    reward(ctx,u,'gold',1,'沙鈴擊殺');
}
function ricochet(ctx,u,v,raw,type,kind,seen=[],shot={}){
  // Samira and Twisted Fate call Aim.trickContact directly at impact.
  if(u.en==='TwistedFate'||u.en==='Samira')return;
  if(seen.length>=(u.synergies.Trickshot>=4?2:1))return;
  const pool=foes(ctx,u).filter(p=>p!==v&&(kind!=='attack'||!p.untargetable));
  const to=pool.sort((a,b)=>Number(seen.includes(a))-Number(seen.includes(b))||
    ctx.D(a,v)-ctx.D(b,v)||tie(a,b))[0];
  if(!to)return;
  const spellSpeed=kind==='spell'&&({Draven:2000,Kaisa:1900})[u.en];
  const speed=shot.speed||spellSpeed||u.projectile||2000;
  const tick=ctx.t,dt=Math.max(1,Math.ceil(215*ctx.D(v,to)*T/speed-.06));
  const damage=raw*u.trickshot,depth=seen.length+1;
  (ctx.queue[tick+dt]??=[]).push({release:now=>{
    if(!living(to)||to.gearHiddenUntil>now.t||kind==='attack'&&to.untargetable)return;
    const meta={skipRicochet:true,onHit:kind==='attack'?u.trickshot**depth:0};
    const group=shot.trueRate?++u.combat.sequence:null;
    now.hit(u,to,damage,type,kind,0,1,group,tick,meta);
    // Vayne's enhanced bolt uses the new target's max HP and does not
    // independently launch a second chain of on-hit effects.
    if(shot.trueRate)now.hit(u,to,to.max*shot.trueRate*u.trickshot**depth,'true','spell',
      0,1,group,tick,{skipRicochet:true,onHit:0});
    ricochet(now,u,to,damage,type,kind,[...seen,v],shot);
  }});
}
const api={prepare,stats,opening,setup,state,redirect,execute,proc,kill,copy,summonAttack,summonTaken,finish,ricochet};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.Ensembles=api;
})(globalThis);
