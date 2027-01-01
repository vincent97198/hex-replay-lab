// A search owns its worker pool, seeds and immutable input board. The main
// thread only plans and ranks small sets of candidate cells. Combat stays in
// the same kernel used for the visible replay.
(function(root){
'use strict';
function parallelism(nav){
  const logical=Math.max(1,Math.floor(Number(nav?.hardwareConcurrency)||1));
  const limit=nav?.deviceMemory&&nav.deviceMemory<=2?2:4;
  return Math.min(limit,Math.max(1,logical-1));
}
function workerMain(){
  let board,settings;
  self.onmessage=({data})=>{
    try{
      if(data.board){board=data.board;settings=data.settings}
      if(data.direct){
        const result=self.advise(board,TRACES,settings,progress=>postMessage({progress}));
        postMessage({result});
      }else{
        const scores=self.advise.batch(board,TRACES,settings,data.tasks);
        postMessage({id:data.id,start:data.start,scores});
      }
    }catch(e){postMessage({error:e?.message||'搜尋失敗'})}
  };
}
function createSearch({board,settings,kernel,traces,advisor,platform=root,
    progress=()=>{},complete=()=>{},error=()=>{}}){
  const pool=[];
  let url,round,sequence=0,stopped=false,started=false;
  function close(){
    if(stopped)return;
    stopped=true;
    for(const slot of pool)slot.worker.terminate();
    if(url)platform.URL.revokeObjectURL(url);
    if(round){
      const pending=round;round=null;
      pending.reject(new Error('搜尋已中止'));
    }
  }
  function fail(reason){
    if(stopped)return;
    close();
    error(reason?.message||String(reason||'無法啟動本機背景運算'));
  }
  function done(result){
    if(stopped)return;
    close();
    complete(result);
  }
  function send(slot){
    if(stopped||!round||round.sent>=round.tasks.length)return;
    const start=round.sent,end=Math.min(round.tasks.length,start+round.size);
    const packet={id:round.id,start,tasks:round.tasks.slice(start,end)};
    if(!slot.ready){
      packet.board=board;packet.settings=settings;slot.ready=true;
    }
    slot.start=start;slot.count=end-start;round.sent=end;
    slot.worker.postMessage(packet);
  }
  function receive(slot,data){
    if(stopped)return;
    if(data.error){fail(data.error);return}
    if(data.progress){progress(data.progress);return}
    if(data.result){done(data.result);return}
    if(!round||data.id!==round.id)return;
    if(data.start!==slot.start||!Array.isArray(data.scores)||data.scores.length!==slot.count){
      fail('背景運算傳回的結果不完整');return;
    }
    const current=round;
    for(let i=0;i<slot.count;i++)current.scores[slot.start+i]=data.scores[i];
    current.finished+=slot.count;slot.start=-1;
    current.report?.(current.finished);
    if(stopped)return;
    if(current.finished===current.tasks.length){
      round=null;current.resolve(current.scores);
    }else send(slot);
  }
  function dispatch(tasks,report){
    if(stopped)return Promise.reject(new Error('搜尋已中止'));
    if(!tasks.length)return Promise.resolve([]);
    // Dynamic batches let a worker that finished a short fight take another
    // batch. Store by original index to preserve every old/new seed pair.
    const size=Math.max(1,Math.min(16,Math.ceil(tasks.length/(6*pool.length))));
    return new Promise((resolve,reject)=>{
      round={id:++sequence,resolve,reject,report,tasks,size,sent:0,finished:0,scores:new Array(tasks.length)};
      for(const slot of pool)send(slot);
    });
  }
  function start(){
    if(started||stopped)return;
    started=true;
    try{
      const count=advisor?.parallel&&advisor.batch?parallelism(platform.navigator):1;
      if(!platform.Worker)throw Error('此環境無法執行背景運算，請使用支援 Web Worker 的瀏覽器。');
      const code=kernel+'\n;('+workerMain.toString()+')();';
      url=platform.URL.createObjectURL(new platform.Blob([code],{type:'text/javascript'}));
      for(let i=0;i<count;i++){
        let worker;
        try{worker=new platform.Worker(url)}catch(e){if(!pool.length)throw e;break}
        const slot={worker,ready:false,start:-1,count:0};
        pool.push(slot);
        worker.onerror=e=>fail(e.message||'背景運算失敗');
        worker.onmessageerror=()=>fail('無法讀取模擬結果');
        worker.onmessage=({data})=>{
          try{receive(slot,data)}catch(e){fail(e)}
        };
      }
      if(pool.length===1)pool[0].worker.postMessage({direct:true,board,settings});
      else advisor.parallel(board,traces,settings,dispatch,progress).then(done,fail);
    }catch(e){fail(e)}
  }
  return {start,cancel:close,get size(){return pool.length}};
}
if(typeof module==='object'&&module.exports){module.exports={parallelism,createSearch};return}

const dialog=$('finder');
let work=null,base=null,active=null,card=null,showing=false,compareOld=false,runNo=0;
const settings=()=>({teams:teamSettings,team:+$('optimTeam').value,depth:$('depth').value,
  stage:+$('stage').value,policy:$('policy').value,side});
const pct=(k,n)=>(100*k/n).toFixed(1)+'%';
const nextSeed=()=>{
  const seed=(Math.imul(tieSeed|0,7919)^Math.imul(critSeed??-1,104729))>>>0;
  return 1+(seed+runNo*41011)%900000;
};
const phaseName={single:'篩選移動與互換',pair:'延伸多步站位',rank:'比較候選站位',done:'選定複驗站位',holdout:'配對複驗'};
const kindName={base:'維持原站位',move:'移動一人',swap:'兩人互換',mirror:'左右翻轉',flank:'調整側翼',guard:'掩護主力',combo:'多步調整'};
function preview(entry){
    const ctx=$('preview').getContext('2d'),team=entry.settings.team;
    ctx.clearRect(0,0,1080,568);ctx.save();ctx.scale(1.4,1.4);ctx.translate(10,36);
    const polygon=(x,y,r)=>{
      ctx.beginPath();
      for(let k=0;k<6;k++)ctx.lineTo(x+Math.cos((k*60-30)*rad)*r,y+Math.sin((k*60-30)*rad)*r);
      ctx.closePath();
    };
    ctx.textAlign='center';ctx.font='bold 18px Consolas';ctx.fillStyle='#adbdcf';
    for(let c=0;c<7;c++)ctx.fillText('ABCDEFG'[c],cx({r:0,c})+22,-5);
    for(let r=0;r<4;r++)for(let c=0;c<7;c++){
      const p={r,c},x=cx(p),y=cy(p),row=r+4*team;
      const i=entry.best.findIndex(a=>a.r===row&&a.c===c);
      if(c===0){ctx.fillStyle='#aac0d0';ctx.fillText(row+1,r%2?30:723,y+6)}
      polygon(x,y,53);ctx.fillStyle=team?'#183338':'#30252e';ctx.fill();
      ctx.strokeStyle=team?'#2d5159':'#503747';ctx.lineWidth=1.5;ctx.stroke();
      if(i<0)continue;
      const moved=entry.changes.some(k=>k.i===i);
      ctx.save();polygon(x,y,48);ctx.clip();
      drawToken(ctx,entry.best[i],x,y);
      ctx.restore();ctx.strokeStyle=moved?'#ffda74':colors[team];ctx.lineWidth=moved?6:2;ctx.stroke();
    }
    ctx.restore();
  }
function paint(){
  const team=+$('optimTeam').value,prior=!!card?.changes.length&&compareOld;
  const rows=card&&!prior?card.best:base,changes=card?.changes||[];
  $('finderMapTitle').textContent=changes.length?(prior?'原站位':'候選站位')+' · 金框標示換位棋子':'目前站位';
  $('finderCompare').hidden=!changes.length;
  $('finderCompare').textContent=prior?'看候選':'看原站位';
  $('searchBase').textContent=rows.filter(p=>p.team===team).map(u=>u.name+' '+u.star+'★ '+coord(u)).join('　');
  $('preview').setAttribute('aria-label',names[team]+' · '+$('finderMapTitle').textContent);
  preview({best:rows,changes,settings:{team}});
}
function controls(state){
  const busy=state==='running',result=state==='result';
  dialog.dataset.state=state;
  $('advance').hidden=!busy;
  $('depth').disabled=$('optimTeam').disabled=busy;
  $('runSearch').textContent=busy?'停止搜尋':result?'換一批再搜':'開始搜尋';
  $('usePlan').hidden=!result;
  $('currentRow').hidden=result;
  $('plan').hidden=!result;
  $('moveList').hidden=!result||!card?.changes.length;
  if(!result)dialog.dataset.verdict='';
}
function end(){
  if(work)work.cancel();
  work=null;
}
function refresh(){
  end();card=null;compareOld=false;runNo=0;controls('idle');
  const o=settings(),team=o.team,deep=o.depth==='deep';
  const n=base.filter(p=>p.team!==team).length;
  $('context').textContent='階段 '+(o.stage===6?'6+':o.stage)+' · 固定'+names[1-team]+' '+n+' 人';
  $('finderTime').textContent='';
  $('finderStatus').textContent='只調整'+names[team]+'半場，按「開始搜尋」後在本機運算。';
  $('finderApproach').textContent=deep?'深入搜尋':'快速搜尋';
  $('finderStrategy').textContent=deep?
    '先比較移動、互換與整體換邊，再從表現較好的不同陣形繼續調整。':
    '比較單人移動、互換、側翼與主力掩護，逐輪篩選表現較好的站位。';
  $('finderHoldout').textContent='選定一個候選後，另取 '+(deep?'1,000':'160')+' 組隨機條件。每組讓原站位和候選站位面對相同的對手及隨機條件。';
  $('finderDetail').textContent='搜尋期間可隨時停止。只有按下套用才會更動棋盤。';
  paint();
}
function display(res){
  card=res;compareOld=false;controls('result');
  const v=res.validation,changed=res.changes.length>0;
  const count=res.battleTotal??res.battles+v.n*(changed?2:1);
  dialog.dataset.verdict=res.verdict;
  $('finderStatus').textContent='本機搜尋完成 · '+fmt(res.tested)+' 種站位 · '+fmt(count)+' 場模擬';
  $('before').textContent=pct(v.oldWins,v.n);$('after').textContent=pct(v.newWins,v.n);
  $('delta').textContent=(v.diff>0?'+':'')+(v.diff*100).toFixed(1);
  $('finderKind').textContent=kindName[res.searchKind]||'站位比較';
  $('finderVerdict').textContent=({better:'建議換位',uncertain:'差距未明',keep:'建議維持'})[res.verdict];
  $('moveList').replaceChildren();
  for(const x of res.changes){
    const el=document.createElement('span'),pos=document.createElement('b');
    el.textContent=x.name;pos.textContent=x.from+' → '+x.to;el.append(pos);$('moveList').append(el);
  }
  $('confidence').textContent=!changed?'搜尋未選出更好的站位，保留原配置。':
    ({better:'這次獨立複驗支持換位。',uncertain:'候選勝場稍多，但尚無法確認穩定改善。',keep:'複驗沒有提高勝率，建議保留原站位。'})[res.verdict];
  $('validate').textContent='複驗 '+fmt(v.n)+' 組，'+names[res.settings.team]+(changed?
    '勝場 '+fmt(v.oldWins)+' → '+fmt(v.newWins)+'。其中 '+fmt(v.plus)+' 組轉勝，'+fmt(v.minus)+' 組由勝轉為未勝。':
    '勝出 '+fmt(v.oldWins)+' 場。')+
    (v.oldDraws||v.newDraws?' 雙敗 '+fmt(v.oldDraws)+(changed?' → '+fmt(v.newDraws):'')+' 場。':'');
  $('finderDetail').textContent='複驗種子 '+v.first+'–'+v.last+'。結果僅適用於目前對手與模擬設定。';
  $('usePlan').disabled=!changed;
  $('usePlan').textContent=!changed?'站位未變':res.verdict==='better'?'套用並回放':'試用候選站位';
  paint();
}
function startSearch(){
  if(work){
    end();refresh();$('finderStatus').textContent='已停止搜尋，棋盤維持原樣。';return;
  }
  if(!ready||!battle||formation!==base)return;
  const args={...settings(),seedStart:nextSeed()},start=performance.now();
  const elapsed=()=>((performance.now()-start)/1000).toFixed(1)+' 秒';
  card=null;compareOld=false;controls('running');paint();
  $('finderStatus').textContent='正在建立候選站位…';
  $('advance').value=0;$('finderTime').textContent='';
  $('finderDetail').textContent='搜尋只在本機執行。停止或關閉視窗會立即取消。';
  const job=createSearch({
    board:base,settings:args,kernel:$('logic').textContent,traces:TRACES,advisor:root.advise,
    progress(p){
      if(work!==job)return;
      const checked=p.phase==='holdout',finished=p.phase==='done';
      const fraction=Math.max(0,Math.min(1,p.battles/(p.total||1)));
      const ratio=checked?.62+.38*fraction:finished?.62:.62*fraction;
      $('advance').value=Math.max($('advance').value,ratio);
      const number=checked?fmt(p.battles)+' / '+fmt(p.total)+' 組':fmt(p.tested)+' 種站位 · '+fmt(p.battles)+' 場';
      $('finderStatus').textContent=(phaseName[p.phase]||'搜尋站位')+' · '+number;
      $('finderTime').textContent=elapsed();
    },
    complete(result){
      if(work!==job)return;
      work=null;
      if(base!==formation||!dialog.open)return;
      runNo++;$('finderTime').textContent=elapsed();
      display(result);
    },
    error(message){
      if(work!==job)return;
      work=null;controls('error');
      $('finderStatus').textContent='搜尋中止。'+message;
      $('finderDetail').textContent='站位未變更，可重新搜尋。';
    }
  });
  work=job;job.start();
}
$('searchBtn').onclick=()=>{
  if(!ready||!battle||!formation?.length)return;
  if(playing)toggle();
  base=formation;refresh();dialog.showModal();
};
$('endSearch').onclick=()=>dialog.close();
dialog.onclose=end;
dialog.oncancel=end;
$('depth').onchange=$('optimTeam').onchange=refresh;
$('runSearch').onclick=startSearch;
$('finderCompare').onclick=()=>{if(card){compareOld=!compareOld;paint()}};
function switchTo(use){
  const row=active;
  showing=use;loadBoard(use?row.plan.best:row.before);
  select(row.plan.changes[0].i);
  $('optBar').hidden=false;
  $('switchBoard').textContent=use?'切回原站位':'切回候選站位';
  $('optState').textContent=names[row.plan.settings.team]+(use?' · 候選站位':' · 原站位')+'　'+
    row.plan.changes.map(x=>x.name+' '+x.from+'→'+x.to).join('、');
}
$('usePlan').onclick=()=>{
  if(work||!card?.changes.length||base!==formation)return;
  active={before:base,plan:card};
  dialog.close();switchTo(true);
  if(card.verdict==='better')toggle();
};
$('switchBoard').onclick=()=>{if(active)switchTo(!showing)};
document.addEventListener('lineup-change',()=>{
  if(dialog.open&&base!==formation){end();dialog.close()}
  if(active&&active.before!==formation&&active.plan.best!==formation){
    active=null;showing=false;$('optBar').hidden=true;
  }
});
})(globalThis);
