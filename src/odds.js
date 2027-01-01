// An estimate always starts with the editable opening board. Nothing here
// reads a playback frame, consumes a single-fight seed or changes a lineup.
(function(root){
  'use strict';
  const total=100;
  function estimateWorker(){
    self.onmessage=({data})=>{
      try{
        const {rows,settings,total}=data,counts=[0,0,0];
        const randomSeed=()=>1+Math.floor(Math.random()*999999);
        for(let n=1;n<=total;n++){
          const {winner}=self.runBattle(rows,TRACES,{
            ...settings,seed:randomSeed(),critSeed:randomSeed(),record:false,preview:false
          });
          if(winner===0||winner===1)counts[winner]++;
          else counts[2]++; // Both timeouts and simultaneous eliminations.
          if(n%5===0||n===total)postMessage({n,counts:counts.slice()});
        }
      }catch(e){postMessage({error:e.message||'戰鬥估算失敗'})}
    };
  }
  const workerSource=kernel=>kernel+'\n;('+estimateWorker.toString()+')();';
  function createEstimator({kernel,paint,platform=root}){
    let generation=0,pending=null,current=null,lastKey=null;
    function stop(){
      generation++;
      if(pending!==null)platform.clearTimeout(pending);
      pending=null;
      if(current)current.terminate();
      current=null;
    }
    function begin(id,snapshot){
      if(id!==generation)return;
      pending=null;
      function fail(reason){
        if(id!==generation)return;
        stop();
        paint({error:reason||'無法啟動背景運算'});
      }
      let url;
      try{
        const blob=new platform.Blob([workerSource(kernel())],{type:'text/javascript'});
        url=platform.URL.createObjectURL(blob);
        const job=current=new platform.Worker(url);
        job.onmessage=({data})=>{
          if(id!==generation||job!==current)return;
          if(data.error){fail(data.error);return}
          if(data.n===total)stop();
          paint(data);
        };
        job.onerror=e=>fail(e.message);
        job.onmessageerror=()=>fail('無法讀取估算結果');
        job.postMessage(snapshot);
      }catch(e){fail(e.message)}
      finally{if(url)platform.URL.revokeObjectURL(url)}
    }
    function update(rows,settings,force=false){
      if(!rows?.some(u=>u.team===0)||!rows.some(u=>u.team===1)){
        stop();lastKey=null;paint(null);return;
      }
      // These are plain opening records. Preserve row order (it affects
      // tied targets), and detach inputs before the debounce timeout.
      const {stage,policy,side,teams}=settings;
      const key=JSON.stringify({rows,settings:{stage,policy,side,teams},total});
      if(!force&&key===lastKey)return;
      lastKey=key;
      stop();
      const id=generation;
      paint({n:0,counts:[0,0,0]});
      if(force)begin(id,JSON.parse(key));
      else pending=platform.setTimeout(()=>begin(id,JSON.parse(key)),300);
    }
    return {update,cancel(){stop();lastKey=null}};
  }
  if(typeof module==='object'&&module.exports){
    module.exports={total,workerSource,createEstimator};return;
  }
  const box=$('odds');
  if(!box)return;
  box.innerHTML='<button id="oddsRefresh" type="button">'+
    '<span class="oddsTitle">開場估計</span>'+
    '<span class="oddsUpper">上方 <b id="oddsTop">—</b></span>'+
    '<span id="oddsDraw" hidden></span>'+
    '<span class="oddsLower">下方 <b id="oddsBottom">—</b></span>'+
    '<span id="oddsProgress">0/100</span>'+
    '<span class="oddsAgain" aria-hidden="true">↻ <span>重估</span></span></button>';
  const button=$('oddsRefresh');
  const info='依開場陣容獨立抽取 100 組暴擊與索敵種子，雙敗計入總場次。單場鎖定與平均傷害不影響估計。按一下重新估算。';
  function paint(state){
    box.hidden=!state;
    if(!state)return;
    const {n=0,counts=[0,0,0],error}=state;
    const percent=i=>n?Number((100*counts[i]/n).toFixed(1))+'%':'—';
    $('oddsTop').textContent=percent(0);
    $('oddsBottom').textContent=percent(1);
    $('oddsDraw').hidden=!counts[2];
    $('oddsDraw').textContent=counts[2]?'雙敗 '+percent(2):'';
    $('oddsProgress').textContent=error?'請重試':n+'/'+total;
    button.title=error?'估算失敗，按一下重試。'+error:info;
    button.setAttribute('aria-label',error?'開場估計失敗，按一下重試':
      '開場估計，上方 '+percent(0)+'，下方 '+percent(1)+(counts[2]?'，雙敗 '+percent(2):'')+
      '，已模擬 '+n+' 場，按一下重新估算');
    button.dataset.state=error?'error':n===total?'done':'running';
    button.style.setProperty?.('--progress',n+'%');
  }
  const estimator=createEstimator({kernel:()=>$('logic').textContent,paint});
  function request(force=false){
    estimator.update(ready?formation:[],{
      stage:+$('stage').value,policy:$('policy').value,side,teams:teamSettings
    },force);
  }
  button.onclick=()=>request(true);
  document.addEventListener('lineup-change',()=>request());
  if(formation)request();
})(globalThis);
