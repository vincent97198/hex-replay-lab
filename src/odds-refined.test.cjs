'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm');
const {total,detailed,createEstimator,workerSource}=require('./odds');
const rows=[{team:0,r:0,c:0},{team:1,r:7,c:6}],settings={teams:[{},{}],stage:4,policy:'en',side:'A'};
function harness(hardwareConcurrency,deviceMemory=8){
  const jobs=[],events=[],urls=[];
  let timer;
  const platform={navigator:{hardwareConcurrency,deviceMemory},
    Blob:class{},URL:{createObjectURL(){return 'test'},revokeObjectURL(s){urls.push(s)}},
    setTimeout(fn){timer=fn;return fn},clearTimeout(){timer=null},
    Worker:class{
      constructor(){jobs.push(this)}
      postMessage(data){this.data=data}
      terminate(){this.stopped=true}
      report(counts){this.onmessage({data:{n:counts.reduce((x,y)=>x+y),counts}})}
    }};
  const ctrl=createEstimator({platform,paint:s=>events.push(s),kernel:()=>''});
  return {...ctrl,jobs,events,urls,last:()=>events.at(-1),flush:()=>timer?.()};
}
test('1,000 manual trials draw independent crit and routing seeds, ignoring the replay locks',()=>{
  a.equal(total,100);a.equal(detailed,1000);
  const trials=[],messages=[];let next=0;
  const env={self:{runBattle:(r,t,o)=>{trials.push(o);return {winner:[0,1,1,-1][trials.length%4]}}},
    Math:{floor:Math.floor,random:()=>++next/3000},postMessage:p=>messages.push(p)};
  vm.runInNewContext(workerSource('const TRACES={};'),env);
  env.self.onmessage({data:{rows,total:detailed,settings:{...settings,critSeed:null,seed:19}}});
  a.equal(next,2000);a.equal(trials.length,1000);a.equal(messages.at(-1).n,1000);
  a.ok(trials.every(u=>u.seed!==u.critSeed&&u.critSeed>0&&!u.preview&&!u.record));
  a.deepEqual([...messages.at(-1).counts],[250,500,250]);
});
test('1,000 trials split exactly over bounded workers, combining cumulative reports out of order',()=>{
  for(const [cores,memory,width] of [[1,8,1],[4,8,3],[12,8,4],[12,2,2]]){
    const h=harness(cores,memory);
    h.update(rows,settings);h.refine(rows,settings);h.flush();
    a.equal(h.jobs.length,width);
    a.equal(h.jobs.reduce((sum,w)=>sum+w.data.total,0),1000);
    a.equal(h.urls.length,1);
    for(const w of h.jobs)w.report([3,5,2]);
    a.equal(h.last().n,10*width);
    for(const w of h.jobs.slice().reverse()){
      w.report([w.data.total-7,5,2]);
      a.ok(w.stopped);
      w.onerror({message:'late'});
    }
    a.deepEqual(h.last(),{total:1000,n:1000,counts:[1000-7*width,5*width,2*width]});
    h.update(rows,{...settings,seed:19,critSeed:71});h.flush();
    a.equal(h.jobs.length,width);
  }
});
test('cancelling restores the previous result. Input changes discard outstanding shard replies',()=>{
  const h=harness(8);
  h.update(rows,settings);h.flush();h.jobs[0].report([50,45,5]);
  const baseline=h.last();
  h.refine(rows,settings);h.jobs[1].report([15,9,1]);h.cancel();
  a.deepEqual(h.last(),baseline);a.ok(h.jobs.every(w=>w.stopped));
  h.refine(rows,settings);
  const stale=h.jobs.at(-1);
  h.update(rows,{...settings,teams:[{idol:{c:2,r:2}},{}]});
  a.ok(h.jobs.every(w=>w.stopped));stale.report([90,110,50]);
  a.equal(h.last().n,0);a.equal(h.last().total,100);
  h.flush();a.equal(h.jobs.at(-1).data.total,100);
  h.update([],settings);a.equal(h.last(),null);
});
test('invalid shard reports or worker failures terminate siblings and allow retry',()=>{
  for(const bad of [w=>w.report([252,0,0]),w=>w.report([2,-1,3]),w=>w.onerror({message:'failed'})]){
    const h=harness(7);
    h.refine(rows,settings);bad(h.jobs[1]);a.ok(h.last().error);
    a.ok(h.jobs.every(w=>w.stopped));h.refine(rows,settings);
    for(const w of h.jobs.slice(4))w.report([120,125,5]);
    a.equal(h.last().n,1000);a.equal(h.last().error,undefined);
  }
});
