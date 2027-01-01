// Only an explicit reroll or a new start in auto mode chooses new seeds.
// Seeking, editing, comparing and replaying all use the current pair.
(()=>{
  'use strict';
  const dialog=$('settings'),crit=$('seed'),path=$('tieSeed'),pair=$('seedPair');
  const mode=$('critMode'),policy=$('roundPolicy'),note=$('seedNote');
  const ceiling=999999;
  const valid=n=>Number.isInteger(n)&&n>=1&&n<=ceiling;
  let lockCrit=false,lockPath=false,auto=false,armed=true,lastCrit=1;
  let pairInvalid=false;
  function different(old){
    const n=1+Math.floor(Math.random()*(ceiling-1));
    return n>=old?n+1:n;
  }
  function sync(){
    if(critSeed!==null)lastCrit=critSeed;
    $('critValue').textContent=critSeed??'平均';
    $('pathValue').textContent=tieSeed;
    function channel(id,label,locked,mean=false){
      const button=$('roll'+id),lock=$('lock'+id);
      lock.setAttribute('aria-pressed',String(locked));
      lock.title=(locked?'解鎖':'鎖定')+label+'種子';
      lock.disabled=mean;
      button.disabled=locked||mean;
      button.title=mean?'平均傷害模式不抽取暴擊':locked?'請先解鎖'+label+'種子':
        '只重擲'+label+'種子'+(ready?'並立即開戰':'');
    }
    channel('Crit','暴擊',lockCrit,critSeed===null);
    channel('Path','索敵與尋路',lockPath);
    const blocked=$('rollCrit').disabled&&lockPath;
    $('rollRound').disabled=!ready||blocked;
    $('rollRound').title=!ready?'雙方都要有棋子才能開戰':blocked?'請先解鎖至少一顆可用的種子':'重擲未鎖定的種子，立即開戰';
    $('critSettings').textContent=(auto?'每場重抽':'固定重播')+' ▾';
    $('critSettings').dataset.auto=String(auto);
  }
  function update(a,b){
    const oldCrit=critSeed,oldPath=tieSeed;
    if(a===oldCrit&&b===oldPath){seek(0);sync();return}
    critSeed=a;tieSeed=b;
    try{loadBoard(formation,reserves,true)}
    catch(error){critSeed=oldCrit;tieSeed=oldPath;throw error}
    finally{sync()}
  }
  function reroll(which,playNow=true){
    if(!battle||grab)return;
    const c=which!=='path'&&!lockCrit&&critSeed!==null;
    const p=which!=='crit'&&!lockPath;
    if(!c&&!p)return;
    update(c?different(critSeed):critSeed,p?different(tieSeed):tieSeed);
    armed=false;
    if(playNow&&ready)toggle();
  }
  $('rollRound').onclick=()=>reroll('both');
  $('rollCrit').onclick=()=>reroll('crit');
  $('rollPath').onclick=()=>reroll('path');
  $('lockCrit').onclick=()=>{lockCrit=!lockCrit;sync()};
  $('lockPath').onclick=()=>{lockPath=!lockPath;sync()};
  document.addEventListener('lineup-change',()=>{armed=true;sync()});
  globalThis.RollControl=Object.freeze({
    arm(){armed=true},
    beforePlay(){
      if(!ready||playing||position!==0||!armed)return;
      if(auto)reroll('both',false);
      armed=false;
    }
  });
  function message(text,bad=false){
    note.textContent=text;note.dataset.invalid=String(bad);
  }
  function modeHint(){
    $('policyHint').textContent=policy.value==='auto'?
      '按「開戰」會重抽未鎖定的種子。按「重播」或「繼續」仍沿用本場結果。':
      '相同陣容與設定可重現同一局。要試新結果，請按「重擲開戰」。';
  }
  function draft(){
    const mean=mode.value==='mean';
    crit.disabled=mean;$('keepCrit').disabled=mean;
    $('next').disabled=mean||$('keepCrit').checked;
    pair.value=(mean?'平均':crit.value)+' / '+path.value;
    pairInvalid=false;
    message('可直接貼上種子組合。暴擊在前，尋路在後。');
  }
  function parsePair(){
    const m=pair.value.trim().match(/^(平均(?:傷害)?|mean|[0-9]{1,6})\s*[/／,，|]\s*([0-9]{1,6})$/i);
    if(!m||(!Number.isNaN(+m[1])&&!valid(+m[1]))||!valid(+m[2])){
      pairInvalid=true;
      message('請輸入兩顆 1 到 999999 的種子，例如 327 / 19 或 平均 / 19。',true);
      return;
    }
    const mean=Number.isNaN(+m[1]);
    mode.value=mean?'mean':'roll';
    if(!mean)crit.value=m[1];
    path.value=m[2];
    const original=pair.value;draft();pair.value=original;
    message('已讀取種子，按「套用」後生效。');
  }
  function check(){
    if(pairInvalid){pair.focus();return false}
    if(mode.value!=='mean'&&!valid(+crit.value)){crit.reportValidity();return false}
    if(!valid(+path.value)){path.reportValidity();return false}
    return true;
  }
  $('critSettings').onclick=()=>{
    if(playing)toggle();
    policy.value=auto?'auto':'fixed';mode.value=critSeed===null?'mean':'roll';
    $('keepCrit').checked=lockCrit;$('keepPath').checked=lockPath;
    crit.value=critSeed??lastCrit;path.value=tieSeed;
    draft();modeHint();dialog.showModal();
  };
  $('dismiss').onclick=()=>dialog.close();
  mode.onchange=crit.oninput=path.oninput=$('keepCrit').onchange=draft;
  policy.onchange=modeHint;
  pair.oninput=parsePair;
  $('next').onclick=()=>{crit.value=valid(+crit.value)?(+crit.value%ceiling)+1:1;draft()};
  $('copySeeds').onclick=async()=>{
    if(!check())return;
    draft();const text=pair.value;
    try{
      await navigator.clipboard.writeText(text);
      if(dialog.open&&pair.value===text)message('已複製 '+text);
    }catch{
      if(!dialog.open||pair.value!==text)return;
      pair.focus();pair.select();
      message('已選取種子。按 Ctrl+C 或使用系統的複製指令。');
    }
  };
  $('apply').onclick=()=>{
    if(!check())return;
    auto=policy.value==='auto';lockCrit=$('keepCrit').checked;lockPath=$('keepPath').checked;
    update(mode.value==='mean'?null:+crit.value,+path.value);
    armed=true;dialog.close();
  };
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();$('apply').click()}
  });
  sync();
})();
