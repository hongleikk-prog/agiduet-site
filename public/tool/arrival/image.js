// 图片处理：读图（EXIF 方向矫正）、灰度、对比度拉伸、二值化、找出护照底部两行（MRZ）并摆正。
// 全部在手机本地的 canvas 上完成。
function jpegSof(buf){try{const v=new DataView(buf);if(v.getUint16(0)!==0xFFD8)return null;let o=2;while(o+9<v.byteLength){const m=v.getUint16(o);if((m&0xFF00)!==0xFF00)break;if(m===0xFFDA||m===0xFFD9)break;if(m>=0xFFC0&&m<=0xFFCF&&m!==0xFFC4&&m!==0xFFC8&&m!==0xFFCC)return{h:v.getUint16(o+5),w:v.getUint16(o+7)};o+=2+v.getUint16(o+2)} }catch(e){}return null}
function jpegOrient(buf){try{const v=new DataView(buf);if(v.getUint16(0)!==0xFFD8)return 1;let o=2;while(o+8<v.byteLength){const m=v.getUint16(o);o+=2;if(m===0xFFDA||m===0xFFD9)break;if((m&0xFF00)!==0xFF00)break;const len=v.getUint16(o);if(m===0xFFE1&&len>=8&&v.getUint32(o+2)===0x45786966&&v.getUint16(o+6)===0){const tiff=o+8,le=v.getUint16(tiff)===0x4949;const u16=p=>le?v.getUint16(p,true):v.getUint16(p,false),u32=p=>le?v.getUint32(p,true):v.getUint32(p,false);const ifd=tiff+u32(tiff+4),n=u16(ifd);for(let i=0;i<n;i++){const e=ifd+2+i*12;if(u16(e)===0x0112)return u16(e+8)||1}}o+=len}}catch(e){}return 1}
function orientCanvas(img,w,h,o){const swap=o>=5,c=document.createElement('canvas');c.width=swap?h:w;c.height=swap?w:h;const x=c.getContext('2d');x.imageSmoothingQuality='high';
  const M={2:[-1,0,0,1,w,0],3:[-1,0,0,-1,w,h],4:[1,0,0,-1,0,h],5:[0,1,1,0,0,0],6:[0,1,-1,0,h,0],7:[0,-1,-1,0,h,w],8:[0,-1,1,0,0,w]}[o];
  if(M)x.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);x.drawImage(img,0,0,w,h);x.setTransform(1,0,0,1,0,0);return c}
export async function decodeImg(file){const url=URL.createObjectURL(file);
  const viaImg=await new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=url});
  if(viaImg&&viaImg.naturalWidth)return {el:viaImg,w:viaImg.naturalWidth,h:viaImg.naturalHeight,url};
  URL.revokeObjectURL(url);
  try{const bm=await createImageBitmap(file,{imageOrientation:'from-image'});return {el:bm,w:bm.width,h:bm.height,url:null,bitmap:true}}catch(e){}
  try{const bm=await createImageBitmap(file);return {el:bm,w:bm.width,h:bm.height,url:null,bitmap:true,raw:true}}catch(e){}
  const heic=/hei[cf]/i.test((file.type||'')+(file.name||''));
  throw new Error(heic?'😥 这张是苹果 HEIC 格式照片，当前浏览器打不开。\n办法：在相册打开这张照片 → 截个屏 → 上传截图；或者用 Safari 打开本页再试。':'😥 这张图片打不开，请换一张，或截图后再传。')}
export async function loadImg(file){
  const dec=await decodeImg(file);let el=dec.el,w=dec.w,h=dec.h,url=dec.url;
  try{const buf=await file.arrayBuffer();const ori=jpegOrient(buf),sof=jpegSof(buf);
    const already=sof&&((ori>=5&&w===sof.h&&h===sof.w)||(ori<5&&w===sof.w&&h===sof.h));
    if(ori>1&&!already){const c=orientCanvas(el,w,h,ori);el=c;w=c.width;h=c.height}}catch(e){}
  const sc=Math.min(1,2400/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*sc));c.height=Math.max(1,Math.round(h*sc));
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(el,0,0,c.width,c.height);
  if(!url){const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));url=URL.createObjectURL(b)}
  else if(el!==dec.el||c.width!==w||c.height!==h){/* 已摆正或缩小，预览用原 url 也行 */}
  return {img:c,w:c.width,h:c.height,url}}
export function rotCanvas(src,w,h,deg){const r=document.createElement('canvas');const rad=deg*Math.PI/180;const s=Math.abs(Math.sin(rad)),c=Math.abs(Math.cos(rad));
  r.width=Math.round(w*c+h*s);r.height=Math.round(w*s+h*c);const x=r.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,r.width,r.height);x.imageSmoothingQuality='high';x.translate(r.width/2,r.height/2);x.rotate(rad);x.drawImage(src,-w/2,-h/2);return r}
export function grayOf(cv){const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;const g=new Uint8ClampedArray(cv.width*cv.height);
  for(let i=0,j=0;j<g.length;i+=4,j++)g[j]=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;return {g,w:cv.width,h:cv.height}}
function integ(g,w,h){const I=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++){let r=0;for(let x=0;x<w;x++){r+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+r}}return I}
export function inkMap(g,w,h,rad,k=.85){const I=integ(g,w,h),m=new Uint8Array(w*h);
  for(let y=0;y<h;y++){const y0=Math.max(0,y-rad),y1=Math.min(h,y+rad+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-rad),x1=Math.min(w,x+rad+1);
    const s=I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0];const mean=s/((y1-y0)*(x1-x0));if(g[y*w+x]<mean*k&&g[y*w+x]<200)m[y*w+x]=1}}return m}
function inkPts(g,w,h){const m=inkMap(g,w,h,Math.max(6,Math.round(Math.max(w,h)/40)));const P=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x])P.push(x,y);return P}
function bestAngle(P,w,h,a0,a1,st){let best=0,bv=-1;const off=w+h,L=2*(w+h)+4;const hist=new Float64Array(L);
  for(let a=a0;a<=a1+1e-9;a+=st){const r=a*Math.PI/180,s=Math.sin(r),c=Math.cos(r);hist.fill(0);
    for(let i=0;i<P.length;i+=2)hist[Math.round(-P[i]*s+P[i+1]*c)+off]++;
    let v=0;for(let i=0;i<L;i++)v+=hist[i]*hist[i];if(v>bv){bv=v;best=a}}return best}
export function skewAngle(cv,rng=8,step=1){const sw=480,sh=Math.max(20,Math.round(cv.height*sw/cv.width));const s=document.createElement('canvas');s.width=sw;s.height=sh;s.getContext('2d').drawImage(cv,0,0,sw,sh);
  const g=grayOf(s),pts=inkPts(g.g,sw,sh);if(pts.length<80)return 0;return bestAngle(pts,sw,sh,-rng,rng,step)}
export function findMRZ(src){
  const S=1000/Math.max(src.w,src.h);const sm=document.createElement('canvas');sm.width=Math.round(src.w*S);sm.height=Math.round(src.h*S);
  const sx=sm.getContext('2d');sx.imageSmoothingQuality='high';sx.drawImage(src.img,0,0,sm.width,sm.height);
  const g0=grayOf(sm);const P=inkPts(g0.g,g0.w,g0.h);if(P.length<200)return [];
  let a=bestAngle(P,g0.w,g0.h,-90,88,2);a=bestAngle(P,g0.w,g0.h,a-2,a+2,.5);
  const out=[];
  for(const flip of [0,180]){const ang=-a+flip;
    const r=rotCanvas(sm,sm.width,sm.height,ang);const g=grayOf(r);const W=g.w,H=g.h;const m=inkMap(g.g,W,H,Math.max(6,Math.round(Math.max(W,H)/40)));
    const gap=Math.max(6,Math.round(W/70));
    for(let y=0;y<H;y++){let last=-1;for(let x=0;x<W;x++){if(m[y*W+x]){if(last>=0&&x-last>1&&x-last<=gap)for(let k=last+1;k<x;k++)m[y*W+k]=2;last=x}}}
    const lab=new Int32Array(W*H),par=[0];const f=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i]}return i};
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!m[i])continue;const l=x?lab[i-1]:0,u=y?lab[i-W]:0;
      if(!l&&!u){par.push(par.length);lab[i]=par.length-1}else if(l&&u){const A=f(l),B=f(u);lab[i]=A;if(A!==B)par[B]=A}else lab[i]=l||u}
    const box=new Map();for(let i=0;i<W*H;i++){if(!lab[i])continue;const k=f(lab[i]);const x=i%W,y=(i/W)|0;let b=box.get(k);
      if(!b){b={x0:x,x1:x,y0:y,y1:y,n:0};box.set(k,b)}if(x<b.x0)b.x0=x;if(x>b.x1)b.x1=x;if(y<b.y0)b.y0=y;if(y>b.y1)b.y1=y;b.n++}
    const L=[...box.values()].map(b=>({...b,w:b.x1-b.x0+1,h:b.y1-b.y0+1})).filter(b=>b.w>=W*.18&&b.h>=4&&b.w/b.h>=10&&b.n>b.w*b.h*.25);
    for(let i=0;i<L.length;i++)for(let j=0;j<L.length;j++){if(i===j)continue;const A=L[i],B=L[j];if(B.y0<=A.y1)continue;
      const dy=(B.y0+B.y1)/2-(A.y0+A.y1)/2,hh=(A.h+B.h)/2;if(dy<hh*1.1||dy>hh*3.2)continue;
      const ov=Math.min(A.x1,B.x1)-Math.max(A.x0,B.x0);if(ov<Math.max(A.w,B.w)*.7||Math.abs(A.w-B.w)>Math.max(A.w,B.w)*.25)continue;
      out.push({ang,score:(A.w+B.w)*(1+(B.y1)/H*.3),x0:Math.min(A.x0,B.x0),x1:Math.max(A.x1,B.x1),y0:A.y0,y1:B.y1,lh:hh,W,H})}
    for(const A of L)if(A.w>=W*.3)out.push({ang,score:A.w*.6,x0:A.x0,x1:A.x1,y0:Math.max(0,A.y0-A.h*1.6),y1:Math.min(H-1,A.y1+A.h*1.6),lh:A.h,W,H,single:1})}
  out.sort((p,q)=>q.score-p.score);
  const seen=new Set(),uniq=[];for(const c of out){const k=c.ang+'_'+((c.y0/10)|0);if(seen.has(k))continue;seen.add(k);uniq.push(c);if(uniq.length>=3)break}
  return uniq.map(c=>{const r=rotCanvas(src.img,src.w,src.h,c.ang);const k=r.width/c.W;const lh=c.lh*k;
    const x0=Math.max(0,c.x0*k-lh*1.2),x1=Math.min(r.width,c.x1*k+lh*1.2),y0=Math.max(0,c.y0*k-lh*.9),y1=Math.min(r.height,c.y1*k+lh*.9);
    const cc=document.createElement('canvas');cc.width=Math.max(8,Math.round(x1-x0));cc.height=Math.max(8,Math.round(y1-y0));cc.getContext('2d').drawImage(r,x0,y0,x1-x0,y1-y0,0,0,cc.width,cc.height);
    return {cv:cc,lh,ang:c.ang,single:!!c.single}})}
function stretch(G){const h=new Uint32Array(256);for(const v of G)h[v]++;let lo=0,hi=255,a=0;const t=G.length*.02;
  for(let i=0;i<256;i++){a+=h[i];if(a>t){lo=i;break}}a=0;for(let i=255;i>=0;i--){a+=h[i];if(a>t){hi=i;break}}
  if(hi>lo+10){const k=255/(hi-lo);for(let i=0;i<G.length;i++)G[i]=Math.max(0,Math.min(255,(G[i]-lo)*k))}}
function otsu(G){const h=new Float64Array(256);for(const v of G)h[v]++;let sum=0;for(let i=0;i<256;i++)sum+=i*h[i];let sB=0,wB=0,mx=0,th=128;const tot=G.length;
  for(let i=0;i<256;i++){wB+=h[i];if(!wB)continue;const wF=tot-wB;if(!wF)break;sB+=i*h[i];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)**2;if(v>mx){mx=v;th=i}}return th}
export function prepStrip(cv,lh,mode){let c=cv;const a=skewAngle(c,6,.5);if(a)c=rotCanvas(c,c.width,c.height,-a);
  const sc=Math.max(.4,Math.min(4,42/Math.max(6,lh)));const o=document.createElement('canvas');o.width=Math.round(c.width*sc);o.height=Math.round(c.height*sc);
  const x=o.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.drawImage(c,0,0,o.width,o.height);
  const d=x.getImageData(0,0,o.width,o.height),p=d.data,G=grayOf(o).g;stretch(G);
  let B=G;if(mode==='otsu'){const th=otsu(G);B=Uint8ClampedArray.from(G,v=>v>th?255:0)}else if(mode==='ada'){const m=inkMap(G,o.width,o.height,Math.round(42*1.2),.88);B=Uint8ClampedArray.from(G,(v,i)=>m[i]?0:255)}
  for(let i=0,j=0;j<B.length;i+=4,j++){p[i]=p[i+1]=p[i+2]=B[j];p[i+3]=255}x.putImageData(d,0,0);return o}
export function prep(src,{top=0,bot=1,rot=0,bin=true,tw=1800,ds=false}){
  const r=rot?rotCanvas(src.img,src.w,src.h,rot):src.img;const rw=rot?r.width:src.w,rh=rot?r.height:src.h;
  const y0=Math.floor(rh*top),hh=Math.max(10,Math.floor(rh*(bot-top)));
  let c=document.createElement('canvas');const sc=Math.min(3,Math.max(.5,tw/rw));c.width=Math.round(rw*sc);c.height=Math.round(hh*sc);
  let x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(r,0,y0,rw,hh,0,0,c.width,c.height);
  if(ds){const a=skewAngle(c);if(a){c=rotCanvas(c,c.width,c.height,-a);x=c.getContext('2d')}}
  const d=x.getImageData(0,0,c.width,c.height),p=d.data,G=grayOf(c).g;stretch(G);const th=bin?otsu(G):-1;
  for(let i=0,j=0;j<G.length;i+=4,j++){const v=th>=0?(G[j]>th?255:0):G[j];p[i]=p[i+1]=p[i+2]=v;p[i+3]=255}
  x.putImageData(d,0,0);return c}
