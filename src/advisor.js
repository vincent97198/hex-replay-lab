// One proposal per run. Holdout seeds are independent of all selection
// rounds. The synchronous path and parallel path run the same generator.
(function(root){
'use strict';
const Search=typeof module==='object'?require('./search'):root.Search;
const simulate=typeof module==='object'?require('./fight'):root.runBattle;
const square=u=>String.fromCharCode(65+u.c)+(u.r+1);
function batch(roster,traces,settings,tasks,report){
  // Workers receive the original roster. Resolve an unset spotlight here,
  // before Search.batch moves any champion, so all shards use the same hex.
  const {team,stage,policy,side,teams}=Search.pinned(roster,settings);
  return Search.batch(roster,team,tasks,(rows,seed)=>
    simulate(rows,traces,{stage,policy,side,teams,critSeed:seed,seed,record:false}),report);
}
function* plan(roster,settings,progress){
  settings=Search.pinned(roster,settings);
  const {team,depth,seedStart=10001}=settings;
  const first=seedStart+30000,n=depth==='deep'?1000:160;
  if(!Number.isSafeInteger(first)||first+n-1>0xffffffff)throw Error('無效的複驗種子');
  const result=yield* Search.plan(roster,{team,depth,seedStart,teams:settings.teams},progress);
  if(result.seedEnd>=first)throw Error('搜尋種子與複驗重疊');
  const changes=roster.flatMap((u,i)=>square(result.best[i])===square(u)?[]:[
    {i,id:u.id,name:u.name,from:square(u),to:square(result.best[i])}
  ]);
  for(const x of changes)if(roster[x.i].team!==team)throw Error('偵測到對手站位變動');
  const cells=rows=>rows.filter(u=>u.team===team).map(u=>7*u.r+u.c);
  const before=cells(roster),after=cells(result.best),tasks=[],stride=changes.length?2:1;
  for(let i=0;i<n;i++){
    tasks.push([before,first+i]);
    if(stride===2)tasks.push([after,first+i]);
  }
  let last=-1;
  function report(done){
    const completed=Math.floor(done/stride);
    if(!progress||!Number.isInteger(done)||completed<=last||done>tasks.length)return;
    last=completed;
    progress({phase:'holdout',battles:completed,total:n,tested:result.tested});
  }
  report(0);
  const scores=yield {tasks,report};
  if(!Array.isArray(scores)||scores.length!==tasks.length)throw Error('複驗結果不完整');
  let oldWins=0,newWins=0,plus=0,minus=0,oldDraws=0,newDraws=0;
  const checks=[];
  for(let i=0;i<n;i++){
    const old=scores[i*stride],next=scores[(i+1)*stride-1];
    if(!old||!next||![old[2],next[2]].every(x=>Number.isInteger(x)&&x>0))
      throw Error('複驗戰鬥紀錄無效');
    const was=old[0]===team,now=next[0]===team;
    oldWins+=Number(was);newWins+=Number(now);
    oldDraws+=Number(old[0]!==0&&old[0]!==1);
    newDraws+=Number(next[0]!==0&&next[0]!==1);
    if(!was&&now)plus++;
    if(was&&!now)minus++;
    checks.push([first+i,old[0],next[0],old[2],next[2]]);
  }
  report(tasks.length);
  const diff=(newWins-oldWins)/n;
  const se=Math.sqrt(Math.max(0,(plus+minus)/n-diff*diff)/(n-1));
  // Never select a runner-up using the holdout. A statistically unclear
  // difference is still shown as such, including for a nearly certain win.
  const verdict=!changes.length||diff<=0?'keep':diff>1.96*se&&plus+minus>=10?'better':'uncertain';
  return {...result,settings,changes,verdict,battleTotal:result.battles+tasks.length,
    validation:{n,first,last:first+n-1,oldWins,newWins,oldDraws,newDraws,plus,minus,diff,se},
    checks};
}
function advise(roster,traces,settings,progress){
  const it=plan(roster,settings,progress);
  let step=it.next();
  while(!step.done){
    const {tasks,report}=step.value;
    step=it.next(batch(roster,traces,settings,tasks,report));
  }
  return step.value;
}
// dispatch may subdivide tasks into arbitrary chunks. It must return a
// flat array of [winner, margin, ticks] tuples in original task order.
advise.parallel=async function(roster,traces,settings,dispatch,progress){
  const it=plan(roster,settings,progress);
  let step=it.next();
  while(!step.done){
    const {tasks,report}=step.value;
    step=it.next(await dispatch(tasks,report));
  }
  return step.value;
};
advise.batch=batch;
if(typeof module==='object')module.exports=advise;
else root.advise=advise;
})(globalThis);
