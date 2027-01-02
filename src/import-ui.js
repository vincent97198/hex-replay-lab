// Local image/code import. Only Apply may touch the actual formation.
(()=>{
 'use strict';
 const dialog=$('load'),text=$('posText'),scope=$('posScope'),mini=$('posMini'),frame=$('posFrame');
 const list=$('posReviewList'),report=$('report'),hero=$('posHero'),star=$('posStar');
 const X=c=>String.fromCharCode(65+c),location=u=>X(u.c)+(1+u.r);
 const cellNo=u=>7*u.r+u.c,point=i=>({r:Math.floor(i/7),c:i%7,team:+(i>=28)});
 const reportMsg=(s,type='')=>{report.textContent=s;report.className=type};
 const show=(k,yes)=>{$(k).hidden=!yes};
 const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 let rows=[],warnings=[],image=null,rect=null,editingCell=null,adjust=false,job=0,drag=null,settings=null;
 const fieldNames=['impItem0','impItem1','impItem2'];
 function syncBoard(){
   const empty=!formation?.length;
   $('emptyHint').hidden=!empty;$('record').hidden=empty;
   $('copyLineup').disabled=empty;
 }
 document.addEventListener('lineup-change',syncBoard);
 function dismissDrag(){
   $('fileDrop').hidden=true;dialog.classList.toggle('dragging',false);
 }
 function page(mode){
   const initial=mode==='start',preview=mode==='review';
   dialog.classList.toggle('review',preview);
   $('loadTitle').textContent=preview?'核對站位':'匯入站位';
   show('posBusy',mode==='busy');show('posStart',initial);show('posReview',preview);
   show('posParse',initial);show('posCopy',initial&&!!formation?.length);
   show('posApply',preview);show('posReturn',preview);
   $('posParse').disabled=!text.value.trim();
 }
 function reset(){
   job++;rows=[];warnings=[];image=null;rect=null;editingCell=null;adjust=false;drag=null;settings=null;
   mini.replaceChildren();list.replaceChildren();reportMsg('');page('start');
 }
 function start(value=''){
   if(playing)toggle();
   text.value=value;reset();
   if(!dialog.open)dialog.showModal();
 }
 $('import').onclick=$('emptyImport').onclick=()=>start();
 $('cancel').onclick=()=>dialog.close();
 dialog.onclose=()=>{job++;image=null;rows=[];mini.replaceChildren();list.replaceChildren();
   text.value='';frame.width=frame.width;dismissDrag()};
 $('posReturn').onclick=()=>{reset();text.focus()};
 text.oninput=()=>{$('posParse').disabled=!text.value.trim();reportMsg('')};
 text.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')parseText()};
 function preview(result){
   rows=PositionDraft.draft(result.rows);warnings=(result.warnings||[]).slice();
   settings=result.teams||null;
   if(settings?.some(s=>s.idol||s.cloneCells||s.voidCells))warnings.push('已讀取召喚物站位。');
   if(settings?.some(s=>s.spotlight))warnings.push('經紀人聚光格固定在己方右下角。');
   if(settings?.some(s=>s.seraphineForm||s.rising!=null))warnings.push('已讀取瑟菈紛設定。');
   if(result.bench?.length)warnings.push('僅載入場上角色，已略過舊版備戰區。');
   const sides=new Set(rows.map(r=>r.team));
   scope.value=sides.size===1?String(rows[0].team):'both';
   editingCell=null;adjust=false;page('review');paint();list.scrollTop=0;
 }
 function parseText(){
   try{
     const data=PositionCode.parse(text.value);
     if(!data.rows.length)throw Error('沒有上場角色，請輸入至少一位。');
     image=null;preview(data);
   }catch(e){reportMsg(e.message,'error')}
 }
 $('posParse').onclick=parseText;
 async function copy(){
   if(!formation?.length)return;
   const code=PositionCode.encode(formation,[],teamSettings);
   try{
     await navigator.clipboard.writeText(code);
     if(dialog.open)reportMsg('已複製 '+formation.length+' 位角色的站位碼。');
     else $('placeHint').textContent='已複製 '+formation.length+' 位角色的站位碼，隨時可貼回';
   }catch{
     start(code);text.focus();text.select();reportMsg('已選取站位碼，按 Ctrl+C 複製。');
   }
 }
 $('copyLineup').onclick=$('posCopy').onclick=copy;
 function setPicture(src){
   const c=document.createElement('canvas');c.width=798;c.height=920;
   const g=c.getContext('2d');
   g.drawImage(src,-rect.x*798/rect.w,-rect.y*920/rect.h,src.naturalWidth*798/rect.w,src.naturalHeight*920/rect.h);
   mini.append(c);
 }
 function paint(){
   const byCell=new Map(rows.map(u=>[cellNo(u),u])),parts=[];
   const counts=[0,1].map(k=>rows.filter(u=>u.team===k).length);
   const selectedRows=rows.filter(u=>PositionDraft.covers(scope.value,u));
   const unknown=selectedRows.filter(u=>!u.en).length;
   const flagged=selectedRows.filter(u=>u.issues.length).length;
   $('posSummary').textContent='上方 '+counts[0]+' 人　下方 '+counts[1]+' 人';
   show('posAdjust',!!image&&!adjust);show('posMini',!adjust);show('posMiniHint',!adjust);
   show('posCrop',adjust);show('posEdit',!!editingCell);show('posReviewList',!editingCell);
   scope.disabled=!!editingCell||adjust;
   $('posApply').disabled=!!editingCell||adjust||unknown>0||!selectedRows.length;
   $('posApply').textContent=scope.value==='both'?'套用雙方站位':scope.value==='0'?'只換上方':'只換下方';
   $('posMiniHint').textContent=image?'對照原截圖，點格子即可補上或修正角色。':'點空格補上角色，點頭像修正星級或裝備。';
   mini.classList.toggle('hasImage',!!image);
   for(let i=0;i<56;i++){
     const p=point(i),u=byCell.get(i),name=u?.en?Loadout.placeable[u.en].name:u?'待確認':'空格';
     const active=PositionDraft.covers(scope.value,p);
     const y=[134,218,302,385,501,585,669,753][p.r],x=90.25+96.8*(p.c+(p.r%2)*.5);
     const style='left:'+x/7.98+'%;top:'+y/9.2+'%';
     const cls=[u?p.team?'lower':'upper':'',u?.issues.length?'warn':'',active?'':'muted',
       editingCell&&cellNo(editingCell)===i?'chosen':'',u?.corrected?'corrected':''].join(' ');
     const content=image&&!u?.corrected?(u?.issues.length?'?':''):u?.en?
       thumb(u.en)+'<span>'+'★'.repeat(u.star)+'</span><strong>'+esc(name)+'</strong>':u?'?':location(p);
     parts.push('<button data-cell="'+i+'" style="'+style+'" class="'+cls+'" title="'+location(p)+' '+esc(name)+'" aria-label="編輯 '+location(p)+' '+esc(name)+'">'+content+'</button>');
   }
   mini.innerHTML='';if(image)setPicture(image);
   mini.insertAdjacentHTML('beforeend',parts.join(''));
   list.innerHTML=[0,1].map(k=>{
     if(scope.value!=='both'&&+scope.value!==k)return '';
     const group=rows.filter(u=>u.team===k).sort((a,b)=>Number(!!b.issues.length)-Number(!!a.issues.length)||cellNo(a)-cellNo(b));
     return '<h3 class="'+(k?'b':'a')+'">'+(k?'下方':'上方')+' · '+group.length+' 人</h3>'+
       group.map(u=>'<button class="pos-line'+(u.issues.length?' warn':'')+'" data-cell="'+cellNo(u)+'"><small>'+location(u)+'</small>'+
        (u.en?thumb(u.en)+esc(Loadout.placeable[u.en].name):'未辨識')+'<b>'+(u.issues.length?'待核對':'★'.repeat(u.star))+'</b>'+
        '<span>'+u.items.map(n=>'<i title="'+esc(n)+'">'+thumb(n)+'</i>').join('')+'</span> ›</button>').join('');
   }).join('');
   const status=unknown?'有 '+unknown+' 格未辨識，請指定角色或移除此格。':flagged?'有 '+flagged+' 格請核對星級或裝備。':
     !selectedRows.length?'目前沒有可套用的棋子。':scope.value==='both'?'會取代兩隊，套用後可按 Ctrl+Z 復原。':'另一隊會保留。套用後可按 Ctrl+Z 復原。';
   reportMsg([status,...warnings].join(' '),unknown||flagged||warnings.length||!selectedRows.length?'warn':'');
 }
 function opt(key,label){return '<option value="'+esc(key)+'">'+esc(label)+'</option>'}
 function updateStar(){
   const limit=hero.value?Loadout.cap(hero.value):3;
   star.options[2].disabled=limit<3;
   if(+star.value>limit)star.value=String(limit);
 }
 function edit(p){
   if(!PositionDraft.covers(scope.value,p))scope.value='both';
   const u=rows.find(u=>cellNo(u)===cellNo(p));editingCell=p;
   $('posEditName').textContent=location(p)+' · '+(p.team?'下方':'上方');
   $('posIssues').textContent=u?.issues.join('、')||'';$('posError').textContent='';
   show('posRemove',!!u);
   if(!hero.options.length){
     hero.innerHTML=opt('','選擇角色')+Object.values(Loadout.placeable).sort((a,b)=>(a.shopCost??a.cost)-(b.shopCost??b.cost)||a.name.localeCompare(b.name,'zh-Hant'))
       .map(u=>opt(u.en,u.dummy?u.name:(u.shopCost??u.cost)+' 費 · '+u.name)).join('');
     const options=opt('','空欄')+ItemLibrary.sections.map(({title,items,tab})=>
       '<optgroup label="'+esc(tab==='普通'||tab===title?title:tab+' · '+title)+'">'+
         items.map(name=>opt(name,name)).join('')+'</optgroup>').join('');
     $('posGear').innerHTML=fieldNames.map((id,i)=>'<label>裝備 '+(i+1)+'<select id="'+id+'">'+options+'</select></label>').join('');
   }
   hero.value=u?.en||'';star.value=String(u?.star||1);updateStar();
   fieldNames.forEach((id,j)=>$(id).value=u?.items[j]||'');
   paint();hero.focus();
 }
 hero.onchange=updateStar;
 mini.onclick=list.onclick=e=>{
   const el=e.target.closest('[data-cell]');if(el&&!adjust)edit(point(+el.dataset.cell));
 };
 scope.onchange=()=>paint();
 $('posKeep').onclick=()=>{editingCell=null;paint()};
 $('posRemove').onclick=()=>{
   rows=rows.filter(u=>cellNo(u)!==cellNo(editingCell));editingCell=null;paint();
 };
 $('posSave').onclick=()=>{
   if(!hero.value){$('posError').textContent='請先選擇角色';return}
   const i=rows.findIndex(u=>cellNo(u)===cellNo(editingCell));
   const items=fieldNames.map(id=>$(id).value).filter(Boolean),reason=Loadout.reason(hero.value,items);
   if(reason){$('posError').textContent=reason;return}
   const value={...editingCell,en:hero.value,star:+star.value,items,issues:[],corrected:true,
     bias:rows[i]?.en===hero.value&&!!rows[i].bias};
   if(i<0)rows.push(value);else rows[i]=value;
   editingCell=null;paint();
 };
 $('posApply').onclick=()=>{
   try{
     const result=PositionDraft.merge(formation,rows,scope.value);
     const next=teamSettings.map((old,k)=>{
       if(!PositionDraft.covers(scope.value,{team:k}))return old;
       const patch=settings?.[k]||{};
       const cfg={...old};
       for(const key of ['idol','cloneCells','voidCells','spotlight'])delete cfg[key];
       Object.assign(cfg,patch);
       for(const p of Opening.cells(cfg))if(result.some(u=>u.r===p.r&&u.c===p.c))
         throw Error('召喚物與棋子重疊');
       if(patch.rising!=null&&!patch.seraphineForm)delete cfg.seraphineForm;
       return cfg;
     });
     importPosition(result,[],next);dialog.close();
     $('placeHint').textContent='已匯入站位 · 上方 '+result.filter(u=>!u.team).length+' 人，下方 '+result.filter(u=>u.team).length+' 人';
   }catch(e){reportMsg(e.message,'error')}
 };
 async function scan(rectangle){
   const id=++job;page('busy');reportMsg('');
   try{
     await Promise.all(Object.values(images).map(img=>img.decode?img.decode().catch(()=>{}):null));
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     if(id!==job||!dialog.open)return;
     const found=Recognize.scan(image,images,Loadout.pool,Equipment.catalog,rectangle);
     rect=found.rect;preview(found);
   }catch(e){if(id===job){page('start');reportMsg('無法辨識圖片。'+e.message,'error')}}
 }
 async function receive(file){
   if(!file)return;
   start();const id=job;page('busy');
   try{
     if(file.size>25*1024*1024)throw Error('請選擇小於 25 MB 的檔案。');
     if(/\.(json|txt)$/i.test(file.name)||/^text\/plain|^application\/json/.test(file.type)){
       if(file.size>262144)throw Error('站位檔請小於 256 KB');
       const s=await file.text();if(id!==job)return;
       text.value=s;page('start');parseText();return;
     }
     if(!/^image\/(png|jpeg|webp)$/i.test(file.type)&&!/\.(png|jpe?g|webp)$/i.test(file.name))
       throw Error('支援 PNG、JPG、WebP 圖片或 TXT、JSON 站位檔。');
     const url=URL.createObjectURL(file),img=new Image();
     try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
     if(id!==job||!dialog.open)return;
     if(img.naturalWidth*img.naturalHeight>32000000)throw Error('圖片過大，請先裁掉棋盤以外的部分。');
     image=img;await scan();
   }catch(e){if(id===job){page('start');reportMsg(e.message,'error')}}
 }
 $('posPick').onclick=()=>$('file').click();
 $('file').onchange=e=>{const f=e.target.files[0];e.target.value='';receive(f)};
 const canImport=()=>dialog.open||!document.querySelector('dialog[open]');
 document.addEventListener('paste',e=>{
   if(!canImport()||e.defaultPrevented)return;
   const f=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));
   if(f){e.preventDefault();receive(f);return}
   if(e.target!==text&&e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
   const raw=e.clipboardData?.getData('text/plain')?.trim();
   if(!raw||(!dialog.open&&!/^(?:TFT19[:：]|[A-G][1-8][\s,:，：]|\[|\{)/i.test(raw)))return;
   if(e.target===text&&text.value&&text.selectionEnd-text.selectionStart!==text.value.length)return;
   e.preventDefault();start(raw);parseText();
 });
 const external=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 window.addEventListener('dragover',e=>{
   if(!external(e))return;
   e.preventDefault();e.dataTransfer.dropEffect=canImport()?'copy':'none';
   if(canImport()){dialog.classList.toggle('dragging',dialog.open);$('fileDrop').hidden=dialog.open}
 },true);
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)dismissDrag()});
 window.addEventListener('dragend',dismissDrag);
 window.addEventListener('drop',e=>{
   if(!external(e))return;
   e.preventDefault();e.stopPropagation();dismissDrag();
   if(canImport())receive(e.dataTransfer.files[0]);
 },true);
 // Full-size pixels stay in the local image. Crop handles are canvas-only.
 let proposed,transform;
 function showFrame(){
   const g=frame.getContext('2d'),w=frame.width,h=frame.height;
   const scale=Math.min((w-16)/image.naturalWidth,(h-16)/image.naturalHeight);
   const left=(w-image.naturalWidth*scale)/2,top=(h-image.naturalHeight*scale)/2;
   transform={left,top,scale};
   g.clearRect(0,0,w,h);g.drawImage(image,left,top,image.naturalWidth*scale,image.naturalHeight*scale);
   const x=left+proposed.x*scale,y=top+proposed.y*scale,a=proposed.w*scale,b=proposed.h*scale;
   g.beginPath();g.rect(0,0,w,h);g.rect(x,y,a,b);g.fillStyle='#030a12a0';g.fill('evenodd');
   g.strokeStyle='#70efd4';g.lineWidth=2;g.strokeRect(x,y,a,b);
   g.fillStyle='#70efd4';g.fillRect(x+a-6,y+b-6,12,12);
   g.lineWidth=1;g.strokeStyle='#d4ffedad';
   for(let r=0;r<8;r++)for(let c=0;c<7;c++){
     const cx=x+(90.25+96.8*(c+.5*(r%2)))*a/798,cy=y+[134,218,302,385,501,585,669,753][r]*b/920;
     g.beginPath();g.moveTo(cx-4,cy);g.lineTo(cx+4,cy);g.moveTo(cx,cy-4);g.lineTo(cx,cy+4);g.stroke();
   }
 }
 function where(e){
   const b=frame.getBoundingClientRect(),{left,top,scale}=transform;
   return {x:((e.clientX-b.left)*frame.width/b.width-left)/scale,y:((e.clientY-b.top)*frame.height/b.height-top)/scale};
 }
 $('posAdjust').onclick=()=>{proposed={...rect};editingCell=null;adjust=true;paint();showFrame()};
 frame.onpointerdown=e=>{
   if(e.button!==0||!adjust)return;
   const start=where(e),dx=start.x-proposed.x,dy=start.y-proposed.y;
   const resize=Math.hypot(dx-proposed.w,dy-proposed.h)*transform.scale<18;
   const move=!resize&&dx>0&&dy>0&&dx<proposed.w&&dy<proposed.h;
   drag={start,old:{...proposed},move,resize};
   frame.setPointerCapture(e.pointerId);
 };
 frame.onpointermove=e=>{
   if(!drag)return;
   const p=where(e),{start,old,move,resize}=drag;
   if(move)proposed={...old,x:old.x+p.x-start.x,y:old.y+p.y-start.y};
   else {
     const a=resize?old:start;
     const w=Math.abs(p.x-a.x),h=Math.abs(p.y-a.y);
     if(w*transform.scale<36||h*transform.scale<36)return;
     proposed={x:Math.min(a.x,p.x),y:Math.min(a.y,p.y),w,h};
   }
   showFrame();
 };
 frame.onpointerup=frame.onpointercancel=frame.onlostpointercapture=()=>{drag=null};
 $('posAuto').onclick=()=>scan();
 $('posRescan').onclick=()=>scan(proposed);
 dialog.addEventListener('cancel',e=>{
   if(adjust||editingCell){e.preventDefault();adjust=false;editingCell=null;paint()}
 });
})();
