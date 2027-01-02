'use strict';
function applyTeams(next,rows=formation){
  const old=teamSettings;
  teamSettings=next;
  try{loadBoard(rows)}catch(error){teamSettings=old;throw error}
  $('teamConfig').textContent=teamSettings.some(s=>Object.values(s).some(v=>v!==''))?'戰鬥設定 •':'戰鬥設定';
}
// Use the exact recorded battle, including summons. Never re-roll a cast or a knockout.
(()=>{
  const link=(u,t,kind,empty)=>t==null?empty:
    '<button data-unit="'+u.i+'" data-frame="'+t+'" aria-label="'+names[u.team]+u.name+kind+' '+sec(t)+'">'+sec(t)+'</button>';
  $('settlement').onclick=()=>{
    if(!battle||!ready||position<limit)return;
    const first=new Map();
    for(const e of battle.events)if(e.type==='cast'&&!first.has(e.a))first.set(e.a,e.t);
    const state=globalThis.Overtime?.at(limit);
    $('roundHeading').textContent='戰鬥統計 · '+battleResult(battle)+' · '+sec(limit)+(state?' · '+overtimeLabel(state):'');
    $('doubleLossNote').hidden=battle.winner!==-1;
    $('roundBody').innerHTML=[0,1].map(k=>{
      const team=battle.units.filter(u=>u.team===k).sort((a,b)=>b.dealt-a.dealt||a.i-b.i);
      const peak=team[0]?.dealt||1;
      const total=team.reduce((n,u)=>n+u.dealt,0),alive=team.filter(u=>u.hp>0).length;
      const rows=team.map(u=>{
        const rate=Math.max(0,Math.min(100,100*u.dealt/peak));
        const crits=battle.critSeed===null?'平均':u.crits+' / '+u.rolls.size;
        return '<tr><th scope="row">'+(u.summoned?'<small>召</small>':thumb(u.formEn||u.en))+u.name+'</th>'+
          '<td class="outDmg" style="--fill:'+rate+'%">'+fmt(u.dealt)+'</td>'+
          '<td>'+fmt(u.taken)+'</td><td>'+fmt(u.absorbed)+'</td><td>'+fmt(u.healed)+'</td>'+
          '<td>'+u.kills+'</td><td>'+crits+'</td><td>'+u.castCount+'</td>'+
          '<td>'+link(u,first.get(u.i),'首次施法','—')+'</td>'+
          '<td>'+link(u,u.dead,'陣亡',u.hp>0?'存活':'—')+'</td></tr>';
      }).join('');
      return '<section class="'+(k?'b':'a')+'"><h3>'+names[k]+'隊伍 <span>總傷害 '+fmt(total)+
        '　存活 '+alive+' / '+team.length+'</span></h3><div class="roundScroll"><table><thead><tr>'+
        ['角色','輸出','承傷','盾吸收','受治療','擊殺','暴擊 / 判定','施法','首施','陣亡'].map(h=>'<th scope="col">'+h+'</th>').join('')+
        '</tr></thead><tbody>'+rows+'</tbody></table></div></section>';
    }).join('');
    $('ledger').showModal();
    $('ledger').scrollTop=0;
  };
  $('roundClose').onclick=()=>$('ledger').close();
  $('roundBody').onclick=e=>{
    const link=e.target.closest('button[data-frame]');
    if(!link)return;
    $('ledger').close();
    selected=+link.dataset.unit;
    $('list').scrollTop=0;
    seek(+link.dataset.frame);
  };
})();
