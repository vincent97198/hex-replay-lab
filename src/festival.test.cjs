const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./festival'),pool=require('./champs'),H=require('./hex'),Aim=require('./aim');
function sim(en,options={},range=1){
 const hero=pool[en],u={...hero,star:2,i:0,team:0,c:1,r:3,hp:hero.life[1],max:hero.life[1],ad:hero.damage[1],ap:1,adFactor:1,speedFactor:hero.role.includes('Fighter')?1.2:1,manaRegen:0,critChance:.25,critMult:1.4,stun:0,stepUntil:0,...options};
 const foes=[{c:1+range,r:3},{c:1+range,r:4},{c:1+range,r:2}].map((p,k)=>({...p,i:k+1,team:1,hp:9999,max:9999,armor:40,mr:40}));
 const casts=[],hits=[],heals=[],guards=[],attacks=[],events=[];
 const ctx={alive:[u,...foes],queue:[],t:0,D:H.distance,hit:(a,p,n,type,kind)=>hits.push({t:ctx.t-1,n,p:p.i,type,kind}),attack:(a,i)=>{attacks.push(ctx.t-1);return 0},cast:()=>casts.push(ctx.t-1),evt:(x)=>events.push(x),hp:(u,n)=>heals.push(n),guard:(u,n)=>guards.push(n)};
 F.init(u);
 function until(n){
 while(ctx.t<n){ctx.t++;F.tick(ctx,u);F.act(ctx,u,foes[0]);Aim.resolve(ctx)}
 }
 return{ctx,u,foes,casts,hits,heals,guards,attacks,events,until}
}
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const close=(n,m)=>assert.ok(Math.abs(n-m)<1e-7,n+' vs '+m);
test('Live adapter: all six profiles at each ordinary star level; no overlapping cells or invalid hits',()=>{
 const row=require('./loadout').row, fight=require('./fight'),ref=require('./traces.json');
 for(const en of Object.keys(F.skills))for(const star of [1,2,3]){
   const actor=row({en,team:0,r:3,c:3,star,items:[]});
   const target={...row({en:'Gragas',team:1,star:1,r:4,c:3,items:[]}),hp:1e8,ad:0,as:.01,maxMana:1e7};
   const b=fight([actor,target],ref,{teams:[{rising:4,sonaBand:'KDA'},{}]});
   const u=b.units[0],label=en+' '+star;
   assert.equal(b.ticks,1350,label);
   assert.equal(b.outcome,'timeout',label);assert.equal(b.winner,-1,label);
   assert.ok(u.castCount>0&&u.dealt>0&&Number.isFinite(u.dealt),label);
   assert.ok(b.events.some(h=>h.type==='hit'&&h.a===0&&h.kind==='spell'&&h.value>0),label);
   assert.ok(b.frames.every(([a,p])=>a.r!==p.r||a.c!==p.c),label);
   if(en==='Nunu')assert.ok(u.steps>10,label);
   if(en==='SeraphineIndie')assert.equal(u.seraphineForm,3);
   if(en==='Sona'&&star===2)assert.deepEqual(b.events.filter(h=>h.type==='cast').map(h=>h.t),[911]);
 }
});
test('Sona 19.2b reference pulse times, split stun/shields, no basic attacks',()=>{
 const s=sim('Sona',{},4);
 s.ctx.alive.push({...s.u,i:4,r:2,c:1});
 s.until(1800);
 assert.deepEqual(s.casts,[640,1358]);
 assert.deepEqual(s.hits.slice(0,3).map(h=>h.t),[33,33,33]);
 assert.equal(s.hits[3].t,122);
 assert.deepEqual(s.attacks,[]);
 assert.ok(s.hits.every(h=>h.kind==='spell'));
 assert.equal(s.guards.filter(n=>n===325).length,4);
 assert.equal(s.events.filter(n=>n==='stun').length,6);
 close(sum(s.hits.filter(x=>x.n>180).map(x=>x.n)),5500);
 const k=sim('Sona',{sonaBand:'KDA'},4);
 k.until(1800);assert.deepEqual(k.casts,[910]);
});
test('Seraphine 19.2b: 30 primary notes, six extras and a high note for each enemy',()=>{
 for (let form=1;form<=3;form++){
   const s=sim('SeraphineIndie',{seraphineForm:form},4);
   s.until(1800);
   assert.deepEqual(s.casts,[209,460,736,1027,1278,1546]);
   const first=s.hits.filter(h=>h.t<400&&h.kind==='spell');
   assert.equal(first.filter(h=>h.n===26).length,30);
   assert.equal(first.filter(h=>h.n===30).length,form>1?6:0);
   assert.equal(first.filter(h=>h.n===68).length,form>2?3:0);
   assert.equal(first.find(h=>h.n===26).t,232);
 }
});
test('Nunu moves toward fresh targets without crossing an occupied hex and accelerates on cast',()=>{
 const s=sim('Nunu');
 s.until(1);
 const first=s.u.combat.stepTicks;
 const plan=F.route(s.ctx,s.u,{});
 assert.ok(plan.path.length===1&&s.ctx.alive.every(p=>H.distance(p,plan.path[0])>0));
 assert.equal(H.distance(s.u,plan.path[0]),1);
 s.until(245);
 assert.equal(s.casts[0],166);
 assert.ok(s.u.combat.stepTicks<first);
 const hits=s.hits.filter(h=>h.p===1);
 assert.ok(hits.every((h,i)=>!i||h.t>=hits[i-1].t+30));
 close(hits.at(-1).n,180*1.3);
 const standard={path:[]};
 assert.equal(F.route(s.ctx,{en:'Jhin'},standard),standard);
});
test('Wukong transfers only the defenses actually stolen on the returning pass',()=>{
 const s=sim('Wukong',{mana:100});
 const def=s.u.armor;
 s.foes[0].armor=3;
 s.until(14);
 assert.equal(s.u.armor,def);assert.equal(s.foes[0].armor,0);
 s.until(45);
 assert.equal(s.u.armor,def+23);assert.equal(s.u.mr,def+30);
 close(sum(s.heals),500+.08*s.u.max);
 assert.equal(s.hits.filter(h=>h.n===45).length,6);
});
test('Lee Sin chains grow by one move and a second punch on the same target adds true damage',()=>{
 const s=sim('LeeSin');
 s.until(540);
 const direct=s.hits.filter(h=>h.p===1&&h.kind==='spell');
 [340,153,153,153].forEach((n,i)=>close(direct[i].n,n));
 assert.equal(direct.filter(h=>h.n===765).length,2);
 assert.equal(s.hits.filter(h=>h.type==='true'&&h.n===3060).length,1);
 assert.equal(s.events.filter(e=>e==='stun').length,3);
});
test('Janna deals the full storm amount over 90 half-second pulses, without recast stacking',()=>{
 const s=sim('Janna',{},4);
 s.until(2150);
 const storm=s.hits.filter(h=>h.p===1&&h.kind==='spell'&&h.n<100);
 assert.equal(storm.length,90);
 close(sum(storm.map(h=>h.n)),3000);
 assert.equal(storm[0].t,s.casts[3]+15);
 assert.equal(storm.at(-1).t,s.casts[3]+45*30);
 assert.equal(s.hits.filter(h=>h.n===250&&h.t<s.casts[1]).length,3);
});
