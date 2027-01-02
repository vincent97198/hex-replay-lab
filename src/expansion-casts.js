// Coefficients are in champs.json. Locke uses the 6179554 chrono. For the
// other four, use the Dec 10 MetaTFT curves and Dec 23 chess.json text.
// Target ties, line widths and missing animation times are estimates.
(function(root){
  'use strict';
  const OT=typeof module==='object'?require('./overtime'):root.Overtime;
  const H=typeof module==='object'?require('./hex'):root.Hex;
  const T=30,up=s=>Math.ceil(T*s-.06),cell=p=>({c:p.c,r:p.r});
  const grid=Array.from({length:56},(_,i)=>({r:Math.floor(i/7),c:i%7}));
  const skills=Object.freeze({
    Locke:'普攻附加魔法傷害。向四格內最遠敵人投出三枚魂釘，標記沿途敵人後瞬移追擊。每枚標記提高自身對該目標的傷害。',
    Lulu:'輪流強化友軍。第一招提供遞減攻速與命中魔傷，第二招暫時增加生命並每秒傷害鄰敵，皆持續五秒。',
    Nidalee:'施法時生命高於 75% 變身連撲，否則治療自己並投擲標槍，散落三朵花。豹形低於半血時跳回人形。',
    Pyke:'對目標及 X 形範圍內其他敵人造成物傷，處決低生命敵人。敵方跌破門檻時可額外出擊，再返回原目標。',
    Rakan:'本體和分身各自衝向敵群，投出羽毛分攤魔傷。本體命中兩格內敵人並擊飛，分身範圍一格。'
  });
  const V=(u,k)=>u.ability[k][Math.min(u.star,3)-1];
  const live=p=>p&&p.hp>0;
  const enemy=(c,u,v)=>live(v)&&u.team!==v.team&&!(v.gearHiddenUntil>c.t);
  const tie=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
  const near=(c,u,p=u,n=Infinity)=>c.alive.filter(v=>enemy(c,u,v)&&c.D(p,v)<=n)
    .sort((a,b)=>c.D(p,a)-c.D(p,b)||tie(a,b));
  const free=(c,p)=>!c.alive.some(q=>live(q)&&!c.D(q,p));
  const cost=(c,u)=>c.maxMana?.(u)??u.maxMana;
  const xy=p=>[p.c+.5*(p.r%2),p.r*Math.sqrt(.75)];
  function jump(c,u,p){
    if(!p||!free(c,p))return;
    c.move(u,p,true);u.path=[];
  }
  function beside(c,u,p){
    if(c.D(u,p)===1)return;
    jump(c,u,H.neighbors(p).filter(q=>free(c,q)).sort((a,b)=>c.D(a,u)-c.D(b,u))[0]);
  }
  function later(c,u,dt,fn,fired=false){
    (c.queue[c.t+dt]??=[]).push({release:now=>{if(fired||live(u))fn(now)}});
  }
  function hit(c,u,v,n,type='magic',kind='spell',id=++u.combat.seq,at=null){
    if(!enemy(c,u,v)||n<=0||(kind==='attack'&&v.untargetable))return;
    c.hit(u,v,n,type,kind,kind==='attack'||u.canSpellCrit?u.critChance:0,u.critMult,id,at);
  }
  function init(u){
    if(!Object.hasOwn(skills,u.en))return;
    u.combat={seq:10000,busyUntil:0,manaUntil:0,ready:Infinity,shots:0,casts:0,
      next:null,elapsed:0,regenIndex:1,mpa:u.en==='Lulu'?7:10,regen:u.en==='Lulu'?2:0};
    if(u.en==='Locke')u.combat.marks=new Map();
    if(u.en==='Nidalee')Object.assign(u.combat,{cougar:false,reach:u.range,pounce:0});
    if(u.en==='Pyke')u.combat.low=new Set();
  }
  function setup(c){
    for(const u of c.units.slice()){
      if(u.en!=='Rakan'||u.summoned||u.strongest===false||!live(u))continue;
      const catalog=(typeof module==='object'?require('./equipment'):root.Equipment).catalog;
      const base=(typeof module==='object'?require('./loadout'):root.Loadout).pool.Rakan;
      // Boy Band (Dec 10 trait text) lists completed, Radiant and Emblem
      // items. Support, component and Tactician items are separate classes.
      const items=u.items.filter(name=>['物攻','魔法','坦克','功能','光明','徽章'].includes(catalog[name]?.category));
      const chosen=u.settings?.cloneCells||[];
      const valid=p=>p&&Number.isInteger(p.r)&&Number.isInteger(p.c)&&p.c>=0&&p.c<7&&Math.floor(p.r/4)===u.team;
      for(let i=0;i<V(u,'NumClones');i++){
        const anchor=valid(chosen[i])?chosen[i]:u;
        const cells=grid.filter(p=>valid(p)&&free(c,p)).sort((a,b)=>c.D(a,anchor)-c.D(b,anchor)||c.D(a,u)-c.D(b,u));
        const spot=cells.find(p=>!chosen.slice(i+1).some(q=>valid(q)&&!c.D(p,q)))||cells[0];
        if(!spot)break;
        const clone=c.summon(u,{...spot,openingKey:'cloneCells',openingIndex:i,name:u.name+'分身',clone:true,items,actSummon:act,role:u.role,
          hp:u.max*V(u,'CloneHealthMulitiplier'),ad:base.damage[u.star-1],as:base.as,
          range:base.range,mana:base.mana,maxMana:base.maxMana,projectile:base.projectile,
          armor:base.armor,mr:base.mr});
        if(!clone)continue;
        Object.assign(clone,{model:'expansion',ability:u.ability,lock:u.lock,release:u.release,
          cloneMultiplier:V(u,'CloneDamageMultiplier'),en:'Rakan',star:u.star});
        init(clone);
      }
    }
  }
  function out(c,u,v,n){
    if(u.cloneMultiplier!=null)return n*u.cloneMultiplier;
    if(u.en==='Locke')return n*(1+(u.combat.marks.get(v)||0)*V(u,'BonusPercentPerNail'));
    return n;
  }
  function contact(c,u,v,eff){
    if(!(eff>0))return;
    for(const [from,b] of u.whimsy||[])if(c.t<b.end)hit(c,from,v,b.magic*eff);
  }
  function lulu(c,u){
    const whimsy=u.combat.casts%2===1;
    const friends=c.alive.filter(p=>live(p)&&p.team===u.team&&p!==u);
    const score=p=>whimsy?p.ad*p.adFactor*p.as*p.speedFactor:1-p.hp/p.max;
    const target=friends.sort((a,b)=>score(b)-score(a)||c.D(u,a)-c.D(u,b)||tie(a,b))[0]||u;
    if(whimsy){
      const map=target.whimsy??=new Map(),prev=map.get(u);
      const bonus=V(u,'WhimsyASFlat')+V(u,'WhimsyAS_AP')*u.ap;
      target.speedFactor+=bonus-(prev?.current||0);
      map.set(u,{start:c.t,end:c.t+T*V(u,'WhimsyDuration'),bonus,current:bonus,magic:V(u,'WhimsyMagicDamageBonus')*u.ap});
    }else{
      const map=target.wildGrowth??=new Map(),prev=map.get(u),old=target.max;
      const amount=V(u,'WildGrowthHealth')*u.ap;
      // Sett's setter also grants bonus HP. Refresh by raw delta, but
      // remove the actual max-HP gain accumulated on this target.
      const delta=amount-(prev?.amount||0);
      target.max+=delta;
      target.hp=Math.max(1,Math.min(target.max,target.hp+delta));
      const interval=T*V(u,'WildGrowthTickInterval');
      map.set(u,{end:c.t+T*V(u,'WildGrowthDuration'),interval,next:c.t+interval,
        amount,added:target.max-old+(prev?.added||0),magic:V(u,'WildGrowthPerTickDamage')*u.ap});
    }
    c.evt?.('trait',u,target,{why:whimsy?'奇思妙想':'狂野生長'});
  }
  function buffs(c,p){
    for(const [u,b] of p.whimsy||[]){
      const current=b.bonus*Math.max(0,(b.end-c.t)/(b.end-b.start));
      p.speedFactor+=current-b.current;b.current=current;
      if(c.t>=b.end)p.whimsy.delete(u);
    }
    for(const [u,b] of p.wildGrowth||[]){
      if(c.t>=b.next){
        for(const v of near(c,p,p,1))hit(c,u,v,b.magic);
        b.next+=b.interval;
      }
      if(c.t>=b.end){
        p.max=Math.max(1,p.max-b.added);p.hp=Math.max(1,Math.min(p.max,p.hp-b.added));
        p.wildGrowth.delete(u);
      }
    }
  }
  function lock(c,u,n){
    const s=u.combat;
    s.busyUntil=c.t+n;s.manaUntil=s.busyUntil-1;s.next=null;s.elapsed=0;
  }
  function locke(c,u,v){
    const n=V(u,'SearchHexRange'),pool=near(c,u,u,n).filter(p=>!p.untargetable);
    const focus=pool.sort((a,b)=>c.D(u,b)-c.D(u,a)||tie(a,b))[0]||v;
    const travel=up(c.D(u,focus)*215/2200),base=up(.9788)+travel;
    lock(c,u,base+up(.7716)+1);
    for(const t of [.3146,.640,.9788])later(c,u,up(t),now=>{
      const [x,y]=xy(u),[tx,ty]=xy(focus),dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy)||1;
      const at=now.t;
      for(const p of near(now,u)){
        const [a,b]=xy(p),along=((a-x)*dx+(b-y)*dy)/d;
        if(along<=0||along>d+.05||Math.abs((a-x)*dy-(b-y)*dx)>.5*d)continue;
        later(now,u,Math.max(1,up(now.D(u,p)*215/2200)),land=>{
          if(!enemy(land,u,p))return;
          hit(land,u,p,V(u,'APDamage')*u.ap,'magic','spell',++u.combat.seq,at);
          const marks=u.combat.marks;marks.set(p,(marks.get(p)||0)+1);
        },true);
      }
    });
    later(c,u,base+up(.2649),now=>{if(live(focus))beside(now,u,focus)});
    later(c,u,base+up(.6379),now=>hit(now,u,focus,V(u,'FinalAPDamage')*u.ap));
  }
  function transform(c,u,cougar){
    const s=u.combat;
    if(s.cougar===cougar)return;
    s.cougar=cougar;s.pounce++;
    u.range=cougar?Math.max(1,s.reach-5):s.reach;
    if(cougar){
      s.cut=Math.min(V(u,'CougarManaReduction'),Math.max(0,u.maxMana-15));
      u.maxMana-=s.cut;
    }else u.maxMana+=s.cut;
    c.evt?.('trait',u,u,{why:cougar?'轉為豹形':'轉為人形'});
  }
  function nidalee(c,u,v){
    const s=u.combat;
    transform(c,u,u.hp/u.max>V(u,'HealthThresholdCougar'));
    if(s.cougar){
      const count=V(u,'NumPounces'),id=++s.pounce,step=count>10?1:9;
      lock(c,u,step*count+6);
      for(let i=0;i<count;i++)later(c,u,(i+1)*step,now=>{
        if(s.pounce!==id)return;
        const nearFocus=near(now,u,u,V(u,'PounceSearchRadius')).filter(p=>!p.untargetable);
        const p=i===0&&enemy(now,u,v)?v:nearFocus[i%nearFocus.length]||near(now,u).find(q=>!q.untargetable);
        if(!p)return;
        beside(now,u,p);
        hit(now,u,p,V(u,'PounceDamageAP')*u.ap*(1+i*V(u,'ExtraDamagePercentPerPounce')));
      });
      return;
    }
    c.hp(u,V(u,'HealAP')*u.ap);
    later(c,u,10,now=>{
      const at=now.t;
      later(now,u,Math.max(1,up(now.D(u,v)*215/1800)),land=>{
        if(!enemy(land,u,v))return;
        hit(land,u,v,V(u,'SpearDamageAP')*u.ap,'magic','spell',++s.seq,at);
        const cells=H.neighbors(v),n=V(u,'NumFlowers');
        for(let i=0;i<n;i++){
          const spot=cells[Math.floor(i*cells.length/n)];
          later(land,u,15,end=>{
            for(const p of near(end,u,spot,V(u,'AOEHexRange')))hit(end,u,p,V(u,'FlowerDamageAP')*u.ap);
          },true);
        }
      },true);
    });
  }
  function rakan(c,u,v){
    const n=V(u,'NumFeathers'),reach=u.clone?1:2;
    const foes=near(c,u);
    const candidates=grid.filter(p=>c.D(p,u)<=3&&(free(c,p)||!c.D(p,u)));
    const count=p=>foes.reduce((s,q)=>s+Number(c.D(p,q)<=reach),0);
    const spot=candidates.sort((a,b)=>count(b)-count(a)||c.D(a,v)-c.D(b,v)||c.D(a,u)-c.D(b,u))[0];
    jump(c,u,spot);
    later(c,u,6,now=>{
      const targets=near(now,u,u,reach);
      if(!u.clone)for(const p of targets)if(!now.unstoppable?.(p)){
        const base=up(V(u,'KnockupDuration')),ticks=now.ccTicks?.(base)??base;
        if(ticks<=0)continue;
        p.stun=Math.max(p.stun||0,now.t+ticks);
        now.evt('stun',u,p,{value:ticks/T});
      }
      for(let i=0;i<n;i++)later(now,u,1+Math.floor(i*18/n),end=>{
        const p=targets.length&&targets[i%targets.length];
        const to=enemy(end,u,p)?p:near(end,u,u,reach)[0];
        if(to)hit(end,u,to,V(u,'APDamage')*u.ap);
      });
    });
  }
  const threshold=u=>Math.min(1,V(u,'ExecuteBase')+V(u,'ExecuteAP')*u.ap);
  function execution(c,v,group,left){
    if(!(left>0)||v.gear?.edge&&!v.gear.edgeUsed)return null;
    return group.find(e=>e.u.en==='Pyke'&&e.kind==='spell'&&left<v.max*threshold(e.u))||null;
  }
  function pyke(c,u,v,passive){
    const origin=cell(u),returnTo=u.target;
    if(passive)beside(c,u,v);
    const impact=now=>{
      hit(now,u,v,V(u,'BigBoomADDamage')*u.adFactor,'physical');
      const [x,y]=xy(v);
      for(const p of near(now,u,v,2))if(p!==v){
        const [a,b]=xy(p);
        if(Math.abs(Math.abs(a-x)*Math.sqrt(3)-Math.abs(b-y))<.5)
          hit(now,u,p,V(u,'DashADDamage')*u.adFactor,'physical');
      }
    };
    if(passive){
      impact(c);
      later(c,u,6,now=>{
        if(enemy(now,u,returnTo))beside(now,u,returnTo);
        else jump(now,u,origin);
      });
    }else later(c,u,10,impact);
  }
  function state(c){
    for(const u of c.alive){
      if(!live(u))continue;
      if(u.whimsy||u.wildGrowth)buffs(c,u);
      if(u.summoned&&u.clone)tick(c,u);
      if(u.en!=='Pyke'||!u.combat?.low||u.stun>c.t)continue;
      const low=u.combat.low;
      for(const p of near(c,u)){
        if(p.hp>=p.max*threshold(u)){low.delete(p);continue}
        if(low.has(p)||p.untargetable||u.combat.returning>c.t)continue;
        low.add(p);u.combat.returning=c.t+12;
        u.combat.busyUntil=Math.max(u.combat.busyUntil,c.t+12);
        c.cast(u,p);pyke(c,u,p,true);
      }
    }
  }
  function gain(c,u,n){
    const s=u.combat;
    if(c.t<s.manaUntil||u.mana>=cost(c,u)||n<=0)return;
    u.mana+=n*u.manaFactor;
    if(u.mana>=cost(c,u))s.ready=c.t+1;
  }
  function tick(c,u){
    const s=u.combat;
    if(!live(u)||!s)return;
    if(s.cougar&&u.hp/u.max<V(u,'HealthThresholdHuman')){
      transform(c,u,false);
      const pool=near(c,u),dist=p=>Math.min(...pool.map(v=>c.D(p,v)));
      const spots=grid.filter(p=>free(c,p)&&c.D(p,u)<=3);
      if(pool.length)jump(c,u,spots.sort((a,b)=>dist(b)-dist(a)||c.D(b,u)-c.D(a,u))[0]);
      lock(c,u,6);
    }
    while(c.t-1>=Math.ceil(s.regenIndex*7.5)){
      s.regenIndex++;gain(c,u,(s.regen+u.manaRegen)*.25);
    }
    if(u.mana>=cost(c,u)&&s.ready===Infinity)s.ready=c.t+1;
  }
  function cast(c,u,v){
    const s=u.combat;
    u.mana=Math.max(0,u.mana-cost(c,u));s.ready=Infinity;s.casts++;
    lock(c,u,u.lock||30);c.cast(u,v);
    switch(u.en){
      case 'Locke':locke(c,u,v);break;
      case 'Lulu':later(c,u,9,now=>lulu(now,u));break;
      case 'Rakan':rakan(c,u,v);break;
      case 'Pyke':pyke(c,u,v,false);break;
      case 'Nidalee':nidalee(c,u,v);break;
    }
  }
  function act(c,u,v){
    const s=u.combat;
    if(!s||!live(u)||u.stun>c.t||u.stepUntil>c.t||s.busyUntil>c.t||
       !enemy(c,u,v)||v.untargetable||c.D(u,v)>u.range)return;
    if(c.t>=s.ready&&u.mana>=cost(c,u)){cast(c,u,v);return}
    const speed=OT.speed(u);
    if(s.next===null)s.next=Math.max(1,Math.round((u.release||9)*Math.min(1,u.as/speed)));
    if(s.elapsed++<Math.round(s.next))return;
    s.next+=T/speed;
    const p=c.pickAttack?.(u,v)??v,id=++s.shots,extra=c.attack(u,id,1,p)??0;
    const raw=u.ad*u.adFactor,at=c.t;
    if(!s.cougar&&u.projectile){
      later(c,u,Math.max(1,up(215*c.D(u,p)/u.projectile)),now=>hit(now,u,p,raw,'physical','attack',id,at),true);
    }else hit(c,u,p,raw,'physical','attack',id);
    if(u.en==='Locke')hit(c,u,p,V(u,'AP_DamageOnAttack')*u.ap);
    gain(c,u,s.mpa+extra);
  }
  const ExpansionCasts=Object.freeze({skills,init,setup,state,tick,act,taken(){},execution,contact,out});
  if(typeof module==='object'&&module.exports)module.exports=ExpansionCasts;
  else root.ExpansionCasts=ExpansionCasts;
})(globalThis);
