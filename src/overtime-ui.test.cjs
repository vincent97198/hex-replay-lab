'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const {translate,languages}=require('./i18n');

// Exercise the actual replay and settlement handlers. A controlled timeline can
// reach every boundary without depending on a matchup lasting exactly 45s.
function viewer(){
  const noop=()=>{},nodes=new Map(),ctx=new Proxy({},{get:()=>noop});
  const element=()=>Object.assign(new EventTarget(),{
    style:{},dataset:{},classList:{toggle:noop},setAttribute(k,v){this[k]=v},
    querySelector:()=>({}),getContext:()=>ctx,getBoundingClientRect:()=>({width:748,height:704}),
    showModal(){this.open=true},close(){this.open=false},click(){this.onclick?.()}
  });
  const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)};
  const Loadout=require('./loadout'),Overtime=require('./overtime');
  const board=[0,1].map(team=>Loadout.row({team,c:3,r:3+team,en:'Lux',items:[],star:1}));
  const snapshots=Array.from({length:1351},(_,t)=>board.map(u=>({
    ...u,max:1000,hp:1000,stepsLeft:[],target:-1,shield:0,casts:0,
    critChance:.25,ad:1,ap:1,speed:1,attackSpeed:Overtime.at(t)?3.71:1.03,
    damage:0,taken:0,healed:0,absorbed:0,steps:0,crits:0,rolls:0,mana:0,cap:50,itemDamage:0,traitDamage:0
  })));
  class Worker{
    constructor(src){this.src=src}
    postMessage(data){
      const worker=vm.createContext({postMessage:msg=>this.onmessage({data:msg})});
      worker.self=worker;vm.runInContext(this.src,worker);worker.onmessage({data});
    }
    terminate(){}
  }
  const blank={skills:{}};
  const env=vm.createContext({
    document:Object.assign(new EventTarget(),{getElementById:get,querySelector:()=>null,
      querySelectorAll:q=>q==='nav button'?Array.from({length:5},element):[]}),
    Event,window:new EventTarget(),ART:{Lux:'Lux'},TRAIT_INFO:{},CHAMPS:Loadout.pool,
    Special:blank,Carries:blank,Legends:blank,Defenders:blank,Festival:blank,
    Image:class{constructor(){this.naturalWidth=50}},devicePixelRatio:1,
    cancelAnimationFrame:noop,requestAnimationFrame:()=>1,setTimeout:noop,clearTimeout:noop,
    Worker,Blob:class{constructor(parts){this.src=parts.join('')}},URL:{createObjectURL:b=>b.src,revokeObjectURL:noop},
    Hex:require('./hex'),Equipment:require('./equipment'),board,snapshots,Overtime
  });
  const js=s=>vm.runInContext(s,env);
  for(const name of ['effects.js','view.js','round.js','odds.js','compare.js'])js(read(name));
  js(`formation=board;frames=snapshots;events=[];limit=1350;ready=true;selected=0;mode=4;
    units=formation.map((u,i)=>({...u,i,hp:1000,activeTags:[],dealt:0,taken:0,healed:0,absorbed:0,kills:0,castCount:0}));
    battle={units,events,active:[{},{}],winner:-1,outcome:'timeout',critSeed:null};resize()`);
  return {get,js};
}
test('Overtime follows the displayed frame through playback, rewind and replay',()=>{
  const {get,js}=viewer();
  js('seek(899)');
  a.equal(get('otValues').hidden,true);
  a.equal(get('status').textContent,'已暫停');
  a.match(get('list').innerHTML,/攻速 1\.03/);
  js('seek(900);toggle()');
  a.equal(get('status').textContent,'加時 1/15 · 交戰中');
  a.equal(get('scoreBar').dataset.stack,'1');
  a.equal(get('otValues').hidden,false);
  a.equal(get('otPower').textContent,'×1.10');
  a.equal(get('otRecovery').textContent,'×0.90');
  a.equal(get('otControl').textContent,'控制時間 ×0.90');
  a.match(get('detail').textContent,/攻速 3\.71/);
  a.match(get('list').innerHTML,/攻速 3\.71/);
  js('seek(1139)');
  a.equal(get('otControl').textContent,'控制時間 ×0.30');
  js('seek(1140)');
  a.equal(get('otControl').textContent,'免控（估）');
  a.equal(get('otRecovery').textContent,'×0.30');
  js('seek(1350)');
  a.equal(get('otPower').textContent,'×4.17');
  a.equal(get('status').textContent,'加時 15/15 · 超時雙敗');
  js('seek(1139)');
  a.equal(get('otControl').textContent,'控制時間 ×0.30');
  js('seek(899)');
  a.equal(get('scoreBar').dataset.stack,'0');
  a.equal(get('otValues').hidden,true);
  js('seek(1350);toggle()');
  a.equal(get('status').textContent,'交戰中');
  a.equal(get('otValues').hidden,true);
});
test('Final replay and ledger agree on timeout, simultaneous KO, victory and test cutoff',()=>{
  const {get,js}=viewer();
  for(const [t,winner,outcome,expected] of [
    [1350,-1,'timeout','超時雙敗'],[1120,-1,'mutual','同歸於盡 · 雙敗'],[321,-1,'mutual','同歸於盡 · 雙敗'],
    [1000,0,'victory','上方獲勝'],[878,1,'victory','下方獲勝'],[500,null,'cutoff','測試截短']
  ]){
    js('limit='+t+';battle.winner='+winner+';battle.outcome='+JSON.stringify(outcome)+';seek(limit)');
    get('settlement').click();
    for(const id of ['status','roundHeading']){
      const text=get(id).textContent;
      a.ok(text.includes(expected),text);
      a.equal(text.includes('加時 '),t>=900);
    }
    a.equal(get('doubleLossNote').hidden,winner!==-1);
    if(outcome==='timeout')a.match(get('roundBody').innerHTML,/存活 1 \/ 1/);
    get('roundClose').click();
  }
});
test('Estimates and paired comparisons include both kinds of double loss in totals',()=>{
  const {get}=viewer();
  get('logic').textContent=`const TRACES={};let n=0;
    self.runBattle=()=>{const i=n++%4;return {ticks:[1350,1350,1350,1010][i],
      winner:[0,1,-1,-1][i],outcome:['victory','victory','timeout','mutual'][i]}}`;
  get('oddsRefresh').click();
  a.equal(get('oddsDraw').textContent,'雙敗 50%');
  a.equal(get('oddsTop').textContent,'25%');
  a.equal(get('oddsBottom').textContent,'25%');
  a.match(get('oddsRefresh')['aria-label'],/雙敗 50%/);
  get('runCompare').click();
  const html=get('results').innerHTML;
  a.match(html,/<th>雙敗<\/th>/);
  a.equal((html.match(/<td>100<\/td>/g)||[]).length,2);
});
test('Overtime strings, compact multiplier labels and combined results are localized',()=>{
  const labels=require('./locale-overtime.json');
  for(const [s,row] of Object.entries(labels)){
    for(const [i,lang] of languages.slice(1).entries())a.equal(translate(s,lang),row[i]);
  }
  for(const s of ['加時 15/15 · 同歸於盡 · 雙敗','加時 1/15 · 交戰中','加時 15/15 · 超時雙敗',
    '戰鬥統計 · 上方獲勝 · 42.00s · 加時 13/15','控制時間 ×0.30','傷害／攻速 ','治療／護盾 ',
    '開場估計，上方 25%，下方 25%，雙敗 50%，已模擬 100 場，按一下重新估算','雙敗 5 → 8 場。']){
    for(const lang of languages.slice(1)){
      const out=translate(s,lang);
      a.notEqual(out,s,lang+' '+s);
      if(lang==='en'||lang==='ko')a.doesNotMatch(out,/[\u3400-\u9fff]/);
      a.deepEqual(out.match(/\d+/g),s.match(/\d+/g));
    }
  }
});
