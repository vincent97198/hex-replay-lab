// Static opening inventory only. The editor deliberately has no economy or level cap.
(function(root){
'use strict';
const entries=[
 ['暴風之劍','BFSword',{adFactor:.10}],['鎖子甲','ChainVest',{armor:20}],
 ['巨人腰帶','GiantsBelt',{hp:150}],['巨型魔棒','NeedlesslyLargeRod',{ap:.1}],
 ['負極斗篷','NegatronCloak',{mr:20}],['反曲弓','RecurveBow',{speedFactor:.10}],
 ['格鬥手套','SparringGloves',{critChance:.20}],['女神之淚','TearOfTheGoddess',{manaRegen:1}],
 ['平底鍋','FryingPan',{}],['鍋鏟','Spatula',{}]
];
function register(add){
 for(const [name,id,stats] of entries)add(name,'part'+id,'散件','DA_Component_'+id,stats,
   Object.keys(stats).length?'僅套用散件屬性。':'合成素材，無戰鬥屬性。');
 for(const [name,id] of [['聯盟棋手披風','Cape'],['棋手皇冠','Crown'],['棋手之盾','Shield']])
   add(name,'tactician'+id,'棋手','DA_Tacticians'+id,{},'隊伍人數上限 +1。此棋盤不限制人口，不計金錢效果。');
}
if(typeof module==='object')module.exports={register};else root.Components={register};
})(globalThis);
