// node src/build.cjs
const fs=require('node:fs'), path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const inline=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
const json=name=>inline(JSON.parse(read(name)));
const riot=require('./riot-data');
let html=read('page.html').replace('/*RIOT_VERSION*/',()=>riot.cdnVersion).replace('/*SHOP_CSS*/',()=>read('workshop.css')+'\n'+read('guide.css')+'\n'+read('settings-ui.css')+'\n'+read('transfer.css')+'\n'+read('round.css')+'\n'+read('position.css')+'\n'+read('finder-v12.css')+'\n'+read('random-ui.css')+'\n'+read('odds.css')+'\n'+read('i18n.css')+'\n'+read('stars.css')+'\n'+read('band-controls.css')+'\n'+read('touch-editor.css')+'\n'+read('item-library.css')).replace('<!--POSITION_DIALOG-->',()=>read('position-dialog.html')).replace('<!--FINDER_DIALOG-->',()=>read('finder.html')).replace('<!--RANDOM_SETTINGS-->',()=>read('random-settings.html'));
const core='const RIOT_IDS='+inline(riot.ids)+';\nconst RECOMMENDED='+json('recommended.json')+', CHAMPS='+inline(riot.pool)+', FLIGHTS='+json('flights.json')+', TRACES='+json('traces.json')+';\n'+
  ['overtime','opening','hex','eve','qiyana','smeech','front','team','gear','aim','radiant','components','relics','supports','tankitems','emblems','artifacts','equipment','temporary','loadout','bench','ensembles','synergy','progress','festival','combatants','guests','defenders','special','legends','carries','expansion-tanks','expansion-casts','fight','search','advisor'].map(name=>read(name+'.js')).join('\n;\n');
const data='const TRAIT_INFO='+inline(riot.traits)+', RIOT_DIRECTORY='+inline(riot.snapshot)+';\n'+read('riot-data.js')+'\n;'+read('item-library.js');
const language='const LANGUAGE_DATA='+inline(require('./locale-data.cjs')())+';\n'+read('i18n.js');
for(const [k,body] of Object.entries({CORE:core,DATA:data,LANGUAGE:language,SCAN:read('position-draft.js')+'\n;\n'+read('position-code.js')+'\n;\n'+read('recognize.js'),POSITION_UI:read('import-ui.js'),RANDOM_UI:read('random-ui.js'),ODDS:read('odds.js'),STARS:read('stars.js'),BAND_UI:read('band-controls.js'),UI:read('view.js'),WORKSHOP:read('workshop.js'),EFFECTS:read('effects.js')+'\n;'+read('riot-art.js'),FINDER:read('finder.js'),ARRANGE:read('arrange.js'),DRAG:read('drag.js'),COMPARE:read('compare.js'),TRAY:read('touch-editor.js')+'\n;'+read('tray.js'),TRAIT_PANEL:read('traitpanel.js'),CONFIG:read('settings-ui.js'),ROUND:read('round.js'),TRANSFER:read('transfer.js')})){
  if(!html.includes('/*'+k+'*/'))throw new Error('missing '+k);
  new Function(body);
  html=html.replace('/*'+k+'*/',()=>body);
}
require('./write-site.cjs')(html);
