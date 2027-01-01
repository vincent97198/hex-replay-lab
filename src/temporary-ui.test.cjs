'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const names=['精進之矛','大天使之杖','納什之牙'];
// Execute the actual unbundled canvas renderer and inspector. Final unit
// values deliberately differ from every frame to catch a look-ahead.
function fixture(){
  const nodes=new Map(),icons=[],noop=()=>{};
  const painter=new Proxy({drawImage(img){icons.push(img.src)}},{get:(o,k)=>o[k]??noop});
  const node=()=>Object.assign(new EventTarget(),{
    style:{},dataset:{},classList:{toggle:noop},setAttribute:noop,getContext:()=>painter,
    getBoundingClientRect:()=>({width:748,height:704}),click(){this.onclick?.()}
  });
  const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
  const nav=Array.from({length:5},node),empty={skills:{}};
  const load=require('./loadout');
  const roster=[load.row({en:'Lux',c:1,r:0,team:0,items:names.slice(0,1),star:2})];
  const final={...roster[0],items:[...names],activeTags:[],critChance:.99,canSpellCrit:true,gear:{nashor:2}};
  const trail=[{name:names[1],source:'祈願卷軸',t:0},{name:names[2],source:'排笛',t:150}];
  const timeline=Array.from({length:152},(_,t)=>[{
    c:1,r:0,star:2,max:1000,hp:1000,stepsLeft:[],target:-1,range:4,shield:0,casts:1,
    items:names.slice(0,t<150?2:3),tempItems:trail.slice(0,t<150?1:2),nashor:t<150?0:1,
    critChance:t<150?.25:.45,canSpellCrit:false,ad:1,ap:1.3,speed:1,damage:0,taken:0,healed:0,
    absorbed:0,steps:0,crits:0,rolls:0,mana:0,cap:50,itemDamage:0,traitDamage:0
  }]);
  const log=[20,151].map(t=>({a:0,b:0,t,type:'roll',kind:'attack',critical:true,mult:1.4,draw:.15,p:.25}));
  const env=vm.createContext({
    document:Object.assign(new EventTarget(),{getElementById:get,querySelector:()=>null,
      querySelectorAll:q=>q==='nav button'?nav:[]}),Event,window:new EventTarget(),
    opening:roster,ART:Object.fromEntries(['Lux',...names].map(s=>[s,s])),
    TRAIT_INFO:{},CHAMPS:load.pool,Hex:require('./hex'),Equipment:require('./equipment'),
    Special:empty,Carries:empty,Legends:empty,Defenders:empty,Festival:empty,
    Image:class{constructor(){this.naturalWidth=50}},devicePixelRatio:1,
    cancelAnimationFrame:noop,requestAnimationFrame:()=>1,timeline,final,log
  });
  const js=s=>vm.runInContext(s,env);
  for(const name of ['effects.js','view.js'])js(fs.readFileSync(path.join(__dirname,name),'utf8'));
  js('battle={active:[{},{}]};units=[final];formation=opening;frames=timeline;events=log;limit=151;ready=true;selected=0;resize()');
  const draw=s=>{icons.length=0;js(s);return icons.slice()};
  return {get,draw};
}
test('opening board retains manual slot geometry, right column shows only current temporary gear without controls',()=>{
  const {get,draw}=fixture();
  a.deepEqual(draw('seek(0)'),['Lux',names[0]]);
  const gear=get('gear').innerHTML;
  a.match(gear,/祈願卷軸/);a.match(gear,/開場取得/);a.match(gear,/>臨</);
  a.doesNotMatch(gear,/納什之牙|排笛/);
  a.equal(gear.match(/data-worn=/g)?.length,1);a.equal(gear.match(/data-unwear=/g)?.length,1);
  a.equal(get('stripWorn').hidden,true);
  a.deepEqual(draw('toggle()'),['Lux',...names.slice(0,2)]);
  a.doesNotMatch(get('gear').innerHTML,/data-worn|data-unwear/);
});
test('gear, stats and skill descriptions follow the acquisition frame in either direction',()=>{
  const {get,draw}=fixture();
  a.deepEqual(draw('mode=4;seek(149)'),['Lux',...names.slice(0,2)]);
  a.match(get('list').innerHTML,/暴擊 25%/);
  a.doesNotMatch(get('list').innerHTML,/暴擊 99%|排笛|納什之牙/);
  a.deepEqual(draw('seek(150)'),['Lux',...names]);
  a.match(get('list').innerHTML,/暴擊 45%/);
  for(const id of ['gear','list']){
    a.match(get(id).innerHTML,/納什之牙/);
    a.match(get(id).innerHTML,/排笛 · 5\.00s/);
  }
  a.deepEqual(draw('seek(149)'),['Lux',...names.slice(0,2)]);
  for(const id of ['gear','list'])a.doesNotMatch(get(id).innerHTML,/納什之牙|排笛/);
  a.deepEqual(draw('seek(0)'),['Lux',names[0]]);
});
test('crit log evaluates Nashor for each historical attack, not the current or final loadout',()=>{
  const {get,draw}=fixture();
  draw('mode=3;seek(151)');
  a.match(get('critbar').textContent,/暴擊率 45% · 技能不可暴擊/);
  a.equal(get('list').innerHTML.match(/納什額外/g)?.length,1);
  a.match(get('list').innerHTML,/納什額外 \+2 魔力/);
  draw('seek(149)');
  a.match(get('critbar').textContent,/暴擊率 25%/);
  a.doesNotMatch(get('list').innerHTML,/納什額外/);
});
