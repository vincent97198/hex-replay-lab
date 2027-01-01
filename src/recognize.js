// MetaTFT two-board reader. Takes an image plus the board's local portrait
// and equipment library. No reference lineup, OCR service or network calls.
(function(root){
'use strict';
const WIDTH=798,HEIGHT=920,PITCH=96.8,ROW=[134,217.9,301.6,385.3,501,584.9,668.6,752.3];
const grid=Array.from({length:56},(_,i)=>{
  const c=i%7,r=Math.floor(i/7);
  return {c,r,x:90.25+PITCH*(c+.5*(r%2)),y:ROW[r]};
});
const costs=[[181,181,181],[20,207,17],[14,42,227],[194,17,207],[184,163,28]];
const sq=x=>x*x;
function rgba(image){
  if(image?.data&&image.width>0&&image.height>0&&image.data.length===image.width*image.height*4)return image;
  const width=image?.naturalWidth||image?.width,height=image?.naturalHeight||image?.height;
  if(!(width&&height)||typeof document==='undefined')throw Error('圖片尚未解碼或缺少 RGBA 像素');
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,width,height);
  return ctx.getImageData(0,0,width,height);
}
// All geometric coordinates use pixel edges, i.e. the centre of pixel 0 is .5.
function sample(img,x,y,out,k,back=0){
  const {width:w,height:h,data:d}=img;
  x-=.5;y-=.5;
  if(x<0||x>w-1||y<0||y>h-1){out[k]=out[k+1]=out[k+2]=back;return}
  const a=x|0,b=y|0,i=(a+b*w)*4,j=a<w-1?i+4:i,m=b<h-1?4*w:0;
  const dx=x-a,dy=y-b,tl=(1-dx)*(1-dy),tr=dx*(1-dy),bl=(1-dx)*dy,br=dx*dy;
  const alpha=(tl*d[i+3]+tr*d[j+3]+bl*d[i+m+3]+br*d[j+m+3])/255;
  for(let c=0;c<3;c++)out[k+c]=alpha*(tl*d[i+c]+tr*d[j+c]+bl*d[i+m+c]+br*d[j+m+c])+back*(1-alpha);
}
// Empty hexagons give many independent landmarks, even on a 10v10 board.
// Work at bounded resolution so a large desktop capture does not allocate a
// flood-fill queue at the original resolution.
function landmarks(img){
  const step=Math.max(1,Math.ceil(Math.max(img.width,img.height)/1700));
  const w=Math.floor(img.width/step),h=Math.floor(img.height/step),flags=new Uint8Array(w*h),q=new Int32Array(w*h);
  const d=img.data,dots=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const k=(x*step+(y*step)*img.width)*4;
    if(d[k]>=30&&d[k]<=39&&d[k+1]>=31&&d[k+1]<=40&&d[k+2]>=32&&d[k+2]<=42&&d[k+3]>180)
      flags[x+y*w]=1;
  }
  for(let k=0;k<w*h;k++)if(flags[k]){
    let x1=w,y1=h,x2=0,y2=0,a=0,b=0;
    q[b++]=k;flags[k]=0;
    while(a<b){
      const i=q[a++],x=i%w,y=(i/w)|0;
      x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
      if(x&&flags[i-1]){q[b++]=i-1;flags[i-1]=0}
      if(x<w-1&&flags[i+1]){q[b++]=i+1;flags[i+1]=0}
      if(flags[i-w]){q[b++]=i-w;flags[i-w]=0}
      if(flags[i+w]){q[b++]=i+w;flags[i+w]=0}
    }
    const width=x2-x1+1,height=y2-y1+1,fill=b/(width*height);
    if(width>=15&&height>=16&&width/height>.76&&width/height<.99&&fill>.61&&fill<.83)
      dots.push({x:(x1+x2)*step/2+.5,y:(y1+y2)*step/2+.5,s:step*(width/85.5+height/98.5)/2});
  }
  return dots;
}
// Lossy compression can break empty tiles into small islands. In that case
// pair the coloured vertical borders of occupied hexes instead.
function colored(img){
 const step=Math.max(1,Math.ceil(Math.max(img.width,img.height)/1700));
 const w=Math.floor(img.width/step),h=Math.floor(img.height/step),d=img.data;
 const runs=[];
 function tint(k){
   const r=d[k],g=d[k+1],b=d[k+2];
   if(g>145&&Math.max(r,b)<78)return 2;
   if(b>170&&r<70&&g<106)return 3;
   if(Math.min(r,b)>145&&g<73)return 4;
   if(r>128&&r<235&&g>105&&g<213&&b<78&&r-g<44)return 5;
   if(r>148&&r<205&&Math.max(Math.abs(r-g),Math.abs(g-b))<13)return 1;
   return 0;
 }
 for(let x=0;x<w;x++){
    if(runs.length>7000)return [];
    let start=0,cost=0;
    for(let y=0;y<=h;y++){
        let z=y===h?0:tint(4*step*(x+y*img.width));
        if(z!==cost){
           if(cost&&y-start>=10&&y-start<Math.min(h,w)*.17)runs.push({x:x+.5,y:(y+start)/2,len:y-start,cost});
           start=y;cost=z;
        }
    }
 }
 const dots=[];
 for(let i=0;i<runs.length;i++){
   if(dots.length>350)return [];
   const a=runs[i];
   for(let j=i+1;j<runs.length;j++){
     const b=runs[j],dx=b.x-a.x;
     if(dx>a.len*2.3)break;
     if(a.cost!==b.cost||dx<a.len*1.37||dx<b.len*1.37||dx>b.len*2.3||Math.abs(a.y-b.y)>dx*.048)continue;
     const x=(a.x+b.x)/2,y=(a.y+b.y)/2,s=dx/88;
     let t=dots.find(r=>Math.abs(r.x-x)<dx*.08&&Math.abs(r.y-y)<dx*.08);
     if(!t)dots.push({x,y,s,n:1});else {t.x+=(x-t.x)/(++t.n);t.y+=(y-t.y)/t.n;t.s+=(s-t.s)/t.n}
   }
 }
 return dots.filter(x=>x.n>=2).map(q=>({x:q.x*step,y:q.y*step,s:q.s*step}));
}
function nearest(x,y){
  const r=y<443?Math.round((y-134)/83.75):4+Math.round((y-501)/83.75);
  const c=Math.round((x-90.25)/PITCH-.5*(r%2));
  return r>=0&&r<=7&&c>=0&&c<=6?grid[7*r+c]:null;
}
function align(dots){
  if(dots.length<4)return null;
  let group=[];
  for(const p of dots){
    const nearby=dots.filter(q=>Math.abs(p.s-q.s)<p.s*.09);
    if(nearby.length>group.length)group=nearby;
  }
  if(group.length<4)return null;
  group=group.slice(0,96);
  let s=group.reduce((t,p)=>t+p.s,0)/group.length,x=0,y=0,best=-1;
  // Vote for the translation. The wider gap between rows four and five
  // disambiguates the two teams without looking at any champion identity.
  for(const p of group)for(const g of grid){
    const dx=p.x-s*g.x,dy=p.y-s*g.y;
    let score=0;
    for(const q of group){
      const xx=(q.x-dx)/s,yy=(q.y-dy)/s,v=nearest(xx,yy);
      if(v)score+=Math.max(0,1-(sq(v.x-xx)+sq(v.y-yy))/800);
    }
    if(score>best){best=score;x=dx;y=dy}
  }
  let count=0;
  for(let i=0;i<3;i++){
    let u=0,v=0,a=0,b=0,uv=0,ab=0;
    count=0;
    for(const p of group){
      const dx=(p.x-x)/s,dy=(p.y-y)/s,g=nearest(dx,dy);
      if(!g||sq(g.x-dx)+sq(g.y-dy)>sq([26,11,5][i]))continue;
      u+=g.x;v+=g.y;a+=p.x;b+=p.y;uv+=sq(g.x)+sq(g.y);ab+=g.x*p.x+g.y*p.y;count++;
    }
    if(count<4)return null;
    s=(ab*count-u*a-v*b)/(uv*count-u*u-v*v);
    if(!(s>.12&&s<50))return null;
    x=(a-s*u)/count;y=(b-s*v)/count;
  }
  return {x,y,w:WIDTH*s,h:HEIGHT*s,count};
}
function locate(source){
  const img=rgba(source),auto=align(landmarks(img));
  if(auto&&auto.count>=6)return auto;
  const frames=align(colored(img));
  if(frames&&frames.count>=6)return frames;
  const s=Math.min(img.width/WIDTH,img.height/HEIGHT);
  return {x:(img.width-WIDTH*s)/2,y:(img.height-HEIGHT*s)/2,w:WIDTH*s,h:HEIGHT*s,count:0};
}
const facePoints=[],itemPoints=[];
// The lower face is generally obscured by a translated champion name.
for(let y=-22;y<=-6;y+=4)for(let x=-34;x<=34;x+=4)facePoints.push([x,y]);
for(const x of [-37,37])for(let y=-15;y<=13;y+=4)facePoints.push([x,y]);
for(let y=-9;y<=9;y+=2)for(let x=-9;x<=9;x+=2)itemPoints.push([x,y]);
function vector(img,x,y,points,sx,sy){
  const result=new Float32Array(3*points.length);
  for(let i=0;i<points.length;i++)sample(img,x+sx*points[i][0],y+sy*points[i][1],result,3*i);
  return result;
}
function model(img,points,size,slayer){
  const out=new Float32Array(3*points.length),temp=new Float32Array(3);
  const n=points===itemPoints?4:2;
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i];
    for(let a=0;a<n;a++)for(let b=0;b<n;b++){
      const ix=img.width*(.5+(x+(a+.5)/n-.5)/size),iy=img.height*(.5+(y+(b+.5)/n-.5)/size);
      sample(img,ix,iy,temp,0,30);
      // A monochrome trait glyph is used when a full emblem portrait is
      // unavailable. Weight its silhouette against a muted red emblem field.
      if(slayer&&img.data[3]===0){
        const alpha=img.data[4*((iy|0)*img.width+(ix|0))+3]/255;
        const ink=255*Math.min(1,Math.max(.25,.75-y*.07));
        for(let k=0;k<3;k++)temp[k]=(k===0?90:30)*(1-alpha)+ink*alpha;
      }
      for(let k=0;k<3;k++)out[3*i+k]+=temp[k]/(n*n);
    }
  }
  return out;
}
const stored=new WeakMap();
const alternateForms={SeraphineRisingStar:2,SeraphineSuperstar:3};
// The normal and Radiant PNGs sometimes depict the same art at different
// source resolutions. Match the item family first. Resolve the variant only
// from a distinctive frame or a clear raster match, never a tiny score lead
// produced by blur. Raster templates handle nearest-neighbour thumbnails.
function raster(img,size){
  const v=new Float32Array(itemPoints.length*3);
  let j=0;
  for(const [x,y] of itemPoints){
    const i=4*(Math.floor((.5+y/size)*img.height)*img.width+Math.floor((.5+x/size)*img.width));
    const alpha=img.data[i+3]/255;
    for(let c=0;c<3;c++)v[j++]=img.data[i+c]*alpha+30*(1-alpha);
  }
  return v;
}
function library(images,pool,catalog){
  const prev=stored.get(images);
  const get=key=>typeof images.get==='function'?images.get(key):images[key];
  const variants=pool.SeraphineIndie?Object.keys(alternateForms).filter(k=>get(k)):[];
  const keys=[...Object.keys(pool),...variants,...Object.keys(catalog)];
  if(prev&&!prev.missing.length&&prev.pool===pool&&prev.catalog===catalog&&prev.size===keys.length&&
     keys.every(k=>prev.refs[k]===get(k)&&prev.srcs[k]===get(k)?.src))return prev;
  const lib={pool,catalog,refs:{},srcs:{},size:keys.length,faces:[],items:[],families:new Map(),missing:[]};
  for(const key of keys){
    const profile=alternateForms[key]?pool.SeraphineIndie:pool[key],face=!!profile,src=get(key);
    lib.refs[key]=src;lib.srcs[key]=src?.src;
    // UI-only SVG symbols are not the game thumbnails. Never use their
    // pixels for recognition or count them as failed PNG downloads.
    if(/^data:image\/svg\+xml/i.test(src?.src||''))continue;
    if(!src||src.complete===false||src.naturalWidth===0){lib.missing.push(key);continue}
    const img=rgba(src),sizes=face?[102,96,109]:[23,25];
    const ref={key,cost:profile?.tier??profile?.cost,img,
      vecs:sizes.map(size=>model(img,face?facePoints:itemPoints,size,key==='殺戮者徽章'))};
    if(!face){
      ref.family=catalog[key].key||key;
      const pair=lib.families.get(ref.family)||{};
      pair[catalog[key].category==='光明'?'radiant':'normal']=ref;
      lib.families.set(ref.family,pair);
    }
    (face?lib.faces:lib.items).push(ref);
  }
  for(const pair of lib.families.values())if(pair.normal&&pair.radiant)
    for(const ref of [pair.normal,pair.radiant])ref.sharp=[21,22,23,24,25].map(s=>raster(ref.img,s));
  stored.set(images,lib);return lib;
}
function compare(a,b){
  let error=0;
  for(let i=0;i<a.length;i++)error+=Math.min(102,Math.abs(a[i]-b[i]));
  return error/a.length;
}
function rank(refs,vectors,cost){
  let best=Infinity,next=Infinity,hit=null,offset=0;
  // First score the centred view. Only the closest candidates need every
  // alignment and scale. This keeps the browser's main thread responsive.
  const central=vectors[vectors.length>>1];
  const shortlist=refs.map(ref=>({ref,d:compare(ref.vecs[0],central)+(cost&&ref.cost!==cost?7:0)}))
    .sort((a,b)=>a.d-b.d).slice(0,9);
  for(const {ref} of shortlist){
    let score=Infinity,idx=0;
    for(const pattern of ref.vecs)for(let j=0;j<vectors.length;j++){
      const distance=compare(pattern,vectors[j]);
      if(distance<score){score=distance;idx=j}
    }
    if(cost&&ref.cost!==cost)score+=7;
    const same=ref.family&&ref.family===hit?.family;
    if(score<best){if(!same)next=best;best=score;hit=ref;offset=idx}
    else if(!same&&score<next)next=score;
  }
  return {key:hit?.key,hit,best,margin:next-best,offset};
}
function variant(img,x,y,sx,sy,pair){
  let gold=0;
  const q=[0,0,0];
  for(let t=-9;t<=9;t+=3)for(const d of [-11.5,11.5])for(const [i,j] of [[t,d],[d,t]]){
    sample(img,x+i*sx,y+j*sy,q,0);
    if(q[0]>155&&q[1]>105&&q[0]>q[1]*1.04&&q[1]>q[2]*1.35)gold++;
  }
  if(gold>=18)return pair.radiant.key;
  let normal=Infinity,radiant=Infinity;
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
    const v=vector(img,Math.floor(x)+.5+dx,Math.floor(y)+.5+dy,itemPoints,sx,sy);
    for(const p of pair.normal.sharp)normal=Math.min(normal,compare(p,v));
    for(const p of pair.radiant.sharp)radiant=Math.min(radiant,compare(p,v));
  }
  return radiant<5&&radiant+1<normal?pair.radiant.key:pair.normal.key;
}
function uncovered(img,x,y,sx,sy,portrait){
  // If the bottom still matches the portrait there is no item to infer. A
  // strong discrepancy without an icon match is reported for manual review.
  const q=[0,0,0],r=[0,0,0],f=portrait.width/102;
  let delta=0,n=0;
  for(let i=-9;i<=9;i+=2)for(let j=21;j<=38;j+=2){
    sample(img,x+i*sx,y+j*sy,q,0);
    sample(portrait,portrait.width/2+f*(i+2.5),portrait.height/2+f*(j+.5),r,0,30);
    delta+=compare(q,r);n++;
  }
  return delta/n;
}
function border(at){
  const votes=[0,0,0,0,0];
  for(const x of [-43.5,43.5])for(let y=-18;y<=16;y+=4){
    const color=at(x,y);
    for(let i=0;i<costs.length;i++)if(compare(color,costs[i])<32)votes[i]++;
  }
  const n=Math.max(...votes);
  return n>=8?votes.indexOf(n)+1:0;
}
function stars(at){
  function mark(x,gold=false){
    let score=0;
    for(const dx of [-2.5,0,2.5])for(const dy of [-1,0,1.5]){
      const q=at(x+dx,-35.7+dy);
      const diff=compare(q,gold?[255,215,0]:[192,192,192]);
      score+=Math.max(0,1-diff/82);
    }
    return score/9;
  }
  const scores=[mark(0),(mark(-9)+mark(9))/2,(mark(-18,true)+mark(0,true)+mark(18,true))/3];
  const high=Math.max(...scores),star=scores.indexOf(high)+1;
  return {star,score:high,margin:high-scores.sort((a,b)=>b-a)[1]};
}
function identify(img,x,y,sx,sy,lib,debug){
  const at=(dx,dy)=>{const c=[0,0,0];sample(img,x+dx*sx,y+dy*sy,c,0);return c};
  const cost=border(at);
  let bright=0,low=255,high=0;
  for(let dy=-21;dy<=15;dy+=6)for(let dx=-30;dx<=30;dx+=6){
    const [r,g,b]=at(dx,dy),v=(r+g+b)/3;
    if(Math.max(r,g,b)>74)bright++;
    low=Math.min(low,v);high=Math.max(high,v);
  }
  if(!cost&&bright<8)return null;
  if(high-low<12&&stars(at).margin<.08)return null;
  const vectors=[];
  for(const dy of [-1.5,0,1.5])for(const dx of [-3,-1.5,0])
    vectors.push(vector(img,x+dx*sx,y+dy*sy,facePoints,sx,sy));
  const face=rank(lib.faces,vectors,cost),mark=stars(at),issues=[];
  const en=(face.best<27&&face.margin>4||face.best<35&&face.margin>12&&cost===face.hit?.cost)?face.key:null;
  if(!cost&&!en&&(mark.score<.45||mark.margin<.09))return null;
  if(!en)issues.push('無法確認英雄，請手動選擇');
  if(mark.score<.46||mark.margin<.13)issues.push('星級不清，請核對');
  const matches=[];
  const bottom=en?uncovered(img,x,y,sx,sy,face.hit.img):null;
  if(bottom!==null&&bottom<13&&face.best<20){
    if(debug)debug({face,mark,matches,cost,bottom});
    return {en,star:mark.star,items:[],issues};
  }
  for(const shift of [-25,-12.5,0,12.5,25]){
    const tiles=[];
    for(const dy of [-.75,0,.75])for(const dx of [-.75,0,.75])
      tiles.push(vector(img,x+(shift+dx)*sx,y+(30+dy)*sy,itemPoints,sx,sy));
    const m=rank(lib.items,tiles,0);
    const pair=lib.families.get(m.hit?.family);
    if(pair?.radiant&&pair.normal&&m.best<31)
      m.key=variant(img,x+shift*sx,y+30*sy,sx,sy,pair);
    matches.push({key:m.key,best:m.best,margin:m.margin,shift});
  }
  const score=g=>g.best<24&&g.margin>4||g.best<31&&g.margin>9?33-g.best:0;
  const odd=[matches[0],matches[2],matches[4]],even=[matches[1],matches[3]];
  const group=odd.reduce((n,m)=>n+score(m),0)>=score(even[0])+score(even[1])?odd:even;
  const items=group.filter(score).map(g=>g.key);
  if(group===even&&items.length===1||group===odd&&items.length>0&&items.length<3&&(score(odd[0])||score(odd[2]))||
    !items.length&&bottom>33&&face.best<21)
    issues.push('有裝備圖示無法確認，請核對');
  if(debug)debug({face,mark,matches,cost,bottom});
  return {en:en??null,star:mark.star,items,issues};
}
function scan(image,images,pool,catalog,rect,debug){
  const img=rgba(image),auto=rect||locate(img),{x,y,w,h}=auto;
  if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)throw Error('請重新框選兩隊棋盤範圍');
  const warnings=[],rows=[],teams=[{},{}],lib=library(images,pool,catalog),sx=w/WIDTH,sy=h/HEIGHT;
  if(lib.missing.length)warnings.push('有 '+lib.missing.length+' 張縮圖尚未載入，部分內容可能無法辨識。');
  if(!rect&&!auto.count)warnings.push('未找到足夠的六角格，請核對裁切範圍。');
  if(Math.min(sx,sy)<.55)warnings.push('圖片解析度較低，請核對裝備與星級。');
  if(x+44*sx<0||y+81*sy<0||x+765*sx>img.width||y+805*sy>img.height)
    warnings.push('部分棋盤超出圖片範圍，可能有棋子未讀取。');
  for(const cell of grid){
    const px=x+cell.x*sx,py=y+cell.y*sy;
    if(px<0||py<0||px>=img.width||py>=img.height)continue;
    const value=identify(img,px,py,sx,sy,lib,debug?data=>debug({...data,cell}):null);
    if(!value)continue;
    const team=+(cell.r>=4),form=alternateForms[value.en];
    if(form){
      // Copies share the team transformation. Keep the highest observed
      // upgrade even if several copies were recognized in a different order.
      teams[team].seraphineForm=Math.max(teams[team].seraphineForm||1,form);
      value.en='SeraphineIndie';
    }
    rows.push({c:cell.c,r:cell.r,team,...value});
  }
  if(!rows.length)warnings.push('沒有找到上場棋子，請框選完整的雙方棋盤。');
  return {rows,teams,warnings,rect:{x,y,w,h}};
}
const api={scan,locate};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.Recognize=api;
})(globalThis);
