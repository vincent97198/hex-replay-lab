'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const {parallelism,createSearch}=require('./finder');
const advise=require('./advisor'),load=require('./loadout');
const sources=()=>({
  Blob:class{constructor(s){this.code=s.join('')}},
  URL:{createObjectURL:b=>b.code,revokeObjectURL(){}}
});
function platform(cores=8){
  const workers=[],revoked=[];
  const p={...sources(),navigator:{hardwareConcurrency:cores},workers,revoked};
  p.URL.revokeObjectURL=url=>revoked.push(url);
  p.Worker=class{
    constructor(code){
      this.sent=[];workers.push(this);
      this.sandbox=vm.createContext({postMessage:msg=>{
        const event={data:structuredClone(msg)};
        // Force varying completion order, including a late reply after cancel.
        setTimeout(()=>this.onmessage(event),workers.indexOf(this)===0?4:0);
      }});
      this.sandbox.self=this.sandbox;vm.runInContext(code,this.sandbox);
    }
    postMessage(data){
      this.sent.push(data);this.sandbox.onmessage({data:structuredClone(data)});
    }
    terminate(){this.closed=true}
  };
  return p;
}
const fakeCode=`
const TRACES={};
self.advise=(rows,traces,opts,report)=>{report({phase:'single'});return rows};
self.advise.batch=(rows,traces,opts,tasks)=>tasks.map(([cells,seed])=>[cells[0],seed,rows.length+opts.stage]);
`;
const fakeProgram={
  batch(){},
  async parallel(rows,traces,opts,dispatch,progress){
    const result=[];
    for(const n of [193,4,0,101]){
      const response=await dispatch(Array.from({length:n},(_,i)=>[[2*i],i+100]),k=>progress([n,k]));
      result.push(response);
    }
    return result;
  }
};
const basic={board:[{},{}],settings:{stage:4},kernel:fakeCode,traces:{},advisor:fakeProgram};
test('search is lazy, leaves a CPU for the UI where possible and caps memory on smaller devices',()=>{
  assert.equal(parallelism(undefined),1);
  assert.equal(parallelism({hardwareConcurrency:4}),3);
  assert.equal(parallelism({hardwareConcurrency:32}),4);
  assert.equal(parallelism({hardwareConcurrency:8,deviceMemory:2}),2);
  const p=platform(),job=createSearch({...basic,platform:p});
  assert.equal(p.workers.length,0);job.cancel();job.start();assert.equal(p.workers.length,0);
});
test('worker messages can arrive out of order, each worker receives the board only once',async()=>{
  const p=platform(),reports=[];
  const result=await new Promise((complete,error)=>{
    createSearch({...basic,platform:p,complete,error,progress:d=>reports.push(d)}).start();
  });
  assert.deepEqual(result.map(rows=>rows.length),[193,4,0,101]);
  for(const rows of result)rows.forEach((r,i)=>assert.deepEqual(r,[2*i,i+100,6]));
  for(const n of [193,4,101]){
    const counts=reports.filter(d=>d[0]===n).map(d=>d[1]);
    assert.equal(counts.at(-1),n);assert.ok(counts.every((k,i)=>!i||counts[i-1]<k));
  }
  assert.equal(p.workers.length,4);
  for(const worker of p.workers){
    assert.ok(worker.closed);assert.equal(worker.sent.filter(o=>o.board).length,1);
  }
  assert.equal(p.revoked.length,1);
});
test('a stopped search ignores late worker messages and never changes the current board',async()=>{
  const p=platform(),calls=[],capture=e=>calls.push(e);
  const job=createSearch({...basic,platform:p,complete:capture,progress:capture,error:capture});
  job.start();job.cancel();job.cancel();
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(calls,[]);assert.ok(p.workers.every(w=>w.closed));assert.equal(p.revoked.length,1);
});
test('an error terminates every worker and is surfaced once',async()=>{
  const p=platform(),errors=[];
  const kernel=fakeCode+';self.advise.batch=()=>{throw Error("invalid test data")}';
  const job=createSearch({...basic,kernel,platform:p,error:e=>errors.push(e),complete:()=>assert.fail('unexpected completion')});
  job.start();await new Promise(resolve=>setTimeout(resolve,25));
  assert.deepEqual(errors,['invalid test data']);assert.ok(p.workers.every(w=>w.closed));
});
test('single-worker fallback performs the same lazy action and reports progress',async()=>{
  const p=platform(1),updates=[];
  const result=await new Promise((complete,error)=>{
    createSearch({...basic,platform:p,complete,error,progress:o=>updates.push(o.phase)}).start();
  });
  assert.deepEqual(result,basic.board);assert.deepEqual(updates,['single']);
  assert.equal(p.workers.length,1);assert.ok(p.workers[0].closed);
});
test('opening is lazy, cancellation ignores replies, preview is reversible and applying is explicit',async()=>{
  const p=platform(1),nodes=new Map(),noop=()=>{},canvas=new Proxy({},{get:()=>noop});
  const element=()=>({dataset:{},getContext:()=>canvas,setAttribute:noop,replaceChildren:noop,append:noop,
    showModal(){this.open=true},close(){this.open=false;this.onclose?.()}});
  const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)};
  const doc=Object.assign(new EventTarget(),{getElementById:get,createElement:element});
  for(const [key,value] of Object.entries({optimTeam:'0',depth:'quick',stage:'4',policy:'en'}))get(key).value=value;
  get('logic').textContent=`
    const TRACES={};
    self.advise=(board,traces,settings,progress)=>{
      progress({phase:"rank",tested:4,battles:10,total:12});
      board[0].c=2;
      return {settings,best:board,changes:[{i:0,name:"測試",from:"A1",to:"C1"}],verdict:"better",
        tested:4,battleTotal:332,searchKind:"move",
        validation:{oldWins:100,newWins:150,diff:50/160,plus:50,minus:0,n:160,first:1,last:160}};
    };
  `;
  const env=vm.createContext({...p,document:doc,$:get,performance,ready:false,battle:{},playing:false,formation:[],
    TRACES:{},teamSettings:[{},{}],names:['上方','下方'],side:'A',tieSeed:19,critSeed:1,
    colors:['coral','mint'],fmt:String,coord:u=>'ABCDEFG'[u.c]+(u.r+1),
    rad:Math.PI/180,cx:()=>0,cy:()=>0,drawToken:noop,select:noop,toggle:noop,
    loadBoard(rows){env.formation=rows;doc.dispatchEvent(new Event('lineup-change'))}});
  vm.runInContext(require('node:fs').readFileSync(require.resolve('./finder'),'utf8'),env);
  get('searchBtn').onclick();assert.ok(!get('finder').open);
  const base=[{team:0,c:0,r:0,name:'測試',star:1},{team:1,c:3,r:4,name:'對手',star:1}];
  env.formation=base;env.ready=true;
  get('searchBtn').onclick();assert.ok(get('finder').open);assert.equal(p.workers.length,0);
  get('runSearch').onclick();get('runSearch').onclick();
  assert.ok(p.workers[0].closed);assert.equal(get('usePlan').hidden,true);
  get('runSearch').onclick();await new Promise(resolve=>setTimeout(resolve,24));
  assert.match(get('finderStatus').textContent,/本機搜尋完成/);
  assert.equal(get('after').textContent,'93.8%');assert.equal(env.formation,base);
  get('finderCompare').onclick();assert.match(get('finderMapTitle').textContent,/原站位/);
  get('usePlan').onclick();assert.equal(env.formation[0].c,2);
  get('switchBoard').onclick();assert.equal(env.formation,base);assert.equal(env.formation[0].c,0);
  get('searchBtn').onclick();get('runSearch').onclick();get('endSearch').onclick();
  assert.ok(p.workers.at(-1).closed);assert.equal(p.revoked.length,3);
});
// Exercise the real planner in the foreground and the actual battle kernel
// in Node worker threads, with the same message boundaries as the browser.
test('parallel combat matches sequential choices, seed checks and battle counts',async()=>{
  const platform={...sources(),navigator:{hardwareConcurrency:4},Worker:class{
    constructor(code){
      this.w=new Worker(`
        const {parentPort}=require("node:worker_threads");
        globalThis.self=globalThis;
        function postMessage(data){parentPort.postMessage(data)}
        ${code}
        parentPort.on("message",data=>self.onmessage({data}));
      `,{eval:true});
      this.w.on('message',data=>this.onmessage({data}));
      this.w.on('error',e=>this.onerror(e));
    }
    postMessage(packet){this.w.postMessage(packet)}
    terminate(){this.w.terminate()}
  }};
  const board=['Kennen','Ekko','Qiyana','Jinx'].map((en,i)=>load.row({
    en,team:i===3?1:0,c:i+1,r:i===3?7:3,star:2,items:[]
  }));
  const traces={tps:30,seconds:8},settings={team:0,stage:4,depth:'quick',side:'A',policy:'en',seedStart:121,teams:[{},{}]};
  const kernel='const TRACES='+JSON.stringify(traces)+'; self.advise=require('+JSON.stringify(require.resolve('./advisor'))+');';
  const expected=advise(board,traces,settings);
  const result=await new Promise((complete,error)=>{
    const job=createSearch({board,settings,kernel,traces,advisor:advise,platform,complete,error});
    job.start();assert.equal(job.size,3);
  });
  assert.deepEqual(result,expected);
});
