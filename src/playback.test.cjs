const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Run the shipped page scripts, with a controllable browser animation clock.
function replay() {
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  const nodes = new Map(), pending = new Map();
  const noop = () => {};
  const ctx = new Proxy({}, {get: () => noop});
  function element() {
    return Object.assign(new EventTarget(), {
      style: {}, dataset: {}, classList: {toggle: noop}, setAttribute: noop,
      click() { if(!this.disabled)this.onclick?.(); },
      focus:noop,select:noop,reportValidity:()=>true,
      append:noop,after:noop,remove:noop,replaceChildren:noop,scrollIntoView:noop,
      showModal(){this.open=true},close(){this.open=false;this.onclose?.()},
      querySelector:()=>({}),querySelectorAll:()=>[],setPointerCapture(id){this.ptr=id},
      hasPointerCapture(id){return this.ptr===id},releasePointerCapture(){delete this.ptr},
      getContext: () => ctx, getBoundingClientRect: () => ({left:0,top:0,width:748,height:704,right:748,bottom:704})
    });
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  }
  for (const [id,value] of Object.entries({rate:'1',stage:'4',policy:'en',depth:'quick',optimTeam:'1'})) get(id).value=value;
  const nav = Array.from({length:5}, element);
  let nextId=0,changes=0,clipboard='',estimate;
  const runEstimate=()=>{const next=estimate;estimate=null;next?.()};
  // Run the page's Worker payload synchronously, with the current dynamic
  // board passed by structured clone just as it is in the browser.
  class Worker{
    constructor(url){this.source=url}
    terminate(){}
    postMessage(data){
      const root=vm.createContext({postMessage:message=>this.onmessage({data:message})});
      root.self=root;vm.runInContext(this.source,root);root.onmessage({data:structuredClone(data)});
    }
  }
  const env = vm.createContext({
    window:new EventTarget(), Event, devicePixelRatio:1,
    navigator:{clipboard:{writeText:async text=>{clipboard=text}}},
    setTimeout(fn,ms){if(ms===300)estimate=fn;return fn},
    clearTimeout(fn){if(fn===estimate)estimate=null},TextEncoder,TextDecoder,btoa,atob,
    structuredClone,Worker,Blob:class{constructor(pieces){this.src=pieces.join('')}},
    URL:{createObjectURL:b=>b.src,revokeObjectURL:noop},
    document:Object.assign(new EventTarget(), {
      getElementById:get, querySelector:() => null,
      querySelectorAll:q => q==='nav button' ? nav : [],createElement:element,body:element(),readyState:'loading'
    }),
    Image:class {},
    ResizeObserver:class {observe() {}},
    performance:{now:() => 10},
    requestAnimationFrame:fn => {pending.set(++nextId,fn);return nextId;},
    cancelAnimationFrame:id => pending.delete(id)
  });
  // Run scripts in their document order. Only the local art table may be
  // referenced by src; never resolve arbitrary script paths in the test VM.
  for (const [,attrs,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const external=attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if(external){
      assert.equal(external[1],'./art.js');
      const art=fs.readFileSync(path.join(__dirname,'../public/art.js'),'utf8');
      vm.runInContext(art,env,{filename:'art.js'});
      continue;
    }
    if(/\bid=["']logic["']/.test(attrs))get('logic').textContent=body;
    vm.runInContext(body,env,{filename:'index.html'});
  }
  env.document.addEventListener('lineup-change',()=>changes++);
  env.document.dispatchEvent(new Event('DOMContentLoaded'));
  const read=code=>vm.runInContext(code,env);
  const center=(c,r)=>[62+96*c+48*(r%2),61+83.14*r];
  function point(type,xy){
    const [clientX,clientY]=xy;
    get('map').dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
      clientX,clientY,button:0,pointerId:1,isPrimary:true
    }));
  }
  const tap=xy=>{point('pointerdown',xy);point('pointerup',xy)};
  const key=(key,ctrlKey=false)=>env.window.dispatchEvent(Object.assign(new Event('keydown'),{key,ctrlKey}));
  const add=(en,to)=>{
    get('trayGrid').onclick({target:{closest:()=>({dataset:{en}})},detail:0});
    if(to)tap(to);
  };
  function dragCard(en,xy){
    const b=element();b.dataset.en=en;
    const event=(type,[clientX,clientY])=>get('trayGrid')['on'+type]({
      clientX,clientY,pointerId:3,isPrimary:true,button:0,target:{closest:()=>b},preventDefault:noop
    });
    event('pointerdown',[950,300]);event('pointermove',xy);event('pointerup',xy);
  }
  function frame(ms) {
    assert.equal(pending.size,1);
    const [id,fn]=pending.entries().next().value;
    pending.delete(id);
    fn(ms);
  }
  return {get,frame,pending,read,runEstimate,changes:()=>changes,clipboard:()=>clipboard,point,tap,key,center,add,dragCard};
}

test('play, pause, resume and replay survive an animation timestamp earlier than the click', () => {
  const {get,frame,pending,add,center} = replay();
  add('Lux',center(0,0));add('Jinx',center(6,7));
  const play = get('play'), slider = get('slider');
  play.click();
  frame(9); // performance.now() at click would have been 10
  assert.equal(slider.value,0);
  assert.equal(get('status').textContent,'交戰中');
  frame(109);
  assert.equal(slider.value,3);
  play.click();
  assert.equal(pending.size,0);
  assert.match(play.textContent,/繼續/);
  play.click();
  frame(1100);
  assert.equal(slider.value,3);
  frame(1200);
  assert.equal(slider.value,6);
  get('end').click();
  assert.equal(slider.value,slider.max);
  assert.match(play.textContent,/重播/);
  play.click();
  assert.equal(slider.value,0);
  frame(1400);
  frame(1500);
  assert.equal(slider.value,3);
  get('backToEdit').click();
  assert.equal(pending.size,0);
  assert.equal(slider.value,0);
  assert.match(play.textContent,/開戰/);
});


test('startup sends one empty lineup event without any image decode or selection',()=>{
  const {get,read,changes}=replay();
  assert.equal(changes(),1);
  assert.equal(read('formation.length+reserves.length+battle.units.length'),0);
  assert.equal(read('selected'),-1);assert.equal(read('editing'),true);
  for(const key of ['play','searchBtn','compare','resetBoard','undoMove','redoMove','editUnit'])
    assert.equal(get(key).disabled,true,key);
  assert.match(get('trayGrid').innerHTML,/data-en="Jinx"/);
  assert.equal(get('traitN0').textContent,0);assert.equal(get('traitN1').textContent,0);
  assert.equal(get('tray').hidden,false);assert.equal(get('inspect').hidden,true);
});
test('tap then place or drag directly on either half, displacing the original and never requiring a team button',()=>{
  const {get,read,changes,add,key,center,dragCard,point}=replay();
  add('Vi');assert.equal(changes(),1);key('Escape');assert.equal(read('Placement.active()'),false);
  add('Lux');point('pointerdown',center(0,0));point('pointercancel',center(0,0));
  assert.equal(changes(),1);
  add('Jinx',center(3,3));
  assert.equal(get('play').disabled,true);
  assert.equal(read('formation[0].team'),0);
  dragCard('Lux',center(3,3));
  assert.equal(read('formation.length'),2);
  assert.equal(read('formation.find(u=>u.c===3&&u.r===3).en'),'Lux');
  assert.equal(read('Hex.distance(formation[0],formation[1])'),1);
  add('Vi',center(3,4));
  assert.equal(read('formation.find(u=>u.en==="Vi").team'),1);
  assert.equal(get('play').disabled,false);
  assert.equal(get('searchBtn').disabled,false);
  assert.equal(get('compare').disabled,true);
  assert.equal(changes(),4);
});
test('a full half rejects a new piece in place without persisting the displaced unit',()=>{
  const {get,read,changes,add,key,center}=replay();
  read("importPosition(Array.from({length:28},(_,i)=>Loadout.row({en:'Lux',c:i%7,r:Math.floor(i/7),team:0,star:1,items:[]})))");
  add('Vi',center(1,2));
  assert.equal(read('formation.length'),28);
  assert.equal(read('formation.every(u=>u.en==="Lux")'),true);
  assert.match(get('placeHint').textContent,/已滿/);
  assert.equal(changes(),2);key('Escape');
  key('z',true);assert.equal(read('formation.length'),0);
});
test('board movement crosses teams, swaps occupied cells, cancels safely and deletes only on a completed drop',()=>{
  const {get,read,add,key,point,center}=replay();
  const a=center(0,2),b=center(2,5),c=center(3,6),outside=[-24,900];
  const teamOf=en=>read('formation.find(u=>u.en==="'+en+'").team');
  const drag=(from,to,end='pointerup')=>{
    point('pointerdown',from);point('pointermove',to);
    if(end==='escape')key('Escape');else point(end,to);
    if(end!=='pointerup')point('pointerup',to);
  };
  add('Jinx',a);add('Vi',b);
  drag(a,b);assert.equal(teamOf('Vi'),0);assert.equal(teamOf('Jinx'),1);
  drag(a,c);assert.equal(teamOf('Vi'),1);assert.equal(get('play').disabled,true);
  key('z',true);assert.equal(teamOf('Vi'),0);
  for(const end of ['pointercancel','lostpointercapture','escape']){
    drag(a,outside,end);assert.equal(read('formation.length'),2,end);
  }
  for(const off of [outside,[4,4],[500,765]]){
    drag(a,off);assert.equal(read('formation.length'),1);
    assert.equal(read('reserves.length'),0);key('z',true);assert.equal(read('formation.length'),2);
  }
  point('contextmenu',a);assert.equal(read('formation.length'),1);
  get('removeUnit').click();assert.equal(read('formation.length'),0);
  assert.equal(read('reserves.length'),0);assert.equal(get('resetBoard').disabled,true);
  key('z',true);assert.equal(read('formation.length'),1);key('y',true);
  assert.equal(read('formation.length'),0);
});
test('import, reset, undo and redo use complete single transactions and cancel pending placements',()=>{
  const {get,read,changes,key,add,center}=replay();
  add('Lux',center(0,0));add('Teemo');
  // Independent 9v8 fixture. The first unit has a movable item, and the
  // top team activates True Damage for the record-side controls.
  const input=[
    ['Lux','Kennen','Ekko','Qiyana','Gragas','Vi','Yone','Shyvana','Ahri'],
    ['Jinx','Ezreal','Lillia','Braum','Yuumi','Aphelios','Zeri','Mordekaiser']
  ].flatMap((names,team)=>names.map((en,i)=>({
    en,team,c:i%7,r:team?(i<7?7:4):(i<7?0:3),star:2,
    items:!team&&i===0?['精進之矛']:[]
  })));
  const script='importPosition('+JSON.stringify(input)+'.map(Loadout.row))';
  read(script);
  assert.equal(read('formation.length'),17);assert.equal(read('Placement.active()'),false);
  assert.equal(changes(),3);assert.equal(get('compare').disabled,false);
  read('Transfer.keyboard(0,0)');assert.equal(read('Transfer.active()'),true);
  assert.throws(()=>read('importPosition([formation[0],formation[0]])'),/重複/);
  assert.equal(changes(),3);
  key('z',true);assert.equal(read('formation.length'),1);
  assert.equal(read('Transfer.active()'),false);
  key('y',true);assert.equal(read('formation.length'),17);
  get('play').click();get('resetBoard').click();
  assert.equal(read('formation.length+reserves.length'),0);
  assert.equal(read('editing&&!playing'),true);
  assert.equal(get('resetBoard').disabled,true);assert.equal(get('compare').disabled,true);
  get('undoMove').click();assert.equal(read('formation.length'),17);
  get('redoMove').click();assert.equal(read('formation.length'),0);
  add('Lux',center(0,0));assert.equal(get('redoMove').disabled,true);
});
test('search and A/B comparison workers receive the roster added from the empty editor',()=>{
  const {get,add,center,read}=replay();
  add('Kennen',center(1,3));add('Ekko',center(3,3));add('Qiyana',center(6,3));add('Jinx',center(2,7));
  assert.equal(get('compare').disabled,false);
  get('compare').click();get('runCompare').click();
  assert.match(get('results').innerHTML,/中位秒數/);get('hideSummary').click();
  get('searchBtn').click();get('runSearch').click();
  assert.match(get('finderStatus').textContent,/本機搜尋完成/);
  get('endSearch').click();
  assert.equal(read('formation.length'),4);
});
test('reroll one or both on demand, preserve locks, formation, editor history and current playback options',()=>{
  const {get,add,center,read,changes,key}=replay();
  assert.equal(get('rollRound').disabled,true);
  add('Jinx',center(2,1));add('Vi',center(4,6));
  read('globalThis.base=formation');
  const c=()=>read('critSeed'),p=()=>read('tieSeed');
  get('rollCrit').click();assert.notEqual(c(),1);assert.equal(p(),19);
  assert.equal(read('playing'),true);
  const old=c();get('rollPath').click();
  assert.equal(c(),old);assert.notEqual(p(),19);
  const oldPath=p();get('lockCrit').click();get('rollRound').click();
  assert.equal(c(),old);assert.notEqual(p(),oldPath);
  get('lockPath').click();assert.equal(get('rollRound').disabled,true);
  get('lockCrit').click();get('lockPath').click();
  const both=[c(),p()];get('rollRound').click();
  assert.notEqual(c(),both[0]);assert.notEqual(p(),both[1]);
  assert.equal(read('formation===base && battle.seed===tieSeed && battle.critSeed===critSeed'),true);
  assert.equal(changes(),3);key('z',true);assert.equal(read('formation.length'),1);
});
test('manual and average seed pairs round-trip, draft cancellation is inert, invalid pairs stay in the dialog',async()=>{
  const {get,read,clipboard}=replay();
  const input=value=>{get('seedPair').value=value;get('seedPair').oninput()};
  get('critSettings').click();input('0/9');get('apply').click();assert.equal(get('settings').open,true);
  input('123 / 456');await get('copySeeds').onclick();assert.equal(clipboard(),'123 / 456');
  get('apply').click();assert.equal(read('critSeed===123&&tieSeed===456'),true);
  get('critSettings').click();input('平均 / 246');get('dismiss').click();
  assert.equal(read('critSeed===123&&tieSeed===456'),true);
  get('critSettings').click();input('平均 / 246');get('apply').click();
  assert.equal(read('critSeed===null&&tieSeed===246'),true);
  assert.equal(get('rollCrit').disabled,true);assert.equal(get('critValue').textContent,'平均');
  get('rollPath').click();assert.equal(read('critSeed===null && tieSeed!==246'),true);
});
test('automatic draws are confined to explicit starts, with identical seeds on pause, resume, replay, A/B and edits',()=>{
  const {get,add,center,frame,read,point}=replay();
  add('Jinx',center(2,1));add('Vi',center(4,6));
  get('critSettings').click();get('roundPolicy').value='auto';get('keepPath').checked=true;
  get('apply').click();get('play').click();const c=read('critSeed');
  assert.notEqual(c,1);assert.equal(read('tieSeed'),19);
  get('play').click();get('play').click();assert.equal(read('critSeed'),c);
  frame(10);frame(110);get('play').click();get('play').click();assert.equal(read('critSeed'),c);
  get('end').click();get('play').click();assert.equal(read('critSeed'),c);
  get('sideB').click();assert.equal(read('critSeed'),c);get('backToEdit').click();
  point('pointerdown',center(2,1));point('pointerup',center(3,1));
  assert.equal(read('critSeed'),c);
  get('play').click();assert.notEqual(read('critSeed'),c);assert.equal(read('tieSeed'),19);
  get('start').click();const before=read('critSeed');get('play').click();
  assert.notEqual(read('critSeed'),before);assert.equal(read('tieSeed'),19);
});
test('opening estimate survives seed-only playback and resets for team settings or a missing opponent',()=>{
  const {get,add,center,read,runEstimate}=replay();
  assert.equal(get('odds').hidden,true);
  add('Jinx',center(2,1));assert.equal(get('odds').hidden,true);
  add('Vi',center(3,5));
  assert.equal(get('odds').hidden,false);
  assert.equal(get('oddsProgress').textContent,'0/100');
  runEstimate();
  assert.equal(get('oddsProgress').textContent,'100/100');
  assert.match(get('oddsTop').textContent,/^\d+%$/);
  assert.match(get('oddsBottom').textContent,/^\d+%$/);
  // The worker integration test covers the real engine. A deterministic
  // sample here makes the UI's one-decimal percentages and sample size testable.
  get('logic').textContent='const TRACES={};let n=0;self.runBattle=()=>({winner:++n<=503?0:1});';
  get('oddsRefresh').click();
  assert.equal(get('oddsProgress').textContent,'1,000/1,000');
  assert.equal(get('oddsTop').textContent,'50.3%');
  assert.equal(get('oddsBottom').textContent,'49.7%');
  get('rollRound').click();get('end').click();
  assert.equal(get('oddsProgress').textContent,'1,000/1,000');
  get('start').click();read('applyTeams([{level:7},{level:8}])');
  assert.equal(get('oddsProgress').textContent,'0/100');
  get('removeUnit').click();assert.equal(get('odds').hidden,true);
});
test('opening star badges cycle on release. Fast double clicks never open the workshop, dragging still moves and cancel is inert',()=>{
  const {get,read,changes,point,tap,center,add}=replay();
  const badge=(c,r)=>{const [x,y]=center(c,r);return [x,y-30]};
  const star=()=>read('formation[0].star');
  add('Jax',center(2,1));
  const b=badge(2,1),before=changes();
  point('pointerdown',b);assert.equal(star(),1);point('pointercancel',b);assert.equal(star(),1);
  tap(b);assert.equal(star(),2);tap(b);assert.equal(star(),3);
  point('dblclick',b);assert.ok(!get('workshop').open);
  tap(b);assert.equal(star(),1);assert.equal(changes(),before+3);
  get('undoMove').click();assert.equal(star(),3);
  point('pointerdown',b);point('pointermove',center(3,2));point('pointerup',center(3,2));
  assert.equal(star(),3);assert.equal(read('formation[0].c'),3);assert.equal(read('formation[0].r'),2);
  tap(center(3,2));assert.equal(star(),3);
  add('Vi',center(6,7));tap(badge(6,7));assert.equal(read('formation[1].star'),2);
  tap(badge(6,7));assert.equal(read('formation[1].star'),1);
  get('play').click();tap(badge(3,2));assert.equal(star(),3);
});

test('preparation summons support drag, click, swaps, cancellation, undo and removal of their source',()=>{
  const {read,point,center,key,tap,get,add}=replay();
  const drag=(from,to,type='pointerup')=>{
    point('pointerdown',from);point('pointermove',to);point(type,to);
  };
  read("importPosition(PositionCode.parse('A2 Olaf 1\\nB2 Varus 1\\nC2 Vayne 1').rows,[],[{idol:{c:3,r:3}},{}])");
  const idol=()=>read('coord(teamSettings[0].idol)');
  assert.equal(read('frames[0].length'),4);assert.equal(idol(),'D4');
  drag(center(3,3),center(3,6));assert.equal(idol(),'D4');
  drag(center(3,3),center(1,0),'pointercancel');assert.equal(idol(),'D4');
  point('pointerdown',center(3,3));point('pointermove',center(1,0));key('Escape');
  point('pointerup',center(1,0));assert.equal(idol(),'D4');
  drag(center(3,3),center(1,0));assert.equal(idol(),'B1');
  get('undoMove').click();assert.equal(idol(),'D4');
  get('redoMove').click();assert.equal(idol(),'B1');
  tap(center(1,0));assert.equal(read('BandControls.choosing()'),true);
  tap(center(3,2));assert.equal(idol(),'D3');
  drag(center(0,1),center(3,2));assert.equal(idol(),'A2');
  assert.equal(read('coord(formation[0])'),'D3');
  add('TrainingDummy',center(1,6));assert.equal(idol(),'A2');
  assert.equal(read('frames[0].length'),5);
  read('select(0)');get('removeUnit').click();
  assert.equal(read('teamSettings[0].idol'),undefined);
  assert.equal(read('Opening.list(battle).length'),0);
  get('undoMove').click();assert.equal(idol(),'A2');
});
test('preparation clone and Voidspawn move without adding roster entries or reusing battle coordinates',()=>{
  const {read,point,center}=replay();
  read("importPosition(PositionCode.parse('A1 Rakan 2\\nB2 Dummy 1 虛空之門\\nG8 Jhin 1').rows,[],[{cloneCells:[{c:0,r:1},{c:2,r:1}],voidCells:[{c:5,r:3}]},{}])");
  const drag=(a,b)=>{point('pointerdown',a);point('pointermove',b);point('pointerup',b)};
  drag(center(0,1),center(5,3));drag(center(0,1),center(0,3));
  assert.equal(read('formation.length'),3);
  assert.equal(read('coord(teamSettings[0].cloneCells[0])'),'F4');
  assert.equal(read('coord(teamSettings[0].voidCells[0])'),'A4');
  assert.equal(read('coord(teamSettings[0].cloneCells[1])'),'C2');
  assert.match(read('PositionCode.encode(formation,[],teamSettings)'),/@0:cloneCells=F4\+C2:voidCells=A4/);
});
