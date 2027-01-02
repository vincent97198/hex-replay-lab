// An estimate always starts with the editable opening board. Nothing here
// reads a playback frame, consumes a single-fight seed or changes a lineup.
(function(root){
  'use strict';
  const total=100,detailed=1000;
  function estimateWorker(){
    self.onmessage=({data})=>{
      try{
        const {rows,settings,total}=data,counts=[0,0,0];
        const randomSeed=()=>1+Math.floor(Math.random()*999999);
        const interval=total>100?25:5;
        for(let n=1;n<=total;n++){
          const {winner}=self.runBattle(rows,TRACES,{
            ...settings,seed:randomSeed(),critSeed:randomSeed(),record:false,preview:false
          });
          if(winner===0||winner===1)counts[winner]++;
          else counts[2]++; // Both timeouts and simultaneous eliminations.
          if(n%interval===0||n===total)postMessage({n,counts:counts.slice()});
        }
      }catch(e){postMessage({error:e.message||'戰鬥估算失敗'})}
    };
  }
  const workerSource=kernel=>kernel+'\n;('+estimateWorker.toString()+')();';
  function createEstimator({kernel,paint,platform=root}){
    let generation=0,pending=null,lastKey=null,lastComplete=null;
    const workers=new Set();
    function stop(){
      generation++;
      if(pending!==null)platform.clearTimeout(pending);
      pending=null;
      for(const w of workers)w.terminate();
      workers.clear();
    }
    function begin(id,snapshot,amount){
      if(id!==generation)return;
      pending=null;
      function fail(reason){
        if(id!==generation)return;
        stop();
        paint({error:reason||'無法啟動背景運算',total:amount});
      }
      let url;
      try{
        const blob=new platform.Blob([workerSource(kernel())],{type:'text/javascript'});
        url=platform.URL.createObjectURL(blob);
        const nav=platform.navigator,limit=nav?.deviceMemory<=2?2:4;
        const width=amount===total?1:Math.max(1,Math.min(limit,Math.floor(nav?.hardwareConcurrency||2)-1));
        const reports=Array.from({length:width},()=>({n:0,counts:[0,0,0]}));
        for(let i=0;i<width&&id===generation;i++){
          const size=Math.floor(amount/width)+Number(i<amount%width);
          const job=new platform.Worker(url);
          workers.add(job);
          job.onmessage=({data})=>{
            if(id!==generation||!workers.has(job))return;
            if(data?.error){fail(data.error);return}
            const prev=reports[i];
            if(!Number.isInteger(data?.n)||data.n<=prev.n||data.n>size||
               !Array.isArray(data.counts)||data.counts.length!==3||
               data.counts.some((v,k)=>!Number.isInteger(v)||v<prev.counts[k])||
               data.counts.reduce((a,b)=>a+b,0)!==data.n){fail('無法讀取估算結果');return}
            reports[i]=data;
            if(data.n===size){workers.delete(job);job.terminate()}
            // Reports are cumulative within one shard. Never add an earlier
            // partial report again when another worker finishes out of order.
            const state={total:amount,n:0,counts:[0,0,0]};
            for(const result of reports){
              state.n+=result.n;
              for(let k=0;k<3;k++)state.counts[k]+=result.counts[k];
            }
            if(state.n===amount){lastComplete=state;stop()}
            paint(state);
          };
          job.onerror=e=>{if(workers.has(job))fail(e.message)};
          job.onmessageerror=()=>{if(workers.has(job))fail('無法讀取估算結果')};
          job.postMessage({...snapshot,total:size});
        }
      }catch(e){fail(e.message)}
      finally{if(url)platform.URL.revokeObjectURL(url)}
    }
    function submit(rows,settings,force,amount){
      if(!rows?.some(u=>u.team===0)||!rows.some(u=>u.team===1)){
        stop();lastKey=lastComplete=null;paint(null);return;
      }
      const {stage,policy,side,teams}=settings;
      // A replay, locale change or identical opening keeps the detailed result.
      const key=JSON.stringify({rows,settings:{stage,policy,side,teams}});
      if(!force&&key===lastKey)return;
      if(key!==lastKey)lastComplete=null;
      lastKey=key;
      stop();
      const id=generation;
      paint({n:0,counts:[0,0,0],total:amount});
      if(force)begin(id,JSON.parse(key),amount);
      else pending=platform.setTimeout(()=>begin(id,JSON.parse(key),amount),300);
    }
    function cancel(){
      stop();
      if(lastComplete)paint(lastComplete);
      else lastKey=null;
    }
    return {
      update:(rows,settings,force=false)=>submit(rows,settings,force,total),
      refine:(rows,settings)=>submit(rows,settings,true,detailed),
      cancel
    };
  }
  if(typeof module==='object'&&module.exports){
    module.exports={total,detailed,workerSource,createEstimator};return;
  }
  const box=$('odds');
  if(!box)return;
  box.innerHTML='<span class="oddsTitle">開場估計</span>'+
    '<span class="oddsUpper">上方 <b id="oddsTop">—</b></span>'+
    '<span id="oddsDraw" hidden></span>'+
    '<span class="oddsLower">下方 <b id="oddsBottom">—</b></span>'+
    '<span id="oddsProgress">0/100</span>'+
    '<button id="oddsRefresh" type="button">模擬 1,000 場</button>';
  const button=$('oddsRefresh');
  const info='每場重新抽取暴擊、索敵與尋路亂數，雙敗計入總場次。1,000 場可降低抽樣誤差，結果仍受模型限制。';
  let refining=false,retry=false;
  function paint(state){
    box.hidden=!state;
    refining=retry=false;
    if(!state)return;
    const {n=0,counts=[0,0,0],error,total:amount}=state;
    const percent=i=>n?Number((100*counts[i]/n).toFixed(1))+'%':'—';
    $('oddsTop').textContent=percent(0);
    $('oddsBottom').textContent=percent(1);
    $('oddsDraw').hidden=!counts[2];
    $('oddsDraw').textContent=counts[2]?'雙敗 '+percent(2):'';
    $('oddsProgress').textContent=error?'請重試':n.toLocaleString('en-US')+'/'+amount.toLocaleString('en-US');
    refining=!error&&amount===detailed&&n<amount;
    retry=!!error&&amount===total;
    const action=error?'請重試':refining?'停止模擬':'模擬 1,000 場';
    button.textContent=action;
    box.title=error?'估算失敗，按一下重試。'+error:info;
    button.setAttribute('aria-label',error?'開場估計失敗，按一下重試':
      '開場估計，上方 '+percent(0)+'，下方 '+percent(1)+(counts[2]?'，雙敗 '+percent(2):'')+
      '，已模擬 '+n+' / '+amount+' · '+action);
    box.dataset.state=error?'error':n===amount?'done':'running';
    button.dataset.busy=String(refining);
    box.style.setProperty?.('--progress',(n/amount*100)+'%');
  }
  const estimator=createEstimator({kernel:()=>$('logic').textContent,paint});
  function request(manual=false){
    const rows=ready?formation:[];
    const settings={stage:+$('stage').value,policy:$('policy').value,side,teams:teamSettings};
    if(manual&&refining){estimator.cancel();estimator.update(rows,settings)}
    else if(manual&&!retry)estimator.refine(rows,settings);
    else estimator.update(rows,settings,manual);
  }
  button.onclick=()=>request(true);
  document.addEventListener('lineup-change',()=>request());
  if(formation)request();
})(globalThis);
