// Portable opening positions. No art, runtime battle state, roster defaults,
// browser storage, network calls, or catalog indices in the interchange format.
(function(root){
'use strict';
const Loadout=typeof module==='object'?require('./loadout'):root.Loadout;
const {catalog}=typeof module==='object'?require('./equipment'):root.Equipment;
const prefix='TFT19:';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const norm=s=>s.normalize('NFKC').replace(/\uFE0F/g,'').trim();
const fold=s=>norm(s).toLowerCase().replace(/[\s'’‘._\-·/]+/g,'');
const cell=u=>String.fromCharCode(65+u.c)+(u.r+1);
const heroes=new Map(),items=new Map();
const itemCode=p=>p.category==='光明'?'r_'+p.key:p.key;
const RiotData=typeof module==='object'?require('./riot-data'):root.RiotData;
const byChampionId=new Map(),byItemId=new Map(),championIds=new Map(),itemIds=new Map();
const bareAkali=['Akali','阿卡莉','阿卡丽','アカリ','아칼리'];
const ambiguous=new Set(bareAkali.map(fold));
const localized=typeof module==='object'?require('./locale-data.cjs')():null;
const namesFor=name=>localized?.[name]||root.SiteLocale?.aliases(name)||[];
function aliases(map,key,names){
  for(const name of names)if(name)map.set(fold(name),key);
}
for(const [en,p] of Object.entries(Loadout.placeable))aliases(heroes,en,[en,p.name,...namesFor(p.name)]);
for(const [name,p] of Object.entries(catalog))aliases(items,name,[name,itemCode(p),p.icon,...namesFor(name)]);
for(const [en,names] of Object.entries({
  TrainingDummy:['Dummy','Training Dummy','Target Dummy','假人','训练假人','ダミー','훈련 봇'],
  Akali_TrueDamage:['Akali TD','TD Akali','True Damage Akali','阿卡莉 True Damage','TD 阿卡莉'],
  AkaliKDA:['KDA Akali','KDA 阿卡莉'],SeraphineIndie:['Seraphine','瑟拉芬'],
  Nunu:['Nunu & Willump','Nunu and Willump'],DrMundo:['Mundo','蒙多'],RenataGlasc:['Renata'],
  BaronNashor:['Baron','巴龍納什'],Jhin:['烬'],Jinx:['金克絲','金克丝'],Vi:['蔚','菲愛','非愛'],Ahri:['阿離'],Yuumi:['貓咪','猫咪'],
  Shyvana:['龍女','龙女'],MissFortune:['MF'],TwistedFate:['TF'],Kaisa:['卡莎'],
  Qiyana:['奇亞娜','奇亚娜'],Kennen:['凱南'],Yasuo:['亞索','亚索'],Vladimir:['吸血鬼']
}))if(own(Loadout.placeable,en))aliases(heroes,en,names);
const extraItems={
  infinity:['IE','無盡'],giant:['GS','巨殺'],plate:['Gargoyle Stoneplate','Gargoyle','石像鬼'],
  visage:['Spirit Visage','振奮'],spark:['Ionic Spark'],sunfire:['Sunfire Cape','日炎'],
  warmog:["Warmog's Armor",'好戰'],dragon:["Dragon's Claw",'龍爪'],bramble:['Bramble Vest','反甲'],
  vow:["Protector's Vow"],steadfast:['Steadfast Heart'],even:['Evenshroud'],slayer:['Slayer Emblem'],
  rageblade:['Guinsoo','鬼索','羊刀'],deathcap:['死帽','大帽'],shojin:['青龍刀'],
  jeweled:['JG','法爆'],gunblade:['科技槍'],justice:['HoJ','正義'],titan:['泰坦'],
  quicksilver:['QSS','水銀'],blue:['藍霸符'],red:['紅霸符'],whisper:['LW','耳語']
};
for(const [name,p] of Object.entries(catalog))aliases(items,name,extraItems[itemCode(p)]||[]);
// The data catalog is optional in legacy browser embeds. In normal builds
// it supplies verified IDs, distinct standard/Radiant keys and five names.
// Labels never replace a roster's internal actor identifier or item key.
const byItemKey=new Map(Object.entries(catalog).map(([n,p])=>[itemCode(p),n]));
for(const label of RiotData?.labels()||[]){
  const {group,key,legacy,names,id}=label;
  if(!/^DA_[a-z0-9_]+$/i.test(id))continue;
  if(group==='champion'&&own(Loadout.placeable,key)){
    byChampionId.set(id,key);championIds.set(key,id);
    aliases(heroes,key,[id,legacy,...names]);
  }else if(group==='item'){
    const name=byItemKey.get(key)??(own(catalog,legacy)?legacy:null);
    if(!name)continue;
    byItemId.set(id,name);itemIds.set(name,id);
    aliases(items,name,[id,legacy,...names]);
  }
}
for(const name of bareAkali){
  for(const [key,variants] of [['AkaliKDA',['K/DA']],['Akali_TrueDamage',['TD','True Damage','真实伤害']]]){
    if(own(Loadout.placeable,key))for(const tag of variants)
      aliases(heroes,key,[name+' '+tag,tag+' '+name,name+' ('+tag+')']);
  }
  heroes.delete(fold(name));
}
items.delete(fold('TFT_Emblem_CHANGEME'));
function fail(i,why){throw Error('第 '+i+' 行，'+why)}
function lookup(map,token,i){
  const key=typeof token==='string'?fold(token):'';
  if(map.has(key))return map.get(key);
  if(map===heroes&&ambiguous.has(key))fail(i,'阿卡莉請指定 TD 或 K/DA');
  const shown=typeof token==='string'?'「'+token.slice(0,60)+'」':'';
  fail(i,(map===heroes?'無法辨識角色':'無法辨識裝備')+shown);
}
function official(map,token,i){
  if(typeof token!=='string'||!map.has(token))fail(i,map===byChampionId?'無法辨識角色 riotId':'無法辨識裝備 itemIds');
  return map.get(token);
}
function champion(o,i,external){
  // A JSON object may include both a legacy label and a Riot ID. In an
  // editable row those IDs are derived fields and may still describe the
  // previous selection. On export always regenerate them from en/items.
  const hasEn=own(o,'en');
  if(!own(o,'riotId')||(!external&&hasEn))return lookup(heroes,hasEn?o.en:o.name,i);
  const en=official(byChampionId,o.riotId,i);
  for(const field of ['en','name']){
    if(!own(o,field))continue;
    const value=o[field];
    // The official base display name is shared by both Akali variants.
    // An explicit ID is sufficient to disambiguate that name.
    if(typeof value==='string'&&ambiguous.has(fold(value))&&['AkaliKDA','Akali_TrueDamage'].includes(en))continue;
    if(lookup(heroes,value,i)!==en)fail(i,'riotId 與角色不符');
  }
  return en;
}
function equipment(o,i,external){
  const legacy=own(o,'items'),ids=own(o,'itemIds')&&(external||!legacy);
  if(legacy&&(!Array.isArray(o.items)||o.items.length>3))fail(i,'items 必須是最多三件裝備的陣列');
  if(ids&&(!Array.isArray(o.itemIds)||o.itemIds.length>3))fail(i,'itemIds 必須是最多三件裝備的陣列');
  const names=legacy?Array.from(o.items,n=>lookup(items,n,i)):[];
  if(!ids)return names;
  const mapped=Array.from(o.itemIds,id=>official(byItemId,id,i));
  if(legacy&&(names.length!==mapped.length||names.some((n,j)=>n!==mapped[j])))
    fail(i,'itemIds 與裝備不符');
  return mapped;
}
function coordinates(token,i){
  const match=typeof token==='string'&&/^([A-G])([1-8])$/i.exec(norm(token));
  if(!match)fail(i,'座標應為 A1 至 G8，例如 D5');
  return {c:match[1].toUpperCase().charCodeAt(0)-65,r:+match[2]-1};
}
const teamKeys=['spotlight','rising','seraphineForm','idol','cloneCells','voidCells'];
const multiple=key=>key==='cloneCells'||key==='voidCells';
const formatSetting=(key,value)=>multiple(key)?value.map(p=>p?cell(p):'-').join('+'):
  key==='spotlight'||key==='idol'?cell(value):value;
function checkRecord(o,line,fields){
  if(!o||typeof o!=='object'||Array.isArray(o))fail(line,'設定必須是物件');
  const proto=Object.getPrototypeOf(o);
  if(proto!==null&&Object.getPrototypeOf(proto)!==null)fail(line,'設定包含不允許的欄位');
  for(const k of Object.keys(o)){
    if(k==='constructor'||k==='prototype'||k==='__proto__'||fields&&!fields.includes(k))
      fail(line,'設定包含不允許的欄位');
  }
}
// Preserve legacy spotlight fields for old codes. The engine always applies
// the fixed corner. Never spread an imported object into team settings.
function options(raw,project=false,lines=[]){
  if(!Array.isArray(raw)||raw.length!==2)fail(1,'teams 必須包含上下兩隊的設定');
  return [0,1].map(k=>{
    const source=raw[k],line=lines[k]||1,out={};
    checkRecord(source,line,project?null:teamKeys);
    const used=new Set();
    function summon(p){
      checkRecord(p,line,['r','c']);
      const {c,r}=p;
      if(!own(p,'r')||!own(p,'c')||!Number.isInteger(r)||!Number.isInteger(c)||
        c<0||c>6||Math.floor(r/4)!==k)fail(line,'召喚物必須位於己方半場');
      const id=r*7+c;
      if(used.has(id))fail(line,'召喚物位置重複');
      used.add(id);
      return {c,r};
    }
    for(const key of teamKeys){
      if(!own(source,key)||source[key]===undefined)continue;
      const value=source[key];
      if(key==='spotlight'){
        checkRecord(value,line,['r','c']);
        const {r,c}=value;
        if(!own(value,'r')||!own(value,'c')||!Number.isInteger(r)||!Number.isInteger(c)||
           c<0||c>6||Math.floor(r/4)!==k)fail(line,'聚光燈必須位於己方半場');
        out.spotlight={r,c};
      }else if(key==='idol')out.idol=summon(value);
      else if(multiple(key)){
        const max=key==='cloneCells'?2:28;
        if(!Array.isArray(value)||!value.length||value.length>max)fail(line,'召喚物位置格式錯誤');
        out[key]=Array.from(value,p=>p===null?null:summon(p));
      }else if(key==='rising'){
        if(!Number.isSafeInteger(value)||value<0)fail(line,'累計三星數必須是非負整數');
        out.rising=value;
      }else{
        if(![1,2,3].includes(value))fail(line,'瑟菈紛形態必須為 1、2 或 3');
        out.seraphineForm=value;
      }
    }
    return out;
  });
}
function checkCells(rows,teams){
  if(!teams)return;
  const occupied=new Set(rows.map(cell));
  for(const team of teams)for(const p of [team.idol,...(team.cloneCells||[]),...(team.voidCells||[])])
    if(p&&occupied.has(cell(p)))fail(1,'召喚物與棋子重疊');
}
function attach(data,teams){
  checkCells(data.rows,teams);
  if(teams?.some(t=>Object.keys(t).length))data.teams=teams;
  return data;
}
function readTeam(line,i,teams,seen){
  const [head,...fields]=norm(line).split(':');
  if(!/^@[01]$/.test(head)||!fields.length)fail(i,'隊伍設定格式錯誤');
  const k=+head[1];
  if(seen.has(k))fail(i,'隊伍設定重複');
  seen.add(k);
  for(const field of fields){
    const match=/^(spotlight|rising|seraphineForm|idol|cloneCells|voidCells)=([^=]+)$/.exec(field);
    if(!match)fail(i,'設定包含不允許的欄位');
    const [,key,value]=match;
    if(own(teams[k],key))fail(i,'隊伍設定重複');
    if(key==='spotlight'||key==='idol')teams[k][key]=coordinates(value,i);
    else if(multiple(key)){
      if(value.length>83)fail(i,'召喚物位置格式錯誤');
      teams[k][key]=value.split('+').map(s=>s==='-'?null:coordinates(s,i));
    }
    else{
      if(!/^[0-9]{1,16}$/.test(value))fail(i,'隊伍設定格式錯誤');
      teams[k][key]=Number(value);
    }
  }
}
// All import paths, including JSON and the encoder, share validation. Only
// canonical opening fields are passed on; arbitrary derived stats are ignored.
function collect(entries,external=false){
  const rows=[],bench=[],warnings=[],occupied=new Map();
  for(const {line:i,unit:o,reserve} of entries){
    if(!o||typeof o!=='object'||Array.isArray(o))fail(i,'棋子資料必須是物件');
    checkRecord(o,i);
    const {c,r}=own(o,'cell')?coordinates(o.cell,i):o;
    if(!Number.isInteger(c)||!Number.isInteger(r)||c<0||c>6||r<0||r>7)
      fail(i,'座標超出棋盤，欄 c 為 0–6，列 r 為 0–7');
    if((own(o,'c')&&o.c!==c)||(own(o,'r')&&o.r!==r))fail(i,'格號和列欄座標互相矛盾');
    const team=r<4?0:1;
    if(own(o,'team')&&![0,1].includes(o.team))fail(i,'隊伍 team 必須是 0 或 1');
    if(own(o,'team')&&o.team!==team)fail(i,'隊伍與 '+cell({c,r})+' 所在半場不符');
    const en=champion(o,i,external);
    const star=own(o,'star')?o.star:own(o,'stars')?o.stars:1;
    if(own(o,'stars')&&o.stars!==star)fail(i,'星級欄位互相矛盾');
    if(!Number.isInteger(star)||star<1||star>3)fail(i,'星級必須是 1 至 3 的整數');
    if(star>Loadout.cap(en))fail(i,Loadout.placeable[en].name+'為四費以上角色，最多二星');
    const gear=equipment(o,i,external);
    if(own(o,'bias')&&typeof o.bias!=='boolean')fail(i,'主推 bias 必須是布林值');
    const err=Loadout.reason(en,gear);
    if(err)fail(i,err);
    const u=Loadout.row({en,c,r,team,star,items:gear,bias:o.bias});
    if(o.bias&&!u.bias)fail(i,'主推僅適用於心鋼之聲成員');
    if(own(o,'oldIndex')){
      if(!reserve||!Number.isInteger(o.oldIndex)||o.oldIndex<0||o.oldIndex>=56)
        fail(i,'只有備戰棋子可指定原索引 0–55');
      u.oldIndex=o.oldIndex;
    }
    if(reserve){bench.push(u);continue}
    const pos=cell(u);
    if(occupied.has(pos))fail(i,pos+' 重複放置，已在第 '+occupied.get(pos)+' 行使用');
    occupied.set(pos,i);rows.push(u);
  }
  // Preserve insertion order across both teams. The absolute actor index
  // participates in target and critical-hit draws, even after a team switch.
  return {rows,bench,warnings};
}
function fromArrays(rows,bench,lines={},external=false){
  if(!Array.isArray(rows)||!Array.isArray(bench))fail(1,'rows 與 bench 必須是陣列');
  if(rows.length>56||bench.length>56)fail(1,'每份站位最多 56 格');
  const entries=[];
  for(const [key,list] of [['rows',rows],['bench',bench]]){
    for(const [j,unit] of list.entries())
      entries.push({unit,reserve:key==='bench',line:lines[key]?.[j]??entries.length+1});
  }
  return collect(entries,external);
}
const heroCode=u=>championIds.get(u.en)??u.riotId??u.en;
const gearCodes=u=>u.items.map((name,i)=>itemIds.get(name)??u.itemIds?.[i]??itemCode(catalog[name]));
function portableJson(rows,bench=[],teams){
  const data=fromArrays(rows,bench);
  const portable=unit=>{
    const {en,c,r,team,star,bias,items}=unit;
    const out={en,team,c,r,star,items,bias};
    const id=heroCode(unit),ids=gearCodes(unit);
    if(byChampionId.has(id))out.riotId=id;
    if(ids.every(id=>byItemId.has(id)))out.itemIds=ids;
    if(own(unit,'oldIndex'))out.oldIndex=unit.oldIndex;
    return out;
  };
  return JSON.stringify(attach({rows:data.rows.map(portable),bench:data.bench.map(portable)},
    teams===undefined?undefined:options(teams,true)));
}
function serialize(rows,bench,compact,teams){
  const data=fromArrays(rows,bench);
  function print(u,reserve){
    const start=(reserve?(compact?'~':'備戰 '):'')+cell(u);
    const parts=[start,compact?heroCode(u):u.name,compact?u.star:u.star+'星'];
    if(u.items.length)parts.push(compact?gearCodes(u).join('+'):u.items.join('、'));
    if(u.bias)parts.push(compact?'!':'主推');
    if(reserve&&own(u,'oldIndex'))parts.push('@'+u.oldIndex);
    return parts.join(compact?':':' ');
  }
  const records=[...data.rows.map(u=>print(u,false)),...data.bench.map(u=>print(u,true))];
  if(teams!==undefined){
    const safe=options(teams,true);
    checkCells(data.rows,safe);
    if(!records.length&&safe.some(t=>Object.keys(t).length))records.push('[]');
    for(const [k,settings] of safe.entries()){
      const cols=Object.entries(settings).map(([key,v])=>key+'='+formatSetting(key,v));
      if(cols.length)records.push('@'+k+':'+cols.join(':'));
    }
  }
  return (compact?prefix:'')+(records.length?records.join(compact?';':'\n'):'[]');
}
// Find top-level array element lines in an already valid JSON document.
// Strings, item lists and nested profile fields never count as extra rows.
function jsonLines(s){
  const result={rows:[],bench:[],teams:[]},stack=[];
  let line=1,name='';
  for(const match of s.matchAll(/"(?:[^"\\]|\\.)*"|\n|[{}\[\],:]|[^\s{}\[\],:"]+/g)){
    const t=match[0],parent=stack.at(-1);
    if(t==='\n'){line++;continue}
    if(parent?.key){
      if(t===',')parent.next=true;
      else if(t!==']'&&parent.next){result[parent.key].push(line);parent.next=false}
    }
    if(stack.length===1&&parent.type==='{'&&t[0]==='"')name=JSON.parse(t);
    if(t==='{'||t==='['){
      const key=t==='['&&(!stack.length?'rows':stack.length===1&&parent.type==='{'&&
        ['rows','bench','teams'].includes(name)?name:null);
      stack.push({type:t,key,next:true});
    }else if(t==='}'||t===']')stack.pop();
  }
  return result;
}
function json(s){
  let data;
  try{data=JSON.parse(s)}catch(e){
    const at=/position (\d+)/i.exec(e.message);
    const line=/line (\d+)/i.exec(e.message);
    fail(line?+line[1]:s.slice(0,at?+at[1]:s.length).split('\n').length,'JSON 格式錯誤，請檢查雙引號、逗號和括號');
  }
  if(Array.isArray(data))data={rows:data};
  checkRecord(data,1);
  const lines=jsonLines(s);
  return attach(fromArrays(data.rows,own(data,'bench')?data.bench:[],lines,true),
    own(data,'teams')?options(data.teams,false,lines.teams):undefined);
}
function take(tokens,map,i){
  // Longest match handles names containing spaces such as Miss Fortune,
  // K/DA Akali and Hand of Justice. Delimiters remain hard boundaries.
  let key,count=0;
  for(let n=1;n<=Math.min(6,tokens.length);n++){
    if(tokens[n-1]==='|')break;
    const id=fold(tokens.slice(0,n).join(' '));
    if(map.has(id)){key=map.get(id);count=n}
  }
  if(!count)return lookup(map,tokens[0],i);
  tokens.splice(0,count);
  return key;
}
function lineUnit(raw,i){
  let s=norm(raw).replace(/K\s*\/\s*DA/gi,'KDA');
  const reserve=/^(?:~|備戰(?:區)?|备战(?:区)?|bench\b)/i.test(s);
  if(reserve)s=s.replace(/^(?:~|備戰(?:區)?|备战(?:区)?|bench\b)[\s:|,]*/i,'');
  const position=/^([A-Za-z]\d+)/.exec(s);
  const coords=coordinates(position?.[1],i);
  s=s.slice(position[1].length).replace(/^[-\s:|,、;]+/,'')
    .replace(/([a-z\u3400-\u9fff])(?=[\d*★☆⭐])/gi,'$1 ')
    .replace(/(\d)\s*-\s*(stars?)\b/gi,'$1$2')
    .replace(/(\d星|[★☆⭐*]+)(?=[a-z\u3400-\u9fff])/gi,'$1 ')
    .replace(/[,;:|+、/]+/g,' | ').replace(/\s+[-–—]\s+/g,' | ').trim();
  const tokens=s?s.split(/\s+/):[];
  const unit={...coords,en:take(tokens,heroes,i),items:[]};
  while(tokens.length){
    const t=tokens[0];
    if(t==='|'){tokens.shift();continue}
    if(t==='!'||t==='主推'){
      if(unit.bias)fail(i,'主推標記重複');
      unit.bias=true;tokens.shift();continue;
    }
    if(/^@\d+$/.test(t)){
      if(own(unit,'oldIndex'))fail(i,'備戰原索引重複');
      unit.oldIndex=+t.slice(1);tokens.shift();continue;
    }
    const mark=/^(?:[x*★☆⭐])?(\d+|[一二三四五])(?:星|[★☆⭐*]|stars?)?$/i.exec(t);
    if(mark||/^[★☆⭐*]+$/.test(t)){
      if(own(unit,'star'))fail(i,'星級重複，請只指定一次');
      unit.star=mark?(/^\d+$/.test(mark[1])?+mark[1]:' 一二三四五'.indexOf(mark[1])):t.length;
      tokens.shift();
      if(/^(?:星|stars?|[★☆⭐*])$/i.test(tokens[0]||'')&&mark)tokens.shift();
      continue;
    }
    unit.items.push(take(tokens,items,i));
    if(unit.items.length>3)fail(i,'每位角色最多三件裝備');
  }
  return {line:i,unit,reserve};
}
function parse(raw){
  if(typeof raw==='string'&&raw.length>131072)fail(1,'站位文字過長，請限制在 128K 字元內');
  if(typeof raw!=='string'||!raw.trim())fail(1,'請貼上站位碼、JSON 或棋子資料');
  const s=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(/^\s*[\[{]/.test(s))return json(s);
  const code=/^\s*TFT19[:：]/i.test(s);
  const payload=code?s.trim().replace(/^TFT19[:：]/i,''):s;
  if(code&&payload.trim()==='[]')return fromArrays([],[]);
  const lines=payload.split(code?/[;；\n]/:'\n');
  const entries=[],teams=[{},{}],seen=new Set(),teamLines=[];
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    if(code&&line.trim().startsWith('@')){
      readTeam(line,i+1,teams,seen);
      teamLines[+line.trim()[1]]=i+1;
      continue;
    }
    if(code&&i===0&&line.trim()==='[]')continue;
    entries.push(lineUnit(line,i+1));
    if(entries.length>112)fail(i+1,'每份站位最多 56 格');
  }
  if(!entries.length&&!(code&&lines[0].trim()==='[]'))fail(1,'找不到棋子，請檢查站位碼');
  return attach(collect(entries),seen.size?options(teams,false,teamLines):undefined);
}
const PositionCode=Object.freeze({encode:(rows,bench=[],teams=undefined)=>serialize(rows,bench,true,teams),
  text:(rows,bench=[])=>serialize(rows,bench,false),json:portableJson,parse});
if(typeof module==='object'&&module.exports)module.exports=PositionCode;
else root.PositionCode=PositionCode;
})(globalThis);
