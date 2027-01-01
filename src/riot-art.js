// Load the same small queue on every hosted visit, regardless of a player's
// position. Never send an imported image, text or other user data to a CDN.
(function(root){
'use strict';
const allowed=/^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.\d+\/img\/tft-(champion|item|trait)\/[\w-]+\.png$/;
const sources=new Map();
function picture(key){
  const url=sources.get(key);
  return url?'<img crossorigin="anonymous" referrerpolicy="no-referrer" src="'+url+'" alt="">':'';
}
async function load(rows,cache,makeImage,show){
  const queue=rows.filter(r=>r.url&&!r.bundled&&allowed.test(r.url));
  async function worker(){
    while(queue.length){
      const {key,legacy,group,url}=queue.shift();
      const name=group==='item'?legacy:group==='trait'?'trait_'+key:key;
      if(!Object.hasOwn(cache,name))continue;
      const img=makeImage();
      img.crossOrigin='anonymous';
      img.referrerPolicy='no-referrer';
      img.fetchPriority='low';
      const ok=await new Promise(resolve=>{
        const done=success=>{
          clearTimeout(timer);
          img.onload=img.onerror=null;
          resolve(success);
        };
        const timer=setTimeout(()=>{done(false);img.removeAttribute('src')},12000);
        img.onload=()=>done(img.naturalWidth>0&&img.naturalHeight>0);
        img.onerror=()=>done(false);
        img.src=url;
      });
      if(!ok)continue; // Keep the preloaded local image on network or CORS errors.
      cache[name]=img;
      sources.set(name,url);
      show(name,img);
    }
  }
  await Promise.all(Array.from({length:6},worker));
}
if(typeof module==='object'){module.exports={load,picture};return}
root.RiotArt={picture};
if(!root.RiotData||!/^https?:$/.test(root.location?.protocol)||root.navigator?.onLine===false)return;
// If a cached image is evicted and a later thumbnail fails, reveal its local background.
document.addEventListener('error',e=>{
  const el=e.target;
  if(el?.tagName==='IMG'&&el.parentElement?.classList.contains('thumb')&&allowed.test(el.src))el.remove();
},true);
let queued=false;
load(root.RiotData.labels(),images,()=>new Image(),(key,img)=>{
  for(const node of document.querySelectorAll('.thumb[data-pic="'+CSS.escape(key)+'"]')){
    const copy=img.cloneNode();
    copy.alt='';
    node.replaceChildren(copy);
  }
  if(queued)return;
  queued=true;
  requestAnimationFrame(()=>{queued=false;if(typeof render==='function')render()});
});
})(globalThis);
