'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const ui=require('./item-library'),catalog=require('./equipment').catalog;
const {languages,translate}=require('./i18n');
const card=n=>'<button data-item="'+n+'"></button>';
const render=(tab,q='',group='')=>ui.render(tab,q,card,()=>'',group);
const cards=s=>[...s.matchAll(/data-item="([^"]+)"/g)].map(m=>m[1]);
test('six display tabs partition the 143 equippable items once and leave engine keys intact',()=>{
  a.deepEqual(ui.tabs,['普通','紋章','神器','光明','特性','額外']);
  const names=ui.tabs.map(k=>cards(render(k)));
  a.deepEqual(names.map(x=>x.length),[46,22,32,36,0,7]);
  a.deepEqual(names.flat().sort(),Object.keys(catalog).sort());
  a.deepEqual(names[0].slice(0,36).map(k=>catalog[k].key),names[3].map(k=>catalog[k].key));
  a.equal(catalog['適性神盔'].category,'坦克');
  a.equal(catalog['搖滾徽章'].category,'徽章');
  a.deepEqual([...render('特性').matchAll(/data-tool="([^"]+)"/g)].map(m=>m[1]),['scroll','inst0','bardHorn']);
});
test('normal tab follows the supplied eight groups in visual order, with a direct group filter',()=>{
  const groups=[
    ['坦克','vow steadfast plate bramble visage warmog crownGuard dragon'],
    ['效用','sunfire morello spark even whisper red'],
    ['靈活','gunblade flail rageblade giant thief justice'],
    ['物理攻擊','infinity deathblade kraken'],
    ['魔法攻擊','archangel deathcap void nashor jeweled'],
    ['法力','blue helm shojin'],
    ['鬥士','blood sterak edge quicksilver titan'],
    ['組件','partBFSword partRecurveBow partNeedlesslyLargeRod partTearOfTheGoddess partChainVest partNegatronCloak partGiantsBelt partSpatula partSparringGloves partFryingPan']
  ];
  a.deepEqual(ui.sections.filter(s=>s.tab==='普通').map(s=>s.title),groups.map(g=>g[0]));
  for(const [title,order] of groups){
    const show=tab=>cards(render(tab,'',title)).map(n=>catalog[n].key);
    a.deepEqual(show('普通'),order.split(' '));
    a.deepEqual(show('光明'),title==='組件'?[]:order.split(' '));
  }
});
test('search is global and exact Riot IDs distinguish normal items from radiant items',()=>{
  for(const [name,spec] of Object.entries(catalog))a.deepEqual(cards(render('普通',spec.riotId)),[name],name);
  for(const lang of languages){
    for(const k of ['坦克','效用','靈活','物理攻擊','魔法攻擊','法力','鬥士','組件',...ui.tabs]){
      a.ok(translate(k,lang).trim());
      if(lang==='en'||lang==='ko')a.doesNotMatch(translate(k,lang),/[\u3400-\u9fff]/);
    }
    a.ok(cards(render('神器',translate('光明無盡之刃',lang))).includes('光明無盡之刃'));
  }
  a.equal(render('普通','<img src=x>'),'');
});
