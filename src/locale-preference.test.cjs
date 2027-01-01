'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {systemLanguage}=require('./i18n.js');
const source=fs.readFileSync(require.resolve('./i18n.js'),'utf8');
const key='hex-replay-locale';
const names={'zh-Hant':'開戰',en:'Fight','zh-Hans':'开战',ja:'開戦',ko:'전투 시작'};

// A browser-shaped global object lets the real script take its DOM path.
// Dispatch handlers synchronously so an exception in one fails that test.
function events(obj){
  const handlers=new Map();
  obj.addEventListener=(name,fn,options)=>{
    if(!handlers.has(name))handlers.set(name,new Map());
    handlers.get(name).set(fn,!!options?.once);
  };
  obj.removeEventListener=(name,fn)=>handlers.get(name)?.delete(fn);
  obj.emit=name=>{
    const e={type:name,target:obj,currentTarget:obj};
    obj['on'+name]?.(e);
    for(const [fn,once] of handlers.get(name)||[]){
      if(once)handlers.get(name).delete(fn);
      fn.call(obj,e);
    }
  };
  return obj;
}
function element(tagName,firstChild=null){
  const attrs=new Map();
  return events({nodeType:1,tagName,firstChild,nextSibling:null,
    hasAttribute:k=>attrs.has(k),getAttribute:k=>attrs.get(k)??null,
    setAttribute(k,v){attrs.set(k,v);if(k==='lang')this.lang=v}
  });
}
function page({nav={languages:['zh-TW']},store=new Map(),blocked=false,loading=false}={}){
  const control=element('SELECT');
  control.id='language';control.value='auto';control.setAttribute('data-keep-language','');
  const label={nodeType:3,nodeValue:names['zh-Hant'],nextSibling:control};
  const document=events({
    readyState:loading?'loading':'complete',documentElement:element('HTML'),body:element('BODY',label),
    getElementById:id=>id==='language'?control:null,title:''
  });
  const storage={
    getItem(k){return store.get(k)??null},
    setItem(k,v){store.set(k,String(v))},
    removeItem(k){store.delete(k)}
  };
  const root=events({document,navigator:nav,LANGUAGE_DATA:{
    '開戰':['Fight','开战','開戦','전투 시작'],
    '陣容編輯與戰鬥模擬 · S19':['Simulator','模拟器','シミュレーター','시뮬레이터']
  },MutationObserver:class{observe(){} disconnect(){}}});
  root.window=root;root.self=root;
  // A disabled storage policy can deny even the localStorage getter.
  Object.defineProperty(root,'localStorage',{get(){
    if(blocked)throw new Error('Storage access denied');
    return storage;
  }});
  vm.runInNewContext(source,root,{filename:'i18n.js'});
  if(loading){
    document.readyState='interactive';
    document.emit('DOMContentLoaded');
  }
  function check(expected,choice='auto'){
    assert.equal(control.value,choice,'selector reflects preference');
    assert.equal(root.SiteLocale.language(),expected,'API exposes the resolved language');
    assert.equal(document.documentElement.lang,expected,'document language');
    assert.equal(root.SiteLocale.translate('開戰'),names[expected],'translation API');
    assert.equal(label.nodeValue,names[expected],'visible text');
  }
  function choose(value){control.value=value;control.emit('change')}
  function change(...languages){
    nav.languages=languages;nav.language=languages[0];root.emit('languagechange');
  }
  return {check,choose,change,store};
}

test('browser preferences are checked in order until the first supported language',()=>{
  for(const [languages,expected] of [
    [['fr-FR','ja-JP','ko-KR'],'ja'],
    [['es','ko','zh-Hant'],'ko'],
    [['en-GB','zh-TW','ja-JP'],'en'],
    [['de-DE','zh-SG','en-US'],'zh-Hans'],
    [['pt-BR','zh-HK','en-CA'],'zh-Hant'],
    [['it-IT','fr-FR'],'en']
  ]){
    const nav={languages:Object.freeze(languages),language:'en-US'};
    assert.equal(systemLanguage(nav),expected);
    page({nav}).check(expected);
  }
});
test('Chinese scripts and regions, English, Japanese and Korean resolve to canonical language IDs',()=>{
  for(const [expected,list] of Object.entries({
    'zh-Hant':['zh-TW','zh-HK','zh-MO','zh-Hant','zh-Hant-TW'],
    'zh-Hans':['zh-CN','zh-SG','zh-Hans','zh-Hans-CN'],
    en:['en','en-US','en-GB'],ja:['ja','ja-JP'],ko:['ko','ko-KR']
  }))for(const locale of list){
    assert.equal(systemLanguage({languages:[locale]}),expected,locale);
    assert.equal(systemLanguage({language:locale}),expected,locale);
  }
});
test('missing or empty preference list uses navigator.language, then English as fallback',()=>{
  for(const [nav,expected] of [[{language:'ko-KR'},'ko'],[{languages:[],language:'ja'},'ja'],
    [{language:'zh-MO'},'zh-Hant'],[{language:'zh-CN'},'zh-Hans'],[{language:'de-DE'},'en'],[{},'en']]){
    assert.equal(systemLanguage(nav),expected);
    const p=page({nav,loading:true});p.check(expected);assert.equal(p.store.has(key),false);
  }
});
test('manual selection persists across initialization and ignores browser changes until auto is restored',()=>{
  const p=page({nav:{languages:['ja-JP']},loading:true});
  p.check('ja');assert.equal(p.store.has(key),false);
  p.choose('ko');p.check('ko','ko');assert.equal(p.store.get(key),'ko');
  p.change('zh-HK');p.check('ko','ko');
  const again=page({nav:{languages:['en-US']},store:p.store});
  again.check('ko','ko');
  again.change('zh-SG');again.check('ko','ko');
  again.choose('auto');again.check('zh-Hans');assert.equal(p.store.has(key),false);
  again.change('fr-FR','zh-TW');again.check('zh-Hant');
  again.change('ja-JP');again.check('ja');
  again.change('fr-FR');again.check('en');
  assert.equal(p.store.has(key),false);
});
test('selecting the current effective language explicitly still locks the preference',()=>{
  const p=page();
  p.check('zh-Hant');p.choose('zh-Hant');p.check('zh-Hant','zh-Hant');
  assert.equal(p.store.get(key),'zh-Hant');
  p.change('ko-KR');p.check('zh-Hant','zh-Hant');
  p.choose('auto');p.check('ko');assert.equal(p.store.has(key),false);
});
test('unavailable localStorage does not prevent automatic detection or a manual session choice',()=>{
  const p=page({blocked:true,loading:true,nav:{languages:['es','zh-Hans']}});
  p.check('zh-Hans');p.choose('en');p.check('en','en');
  p.change('ja-JP');p.check('en','en');
  p.choose('auto');p.check('ja');p.change('ko-KR');p.check('ko');
  assert.equal(p.store.size,0);
});
