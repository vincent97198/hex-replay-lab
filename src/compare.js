'use strict';
// A/B comparisons use the same live formation as the placement search.
(()=>{
  let worker=null;
  const page=$('summary'),result=$('results'),run=$('runCompare');
  function stop(){
    if(worker)worker.terminate();
    worker=null;run.textContent='開始比較';
  }
  $('compare').onclick=()=>{
    if(!battle)return;
    if(playing)toggle();stop();
    $('compareHint').textContent='階段 '+$('stage').value+($('stage').value==='6'?'+':'')+
      ' · 目前雙方開場站位。比較時雙方都改用被測唱片面，其他隊伍設定保留。按下開始後，兩面各跑 200 場，逐場配對相同的暴擊、索敵與環刃種子。';
    result.replaceChildren();page.showModal();
  };
  $('hideSummary').onclick=()=>page.close();
  page.onclose=stop;
  function paired(){
    self.onmessage=({data})=>{
      const {rows,stage,policy,first,n,teams}=data;
      const counts=[0,0],bottom=[0,0],times=[[],[]];
      let flip=null;
      for(let i=0;i<n;i++){
        const seed=first+i;
        const records=['A','B'].map((side,j)=>{
          const b=self.runBattle(rows,TRACES,{side,stage,policy,seed,critSeed:seed,teams,record:false});
          times[j].push(b.ticks);counts[j]+=Number(b.winner===0);bottom[j]+=Number(b.winner===1);
          return b.winner;
        });
        if(!flip&&records.includes(0)&&records.includes(1))flip=seed;
        if(i%5===4)postMessage({progress:i+1});
      }
      const medians=times.map(ts=>{ts.sort((a,b)=>a-b);return (ts[n/2-1]+ts[n/2])/60});
      postMessage({counts,bottom,medians,flip,n,first});
    };
  }
  run.onclick=()=>{
    if(worker){stop();result.textContent='已停止比較。';return}
    const rows=formation,n=200;
    const src=$('logic').textContent+'\n;('+paired.toString()+')()';
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    try{
      const job=worker=new Worker(url);
      run.textContent='停止比較';
      result.innerHTML='<progress max="200" value="0"></progress><p>正在計算目前站位…</p>';
      job.onerror=e=>{if(worker===job){stop();result.textContent=e.message||'無法開始本機運算。'}};
      job.onmessage=({data})=>{
        if(job!==worker)return;
        if(data.progress){result.querySelector('progress').value=data.progress;return}
        stop();run.textContent='重新比較';
        const {counts,bottom,medians,flip,first}=data;
        const html=counts.map((wins,i)=>'<tr><td>'+['A','B'][i]+' 面</td><td class="a">'+wins+'</td><td class="b">'+bottom[i]+'</td><td>'+(n-wins-bottom[i])+'</td><td>'+medians[i].toFixed(2)+'</td></tr>').join('');
        result.innerHTML='<table><thead><tr><th>唱片面</th><th>上方勝</th><th>下方勝</th><th>雙敗</th><th>中位秒數</th></tr></thead><tbody>'+html+'</tbody></table><p>本次種子 '+first+'–'+(first+n-1)+'。A 面有額外真傷，B 面提供戰後經濟。分組統計只代表目前模擬條件。</p>';
        if(flip){
          const example=document.createElement('button');
          example.textContent='載入本次勝負翻轉範例 · #'+flip;
          example.onclick=()=>{
            page.close();side='A';teamSettings=teamSettings.map(s=>({...s,tdSide:''}));critSeed=flip;tieSeed=flip;
            loadBoard(rows);seek(limit);
          };
          result.append(example);
        }
      };
      job.postMessage({rows,n,teams:teamSettings.map(s=>({...s,tdSide:''})),stage:+$('stage').value,policy:$('policy').value,first:1+Math.floor(Math.random()*900000)});
    }catch(e){stop();result.textContent=e.message}
    finally{URL.revokeObjectURL(url)}
  };
})();
