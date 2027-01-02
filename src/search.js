// Single-side search, requested on demand. One generator drives the local
// and worker paths. Each stage is a barrier: results are consumed in input
// order only after every competitor has finished the same seed prefix.
(function(root){
'use strict';
const cell=u=>u.r*7+u.c, row=p=>Math.floor(p/7);
const traits=typeof module==='object'?require('./synergy'):root.Synergy;
const Opening=typeof module==='object'?require('./opening'):root.Opening;
function pinned(roster,options){
  if(!traits)return options;
  const teams=traits.pinSpotlights(roster,options.teams);
  if(!teams.some(t=>t.spotlight)&&!options.teams?.some(t=>t?.spotlight))return options;
  return {...options,teams};
}
const distance=(a,b)=>{
  const dr=row(a)-row(b),dq=a%7-b%7-(row(a)>>1)+(row(b)>>1);
  return Math.max(Math.abs(dr),Math.abs(dq),Math.abs(dr+dq));
};
const position=(u,p)=>({...u,c:p%7,r:row(p)});
function layout(roster,team,cells){
  let i=0;
  return roster.map(u=>u.team===team?position(u,cells[i++]):{...u});
}
// Only the selected side is transmitted. Opponent, loadouts and combat
// settings remain fixed for every evaluation, including the holdout.
function batch(roster,team,tasks,evaluate,report){
  const out=[];
  let previous,trial;
  for(const [cells,seed] of tasks){
    if(previous!==cells){trial=layout(roster,team,cells);previous=cells}
    const result=evaluate(trial,seed);
    const hp=[0,0],max=[0,0];
    for(const u of result.units){
      hp[u.team]+=Math.max(0,u.hp);
      max[u.team]+=u.max;
    }
    if(!(max[0]>0&&max[1]>0))throw Error('缺少雙方的最大生命值');
    out.push([result.winner,hp[team]/max[team]-hp[1-team]/max[1-team],result.ticks]);
    if(report&&out.length%16===0)report(out.length);
  }
  return out;
}
function assess(u){
  const tank=/Tank/.test(u.role),range=u.range||1;
  const power=1+.30*(u.items?.length||0)+.20*((u.star||1)-1)+.05*(u.cost||0);
  const tough=(u.hp||u.life?.[(u.star||1)-1]||1000)*(1+((u.armor||0)+(u.mr||0))/200);
  return {cell:cell(u),tank,range,power,tough,dive:u.en==='Evelynn'||/Assassin/.test(u.role)};
}
// These templates generate alternatives, never add points to the score.
// The opposing threat map distinguishes a melee flank from a backline
// carry. A shield layout places a durable body between that threat and
// our best equipped ranged piece. The flank version drives a melee unit
// toward a high-value target with as little screening as possible.
function formations(roster,team,initial,add){
  const own=roster.filter(u=>u.team===team).map(assess);
  const opp=roster.filter(u=>u.team!==team).map(assess);
  const front=team===0?3:4,at=(col,depth)=>7*(front+(team===0?-depth:depth))+col;
  const all=own.map((_,i)=>i);
  const best=(f,allow=all)=>allow.slice().sort((i,j)=>f(own[j])-f(own[i])||i-j)[0];
  const carry=best(u=>u.power*(u.tank?.3:u.range>=3?1.5:1));
  const body=best(u=>u.tough*(u.tank?2:1),all.filter(i=>i!==carry));
  const diver=best(u=>u.power*(u.dive?3:u.range<=2&&!u.tank?2:u.tank?.55:.7));
  const pressure=p=>opp.reduce((sum,v)=>sum+v.power*(v.dive?2:v.tank?.4:1)/
      (1+Math.max(0,distance(p,v.cell)-v.range)),0);
  const cols=[0,1,2,3,4,5,6];
  const cost=c=>{
    const p=at(c,0);
    const screen=opp.reduce((s,v)=>s+(v.tank?v.tough/2000:0)/distance(p,v.cell),0);
    const prize=Math.max(...opp.map(v=>v.power*(v.tank?.3:1)/distance(p,v.cell)));
    return screen-prize;
  };
  const safe=cols.slice().sort((a,b)=>pressure(at(a,3))-pressure(at(b,3))||a-b);
  const gaps=cols.slice().sort((a,b)=>cost(a)-cost(b)||a-b);
  function send(assignments,kind){
    const next=initial.slice();
    for(const [i,p] of assignments)if(i!=null){
      const j=next.indexOf(p);
      if(j>=0)next[j]=next[i];
      next[i]=p;
    }
    add(next,kind,kind+':'+assignments[0][1]%7);
  }
  for(const side of ['all','front','rear']){
    add(initial.map(p=>{
      const f=Math.abs(row(p)-front)<2;
      return side==='all'||f===(side==='front')?7*row(p)+6-p%7:p;
    }),'mirror','mirror:'+side);
  }
  if(own.length<=1)return [];
  for(const c of new Set([0,6,safe[0],safe[1],safe[2]])){
    const beside=c+(c<3?1:-1);
    send([[carry,at(c,3)],[body,at(c,2)]],'guard');
    send([[carry,at(c,3)],[body,at(beside,0)]],'guard');
  }
  const support=best(u=>u.tough*(u.tank?2:1),all.filter(i=>i!==diver));
  for(const c of new Set([0,6,gaps[0],gaps[1],gaps[2]])){
    const beside=c+(c<3?1:-1);
    send([[diver,at(c,0)],[support,at(beside,0)]],'flank');
    send([[diver,at(c,1)],[support,at(c,0)]],'flank');
  }
  // Cheap follow-ups for the best first-round ideas: re-anchor protection
  // and vary the carry's lane. Deep mode instead considers every follow-up.
  return [[body,at(0,0)],[body,at(3,0)],[body,at(6,0)],
    [carry,at(safe[0],3)],[diver,at(gaps[0],0)]];
}
// Keep leaders, plus a few independent lines of exploration. Reserve the
// original layout in every round, so it never faces a shorter sample.
function retain(list,size,base,diversity=0,required=[]){
  const picked=new Set([base]),families=new Set();
  function accept(x){picked.add(x);families.add(x.family)}
  for(const x of required)if(picked.size<size)accept(x);
  for(const x of list)if(picked.size<size-diversity)accept(x);
  for(const x of list)if(picked.size<size&&!families.has(x.family))accept(x);
  for(const x of list)if(picked.size<size)accept(x);
  return [...picked];
}
const compare=(a,b)=>b.wins-a.wins||b.sum-a.sum||a.changes-b.changes||a.order-b.order;
function* plan(roster,options,onProgress){
  const {team,depth='quick',seedStart=10001}=options;
  if(team!==0&&team!==1)throw Error('請選擇上方或下方隊伍');
  if(depth!=='quick'&&depth!=='deep')throw Error('不支援的搜尋模式');
  if(!Number.isSafeInteger(seedStart)||seedStart<0||seedStart>0xffffffff-95)throw Error('無效的搜尋種子');
  const initial=[],occupied=new Set(),seen=new Set();
  for(const u of roster){
    if((u.team!==0&&u.team!==1)||!Number.isInteger(u.c)||u.c<0||u.c>=7||
       !Number.isInteger(u.r)||Math.floor(u.r/4)!==u.team||occupied.has(cell(u)))
      throw Error('站位重疊或超出己方棋盤');
    occupied.add(cell(u));
    if(u.team===team)initial.push(cell(u));
  }
  if(!initial.length||initial.length===roster.length)throw Error('雙方都需要棋子');
  // The user places opening summons. Search only rearranges the editable rows.
  const reserved=new Set((Opening?.cells(options.teams?.[team])||[]).map(cell).filter(p=>!occupied.has(p)));
  function candidate(cells,kind,family){
    if(reserved.size&&cells.some(p=>reserved.has(p)))return null;
    const key=cells.join(',');
    if(seen.has(key))return null;
    const x={cells,kind,family,order:seen.size,n:0,wins:0,sum:0,
      changes:cells.reduce((s,p,i)=>s+(p!==initial[i]),0)};
    seen.add(key);
    return x;
  }
  // Canonical cells deduplicate swaps, templates and overlapping beams.
  function expand(parent,list){
    const a=parent.cells;
    for(let i=0;i<a.length;i++)for(let p=team*28;p<team*28+28;p++){
      if(a[i]===p)continue;
      const j=a.indexOf(p);
      if(j>=0&&j<i)continue;
      const next=a.slice();
      if(j>=0)next[j]=a[i];
      next[i]=p;
      const kind=parent===base?(j>=0?'swap':'move'):'combo';
      const entry=candidate(next,kind,kind+':'+i);
      if(entry)list.push(entry);
    }
  }
  const base=candidate(initial,'base','base'),singles=[base];
  expand(base,singles);
  const moves=singles.length-1;
  // Give every possible opening occupant a multi-seed comparison. A direct
  // move into an empty hex or a swap is already part of the full pilot, so
  // keep the existing candidate instead of paying for a second evaluation.
  const spot=traits?.spotlightCell(roster,team,options.teams?.[team]);
  const required=[];
  if(spot){
    const key=cell(spot),tried=new Set();
    for(const x of singles){
      const i=x.cells.indexOf(key);
      if(i>=0&&!tried.has(i)){tried.add(i);required.push(x)}
    }
  }
  const anchors=formations(roster,team,initial,(cells,kind,family)=>{
    const entry=candidate(cells,kind,family);
    if(entry)singles.push(entry);
  });
  const deep=depth==='deep';
  const total=deep?singles.length*3+40*7+3*moves*2+42*8+24*14+9*24+5*48:
    singles.length+38*4+3*anchors.length*5+14*5+5*14;
  let battles=0,tested=0;
  function* rank(list,count,phase){
    const tasks=[],owners=[];
    for(const x of list){
      if(!x.n)tested++;
      for(let i=x.n;i<count;i++){
        tasks.push([x.cells,seedStart+i]);owners.push(x);
      }
    }
    if(tasks.length){
      let last=-1;
      function report(n){
        if(!onProgress||!Number.isInteger(n)||n<=last||n>tasks.length)return;
        last=n;onProgress({phase,battles:battles+n,total,tested});
      }
      report(0);
      const results=yield {tasks,report};
      if(!Array.isArray(results)||results.length!==tasks.length)throw Error('候選站位的對戰結果不完整');
      for(let i=0;i<owners.length;i++){
        const x=owners[i],result=results[i];
        if(!result||!Number.isFinite(result[1]))throw Error('候選站位的生命差無效');
        x.n++;x.wins+=Number(result[0]===team);x.sum+=result[1];
      }
      report(tasks.length);
      battles+=tasks.length;
    }
    return list.sort(compare);
  }
  // The first pass always covers every legal one-piece move and swap.
  // In quick mode spend most subsequent work on survivors, not the tail.
  let finalists;
  if(!deep){
    const pilot=yield* rank(singles,1,'single');
    const early=yield* rank(retain(pilot,38,base,10,required),5,'rank');
    const next=early.slice();
    for(const x of retain(early,4,base,1).slice(1))for(const [i,p] of anchors){
      const cells=x.cells.slice(),j=cells.indexOf(p);
      if(j>=0)cells[j]=cells[i];
      cells[i]=p;
      const entry=candidate(cells,'combo','combo:'+i);
      if(entry)next.push(entry);
    }
    const refined=yield* rank(next,5,'pair');
    const semi=yield* rank(retain(refined,14,base,3),10,'rank');
    finalists=yield* rank(retain(semi,5,base),24,'rank');
  }else{
    const pilot=yield* rank(singles,3,'single');
    const early=yield* rank(retain(pilot,40,base,10,required),10,'rank');
    const pairs=[];
    for(const x of retain(early,4,base,1))if(x!==base)expand(x,pairs);
    const second=yield* rank(pairs,2,'pair');
    const extra=retain(second,43,base,10).slice(1);
    const merged=yield* rank(early.concat(extra),10,'rank');
    const quarter=yield* rank(retain(merged,24,base,4),24,'rank');
    const semi=yield* rank(retain(quarter,9,base),48,'rank');
    finalists=yield* rank(retain(semi,5,base),96,'rank');
  }
  if(onProgress)onProgress({phase:'done',battles,total:battles,tested});
  const best=finalists[0],stats=x=>({wins:x.wins,n:x.n,margin:x.sum/x.n});
  return {best:layout(roster,team,best.cells),baseline:stats(base),train:stats(best),
    tested,battles,searchKind:best.kind,seedStart,seedEnd:seedStart+best.n-1};
}
function optimize(roster,options,evaluate,onProgress){
  options=pinned(roster,options);
  const it=plan(roster,options,onProgress);
  let step=it.next();
  while(!step.done){
    const {tasks,report}=step.value;
    step=it.next(batch(roster,options.team,tasks,(rows,seed)=>evaluate(rows,seed,options.teams),report));
  }
  return step.value;
}
const Search=Object.freeze({optimize,plan,batch,pinned});
if(typeof module!=='undefined'&&module.exports)module.exports=Search;
else root.Search=Search;
})(globalThis);
