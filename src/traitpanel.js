// Read the already computed opening tags. Never infer an active buff from
// a tooltip or from a unit that is only in the reserve list.
(function(root){
  'use strict';
  const S=typeof module==='object'?require('./synergy'):root.Synergy;
  const info=typeof module==='object'?require('./riot-data').traits:TRAIT_INFO;
  function summarize(units,active,team){
    const tags=new Map();
    for(const [i,u] of units.entries()){
      if(u.team!==team||u.summoned)continue;
      for(const tag of u.tags){
        if(!tags.has(tag))tags.set(tag,new Map());
        const map=tags.get(tag),prev=map.get(u.en);
        if(!prev||u.star>prev.star)map.set(u.en,{i,en:u.en,formEn:u.formEn,name:u.name,star:u.star,emblem:!u.nativeTags.includes(tag)});
      }
    }
    const result=[];
    for(const [key,m] of tags){
      const meta=info[key]||{name:key,kind:'unique',implemented:false,brief:'尚未支援此特性。'};
      const members=[...m.values()],unique=meta.kind==='unique';
      const steps=S.thresholds[key]||[1],n=key==='KDA'?members.reduce((a,u)=>a+u.star,0):members.length;
      const rank=steps.filter(s=>n>=s).length;
      const next=steps[rank]||null;
      const enabled=!unique&&!!active[team]?.[key]&&meta.implemented;
      result.push({key,...meta,members,unique,n,steps,rank,next,enabled});
    }
    return result.sort((a,b)=>Number(b.enabled)-Number(a.enabled)||Number(a.unique)-Number(b.unique)||
      b.rank-a.rank||b.n-a.n||a.name.localeCompare(b.name,'zh-Hant'));
  }
  if(typeof module==='object'){module.exports={summarize};return}
  let prior,which=-1,expanded='',picked=-1;
  const rail=$('traitList');
  const display=()=>{
    if(!battle)return;
    if(prior===battle&&which===editTeam&&picked===selected)return;
    const switched=which!==editTeam;
    if(switched)expanded='';
    const old=switched?0:rail.scrollTop;
    prior=battle;which=editTeam;picked=selected;
    const rows=summarize(units,battle.active,which);
    const abbr=x=>x.key==='KDA'?'★':'';
    const on=rows.filter(r=>r.enabled),waiting=rows.filter(r=>!r.enabled&&!r.unique),special=rows.filter(r=>r.unique);
    $('traitTop').setAttribute('aria-pressed',String(which===0));$('traitBottom').setAttribute('aria-pressed',String(which===1));
    $('traitTotal').textContent=on.length+' 組生效';
    globalThis.BandControls?.refresh(which);
    $('traitRail').dataset.team=which;
    for(let k=0;k<2;k++)$('traitN'+k).textContent=Progress.seats(formation.filter(u=>u.team===k));
    const block=(list,title)=>!list.length?'':'<h3>'+title+' <span>'+list.length+'</span></h3>'+list.map(r=>{
      const open=r.key===expanded,hot=units[picked]?.team===which&&units[picked]?.tags.includes(r.key);
      const img=thumb('trait_'+r.key);
      const state=!r.implemented?'未模擬':r.unique?'專屬':r.next?'差 '+(r.next-r.n)+abbr(r):'最高階';
      const progress=r.unique?'':r.steps.map((n,i)=>'<i class="'+(i<r.rank?'passed':'')+'">'+n+'</i>').join('');
      const people=r.members.map(m=>'<button data-member="'+m.i+'" title="選取 '+m.name+'">'+thumb(m.formEn||m.en)+m.name+(m.emblem?' · 徽':'')+(r.key==='KDA'?' '+m.star+'★':'')+'</button>').join('');
      return '<div class="traitRow '+(r.enabled?'lit ':'')+(open?'expanded ':'')+(hot?'related':'')+'">'+
        '<button class="traitToggle" data-trait="'+r.key+'" aria-expanded="'+open+'">'+img+
        '<span class="traitCore"><b>'+r.name+' <em>'+r.n+abbr(r)+'</em></b><small>'+progress+'</small></span><span class="need">'+state+'</span></button>'+
        (open?'<div class="traitNote"><div class="traitPeople">'+people+'</div><p>'+(r.enabled||r.unique?'':'達門檻後 · ')+r.brief+'</p>'+
          (r.limit?'<p class="assume">'+r.limit+'</p>':'')+
          (r.key==='TrueDamage'?'<p>目前選擇 '+(teamSettings[which].tdSide||side)+' 面</p>':'')+
          (editing?'<button data-filtertag="'+r.key+'">找相關角色 →</button>':'')+'</div>':'')+'</div>';
    }).join('');
    rail.innerHTML=block(on,'生效中')+block(waiting,'尚未啟動')+block(special,'專屬特性')||(formation.some(u=>u.team===which)?'<p class="sub">此隊沒有羈絆。</p>':'<p class="sub">此隊尚未上場。從角色庫加入第一位角色。</p>');
    rail.scrollTop=old;
  };
  const focus=k=>{editTeam=k;$('optimTeam').value=String(k);document.dispatchEvent(new Event('team-selected'));display()};
  $('traitTop').onclick=()=>focus(0);$('traitBottom').onclick=()=>focus(1);
  rail.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.member!=null){select(+b.dataset.member);display();return}
    if(b.dataset.filtertag){
      $('unitTab').click();
      const key=b.dataset.filtertag;
      $('trayQuery').value=root.SiteLocale?.translate(info[key]?.name||key)??key;
      $('trayQuery').oninput();return;
    }
    expanded=expanded===b.dataset.trait?'':b.dataset.trait;
    prior=null;display();
    rail.querySelector('.expanded')?.scrollIntoView({block:'nearest'});
  };
  document.addEventListener('team-focus',display);
  document.addEventListener('editor-mode',()=>{prior=null;display()});
  document.addEventListener('inspect-change',display);
  if(formation)display();
})(globalThis);
