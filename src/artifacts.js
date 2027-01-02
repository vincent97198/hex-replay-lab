// 19.2b artifact combat effects for the editable board. Coefficients:
// tftsimulator-set19/builds/rls-19.2.0.6179554.Set19.Shipping.live.json
// Check the 20 offensive artifact profiles against items/artifacts.py.
// Bank gold and starting hats come from the encounter. Rewards are recorded
// through ctx.reward and never silently reused by a new trial.
(function(root){
  'use strict';
  const T=30;
  function register(add){
    const put=(name,key,icon,stats,effect,unique=false)=>add(name,key,'神器',icon,stats,effect,unique);
    put('無盡之力','infinityForce','InfinityForce',{hp:300,adFactor:.30,ap:.30,armor:30,mr:30,speedFactor:.30},
      '開戰時直接套用全部屬性。');
    put('金幣蒐集者','collector','GoldCollector',{adFactor:.35,critChance:.20},
      '攻擊或技能將敵人打到低於 12% 生命時處決。每人限一件。',true);
    put('盧登驟雨','luden','LudensTempest',{adFactor:.55,ap:.55},
      '擊殺時向目標附近兩名敵人各造成溢出傷害加 130 的魔法傷害。');
    put('視界專注','horizon','HorizonFocus',{hp:250,armor:20,mr:20,manaRegen:2},
      '擊暈敵人時，對其造成 30% 最大生命的魔法傷害。');
    put('探索者護腕','seeker','SeekersArmguard',{ap:.25,armor:15,mr:15,vamp:.25},
      '本場每次參與擊殺增加 20 物防、20 魔防與 20% 魔攻。');
    put('惡鯊火箭','fishbones','Fishbones',{adFactor:.35,speedFactor:.25},
      '射程增加兩格。普攻從射程內的可選敵人隨機挑選目標。');
    put('衝擊火炮','cannon','RapidFireCannon',{speedFactor:.55,amp:.08},
      '射程增加一格，擊殺敵人後再增加一格。');
    put('銀織黎明','silvermere','SilvermereDawn',{adFactor:1.5,armor:30,mr:30,vamp:.30},
      '攻速固定 0.5，免疫暈眩，普攻擊暈目標 0.8 秒。');
    put('巫妖之禍','lich','LichBane',{ap:.55,speedFactor:.10},
      '每次施法後首次普攻附加 175、275、375、475、575 魔法傷害，對應階段 1–2、3、4、5、6 以上。');
    put('智慧末刃','wits','WitsEnd',{hp:300,armor:20,mr:20,speedFactor:.25},
      '普攻依階段額外造成 25、45、65、85、100 魔法傷害，並回復所有魔法傷害的 25%。');
    put('史提克彈簧刀','statikk','StatikkShiv',{ap:.25,speedFactor:.40},
      '每第 3 次攻擊發出 6 道電擊，每道造成 15 加額外魔攻 35% 的魔法傷害。依參考引擎，目標不足會重複命中。');
    put('泰坦九頭蛇','hydra','TitanicHydra',{hp:300,adFactor:.20,speedFactor:.20},
      '普攻對目標和鄰格敵人造成自身最大生命 2% 加物攻係數 4% 的額外物理傷害。');
    put('獄火手斧','hatchet','HellfireHatchet',{hp:400,vamp:.20},
      '普攻附加自身最大生命 3% 的物理傷害。每失去 1% 生命增加 1.5% 攻速。');
    put('閃刃','flicker','Flickerblades',{ap:.10,speedFactor:.20},
      '每次普攻增加 4% 攻速，每第 3 次普攻再增加 2% 物攻與魔攻。');
    put('破曉之核','dawncore','Dawncore',{adFactor:.20,ap:.20,manaRegen:1},
      '最大魔力降低 10，每次施法後再降低 5%，最低 15。無魔力角色不適用。');
    put('魔力之蘊','manazane','Manazane',{adFactor:.15,ap:.15,manaRegen:1},
      '首次施法後在 5 秒內回復 110 魔力。施法鎖魔時暫停。');
    put('碎船戰斧','hull','Hullcrusher',{armor:60,mr:60},
      '開戰時若沒有相鄰友軍，增加 500 生命、15% 物攻與魔攻。');
    put('昇華護符','ascension','TalismanOfAscension',{hp:450,adFactor:.20,ap:.20},
      '開戰 22 秒後增加 100% 最大生命、每秒 12 魔力及 120% 傷害增幅。');
    put('賭徒之刀','gambler','GamblersBlade',{speedFactor:.55},
      '本場預設以滿層計算，增加 30% 攻速。每人限一件。',true);
    put('帽帽果汁','cappa','CappaJuice',{adFactor:.25,ap:.25,speedFactor:.25},
      '每頂帽子加 1% 物攻和魔攻。每參與一次擊殺加一頂，陣亡後損失 20% 帽子。');
  }

  const manaUser=u=>u.maxMana>0&&!/_(Time|Ammo|Manaless|Rage)$/.test(u.role);
  const addAD=(u,n)=>{u.adFactor+=n*(u.deathbladeFactor??1)};
  const addAP=(u,n)=>{u.ap+=n*(u.apFactor??1)};
  const other=(ctx,u,p)=>p&&p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t);
  const near=(ctx,u,center)=>ctx.alive.filter(p=>other(ctx,u,p))
    .sort((a,b)=>ctx.D(a,center)-ctx.D(b,center)||(a.tie??a.i)-(b.tie??b.i));
  const stage=(ctx,u)=>Math.min(6,Math.max(2,Math.floor(ctx.stage??u.stage??4)))-2;
  const notify=(ctx,u,v,why)=>ctx.evt?.('gear',u,v,{why});
  const bank=(u)=>Math.max(0,Math.min(30,Math.floor(u.bankGold??30)));
  function earn(ctx,u,amount,note){
    u.gear.goldEarned=(u.gear.goldEarned||0)+amount;
    ctx.reward?.(u,'gold',amount,note);
  }
  function init(u){
    const g=u.gear;
    u.range+=(g.cannon||0)+2*(g.fishbones||0);
    if(g.gambler){
      g.bankBonus=bank(u);
      u.speedFactor+=g.bankBonus*.01;
    }
    if(g.dawncore&&manaUser(u)&&u.maxMana>15)u.maxMana=Math.max(15,u.maxMana-10*g.dawncore);
    if(g.statikk||g.flicker||g.fishbones||g.gambler)g.launches=0;
    if(g.fishbones||g.gambler)g.attacks=0;
    if(g.cappa){
      g.hats=Math.max(0,Math.floor(u.hats??0));
      u.ap+=.01*g.hats*g.cappa;u.adFactor+=.01*g.hats*g.cappa;
    }
    if(g.lich)g.lichShots=new Set();
  }
  function start(ctx,u){
    const g=u.gear;
    if(g.silvermere)u.speedFactor=u.as>0?.5/u.as:1;
    if(!g.hull||ctx.alive.some(p=>p!==u&&p.team===u.team&&p.hp>0&&ctx.D(p,u)===1))return;
    const bonus=500*g.hull;
    u.max+=bonus;u.hp+=bonus;
    addAD(u,.15*g.hull);addAP(u,.15*g.hull);
    notify(ctx,u,u,'碎船戰斧 · 鄰格無友軍');
  }
  function advanceSpeed(u){
    const g=u.gear;
    if(g.silvermere){u.speedFactor=u.as>0?.5/u.as:1;return}
    if(!g.hatchet)return;
    const bonus=.015*g.hatchet*Math.max(0,Math.floor(100*(1-u.hp/u.max)+1e-8));
    u.speedFactor+=bonus-(g.hatchetBonus||0);
    g.hatchetBonus=bonus;
  }
  function tick(ctx,u){
    const g=u.gear;
    if(u.hp<=0)return;
    if(g.ascension&&!g.ascended&&ctx.t>=22*T){
      g.ascended=true;
      const plus=u.max*g.ascension;
      u.max+=plus;u.hp+=plus;
      u.amp+=1.20*g.ascension;u.manaRegen+=12*g.ascension;
      notify(ctx,u,u,'昇華護符 · 昇華');
    }
    if(g.gambler&&bank(u)!==g.bankBonus){
      const value=bank(u);
      u.speedFactor+=(value-g.bankBonus)*.01;
      g.bankBonus=value;
    }
    if(g.manaPulse&&ctx.t>=g.manaPulse){
      g.manaPulse+=3;
      const lock=u.combat?.manaUntil??u.front?.busyUntil??0;
      const shieldLock=u.front?.shieldLockEnd>ctx.t&&u.shields?.has('skill');
      if(ctx.t>=lock&&!shieldLock){
        const amount=Math.min(2.2,g.manaLeft);
        const cap=ctx.maxMana?.(u)??u.maxMana;
        if(u.mana<cap){
          u.mana+=amount*g.manazane*(u.manaFactor??1);
          if(u.front&&u.mana>=cap)u.front.manaAt=ctx.t;
        }
        g.manaLeft-=amount;
        if(g.manaLeft<=1e-7)g.manaPulse=0;
      }
    }
    advanceSpeed(u);
  }
  function pick(ctx,u,v){
    const g=u.gear;
    if(!g.fishbones)return v;
    const pool=ctx.alive.filter(p=>other(ctx,u,p)&&!p.untargetable&&ctx.D(u,p)<=u.range);
    if(!pool.length)return v;
    const r=ctx.uniform(ctx.seed,u.i,0x67ac00+g.attacks);
    return pool[Math.floor(r*pool.length)]||v;
  }
  function cast(ctx,u){
    const g=u.gear;
    if(g.lich)g.armed=true;
    if(!manaUser(u))return;
    // Dawncore.performAbility subtracts a flat amount calculated from
    // effective mana. K/DA is a separate, later multiplicative channel.
    for(let i=0;i<(g.dawncore||0);i++){
      const effective=ctx.maxMana?.(u)??u.maxMana;
      if(effective<=15)break;
      u.maxMana-=Math.min(.05*effective,effective-15);
    }
    if(g.manazane&&g.manaLeft===undefined){g.manaLeft=110;g.manaPulse=ctx.t+3}
  }
  // Only append to the current batch before it is allocated. Post-death
  // effects and callers without a batch hook use a separate follow-up tick.
  function proc(ctx,u,v,n,type='magic',immediate=false){
    if(!(n>0)||!other(ctx,u,v))return;
    const at=ctx.t;
    if(immediate){ctx.hit(u,v,n,type,'item',0,1,null,at);return}
    (ctx.queue[at+1]??=[]).push({release:now=>{
      if(other(now,u,v))now.hit(u,v,n,type,'item',0,1,null,at);
    }});
  }
  function onAttack(ctx,u,v,critical,id,eff){
    const g=u.gear;
    if(g.launches!==undefined)g.launches++;
    const normal=eff===undefined?(id==null||id<=10000):eff>0;
    if(normal&&g.attacks!==undefined)g.attacks++;
    if(normal&&g.gambler&&ctx.uniform?.(ctx.seed,u.i,0x6aa000+g.attacks)<.06)
      earn(ctx,u,1,'賭徒之刀');
    if(g.flicker){
      u.speedFactor+=.04*g.flicker;
      if(g.launches%3===0){
        addAD(u,.02*g.flicker);addAP(u,.02*g.flicker);
      }
    }
    // Synthetic launches (group IDs above 10000) stack launch effects but
    // don't discharge a spellblade on a projectile fired before the cast.
    if(g.armed&&normal){
      g.armed=false;
      g.lichShots.add(id??null);
    }
    if(g.statikk&&g.launches%3===0){
      const foes=near(ctx,u,v||u);
      const raw=(15+35*(u.ap-1))*g.statikk;
      for(let i=0;i<6&&foes.length;i++)proc(ctx,u,foes[i%foes.length],raw,'magic',!!ctx.collecting);
    }
    if(g.silvermere)advanceSpeed(u);
  }
  function unstoppable(ctx,u){return !!u.gear.silvermere}
  function onStun(ctx,u,v){
    if(u.gear.horizon&&other(ctx,u,v))proc(ctx,u,v,.30*v.max*u.gear.horizon,'magic',!!ctx.collecting);
  }
  function effectiveness(u,kind,id,eff){
    // Jhin's fourth shot is reported as a spell but has an attack ID.
    const fourth=u.en==='Jhin'&&kind==='spell'&&id!=null&&id>0&&id<=10000&&id%4===0;
    return eff??(kind==='attack'||fourth?1:0);
  }
  function cleave(ctx,u,v,fraction,immediate){
    const raw=(.02*u.max+.04*u.adFactor)*u.amp*u.gear.hydra*fraction;
    for(const p of ctx.alive)if(other(ctx,u,p)&&ctx.D(v,p)<=1)proc(ctx,u,p,raw,'physical',immediate);
  }
  function onContact(ctx,u,v,kind,id,eff,shotId,immediate){
    const g=u.gear;
    const fraction=effectiveness(u,kind,id,eff);
    if(!(fraction>0))return;
    if(g.hydra&&!immediate)cleave(ctx,u,v,fraction,false);
    if(g.silvermere&&other(ctx,u,v)&&!ctx.unstoppable?.(v)){
      const ticks=ctx.ccTicks?.(24)??24;
      if(ticks>0){
        v.stun=Math.max(v.stun||0,ctx.t+ticks);
        ctx.evt('stun',u,v,{value:ticks/T});
      }
    }
    if(g.lich&&(g.lichShots.delete(shotId??id??null)||g.lichShots.delete(null))){
      proc(ctx,u,v,[175,275,375,475,575][stage(ctx,u)]*g.lich*fraction,'magic',immediate);
    }
    if(g.wits)proc(ctx,u,v,[25,45,65,85,100][stage(ctx,u)]*g.wits*fraction,'magic',immediate);
    if(g.hatchet)proc(ctx,u,v,.03*u.max*g.hatchet*fraction,'physical',immediate);
  }
  function impacts(ctx,pending){
    ctx.artifactImpacts=true;
    const original=pending.length;
    // ONHIT_PRE (Hydra) and ONHIT_AFTER from artifacts.py surround their
    // own contact, before the Collector tests a later allied damage packet.
    let ordered=null;
    for(let i=0;i<original;i++){
      const e=pending[i];
      const g=e.u.gear;
      if(!(e.n>0)||e.kind==='item'||e.kind==='trait'||!g||
          !(g.hydra||g.silvermere||g.lich||g.wits||g.hatchet)){
        if(ordered)ordered.push(e);
        continue;
      }
      const start=pending.length;
      if(g.hydra)cleave(ctx,e.u,e.v,effectiveness(e.u,e.kind,e.group,e.eff),true);
      const after=pending.length;
      onContact(ctx,e.u,e.v,e.kind,e.group,e.eff,e.shotId,true);
      if(pending.length>start&&!ordered)ordered=pending.slice(0,i);
      if(ordered){
        for(let k=start;k<after;k++)ordered.push(pending[k]);
        ordered.push(e);
        for(let k=after;k<pending.length;k++)ordered.push(pending[k]);
      }
    }
    if(ordered)for(let i=0;i<ordered.length;i++)pending[i]=ordered[i];
  }
  function onDamage(ctx,u,v,value,type,kind,critical,id,eff,shotId){
    if(!(value>0))return;
    const g=u.gear;
    if(g.cappa||g.seeker)(v.gear.contributors??=new Set()).add(u);
    if(g.wits&&type==='magic'&&u.hp>0)u.drain+=value*.25*g.wits;
    if(!ctx.artifactImpacts&&kind!=='item'&&kind!=='trait')
      onContact(ctx,u,v,kind,id,eff,shotId,false);
  }
  function execute(ctx,u,v,hpLeft){
    return !!u.gear.collector&&hpLeft>0&&hpLeft<.12*v.max&&
      !(v.gearHiddenUntil>ctx.t)&&!(v.gear.edge&&!v.gear.edgeUsed);
  }
  // Follow the stable contact order within one simultaneous packet. Damage
  // from an ally arriving later cannot turn a previous shot into an execute.
  function execution(ctx,v,group){
    if(!group.some(e=>e.u.gear?.collector))return null;
    let remaining=v.hp+(v.shield||0);
    for(const e of group){
      const before=remaining;
      remaining-=e.n;
      if(remaining<=0)break;
      if(remaining>=v.hp||remaining>=before||!(e.kind==='attack'||e.kind==='spell'))continue;
      if(execute(ctx,e.u,v,remaining)){
        v.gear.executedBy=e.u;v.gear.executedAt=ctx.t;
        return e;
      }
    }
    return null;
  }
  function onKill(ctx,killer,v,overkill=0){
    const g=killer.gear;
    if(v.gear.cappa){
      const count=Math.floor(v.gear.hats*.8+1e-8);
      const lost=v.gear.hats-count;
      v.gear.hats=count;
      addAP(v,-.01*lost*v.gear.cappa);addAD(v,-.01*lost*v.gear.cappa);
    }
    if(v.gear.executedBy===killer&&v.gear.executedAt===ctx.t&&!v.summon&&!v.isSummon){
      if(ctx.uniform?.(ctx.seed,killer.i,0x6bb000+v.i)<.25)earn(ctx,killer,1,'金幣蒐集者');
      delete v.gear.executedBy;
    }
    if(g.cannon&&killer.hp>0)killer.range+=g.cannon;
    if(g.luden){
      const amount=(130+Math.max(0,overkill))*g.luden;
      for(const p of near(ctx,killer,v).filter(x=>x!==v).slice(0,2))proc(ctx,killer,p,amount);
    }
    // Count a contributor once per victim even after multi-hit attacks.
    const assisted=v.gear.contributors||new Set();
    assisted.add(killer);
    for(const p of assisted){
      if(p.hp<=0)continue;
      const a=p.gear;
      if(a.seeker){
        p.armor+=20*a.seeker;p.mr+=20*a.seeker;
        addAP(p,.20*a.seeker);
      }
      if(a.cappa){
        a.hats++;
        addAP(p,.01*a.cappa);addAD(p,.01*a.cappa);
      }
    }
    delete v.gear.contributors;
  }
  function afterDamage(ctx,u){if(u.hp>0)advanceSpeed(u)}
  // No remaining artifact from this 20-item table modifies all received or
  // dealt damage independently of the stats and trigger effects above.
  const out=(ctx,u,v,n)=>n,reduce=(ctx,v,n)=>n;
  const Artifacts=Object.freeze({register,init,start,tick,onAttack,onDamage,cast,out,reduce,impacts,execution,
    afterDamage,unstoppable,pick,execute,onKill,onStun});
  if(typeof module==='object'&&module.exports)module.exports=Artifacts;
  else root.Artifacts=Artifacts;
})(globalThis);
