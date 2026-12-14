const http=require('http'),fs=require('fs'),path=require('path');
const OUT=require('path').join(__dirname,'..','..','assets','review','verify');
fs.mkdirSync(OUT,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const getJson=u=>new Promise((res,rej)=>http.get(u,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)))}).on('error',rej));
(async()=>{
 const list=await getJson('http://127.0.0.1:9333/json');
 const page=list.find(t=>t.type==='page');
 const ws=new globalThis.WebSocket(page.webSocketDebuggerUrl);
 await new Promise((res,rej)=>{ws.addEventListener('open',res);ws.addEventListener('error',rej)});
 let id=0;const pend={};
 ws.addEventListener('message',e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}});
 const send=(m,p={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
 const ev=(e)=>send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true}).then(r=>r.result&&r.result.result?r.result.result.value:undefined);
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:8123/dist/index.html?v='+Date.now()});
 await sleep(6000);
 await ev(`document.getElementById('intro').classList.add('gone')`);
 await ev(`(()=>{const t=document.createElement('style');t.textContent='*,*::before,*::after{animation:none!important;transition:none!important}';document.head.appendChild(t)})()`);
 const sites=JSON.parse(await ev(`JSON.stringify(SITES.map(s=>({id:s.id,no:s.no,name:s.name,n:s.shots.length,shots:s.shots.map(x=>x.n)})))`));
 const rows=[];
 for(const s of sites){
  for(let i=0;i<s.n;i++){
   const info=await ev(`(function(){return new Promise(function(res){
     openVR('${s.id}',${i});
     var t=0,iv=setInterval(function(){t++;
       var im=VR.imgs&&VR.imgs[${i}];
       if(im&&im.naturalWidth){clearInterval(iv);
         paintVR();
         var st=document.getElementById('vrStage'),c=document.getElementById('vrCanvas');
         var W=st.clientWidth,H=st.clientHeight;
         var base=sceneBase(im,W,H),cover=Math.max(W/im.naturalWidth,H/im.naturalHeight);
         var dw=im.naturalWidth*base,dh=im.naturalHeight*base;
         res(JSON.stringify({nw:im.naturalWidth,nh:im.naturalHeight,W:W,H:H,cw:c.width,ch:c.height,
           base:+base.toFixed(3),cover:+cover.toFixed(3),dw:Math.round(dw),dh:Math.round(dh),
           backdrop:(dh<H-1||dw<W-1)?1:0, up:+(dw/im.naturalWidth).toFixed(3),
           src:PHOTO_DATA['${s.id}'][${i}]}));
       } else if(t>40){clearInterval(iv);res(JSON.stringify({err:1}))}
     },200)})})()`);
   const o=JSON.parse(info);
   if(o.err){console.log('FAIL',s.no,s.id,i);continue}
   rows.push({no:s.no,id:s.id,idx:i,site:s.name,view:s.shots[i],...o});
   const du=await ev(`document.getElementById('vrCanvas').toDataURL('image/png')`);
   const fn=`${String(s.no).padStart(2,'0')}-${s.id}-${i+1}.png`;
   fs.writeFileSync(path.join(OUT,fn),Buffer.from(du.split(',')[1],'base64'));
   console.log(`${String(s.no).padStart(2,'0')} ${s.id}-${i+1} ${s.shots[i].padEnd(8,'　')} src=${o.nw}x${o.nh} stage=${o.W}x${o.H} canvas=${o.cw}x${o.ch} draw=${o.dw}x${o.dh} up=${o.up} backdrop=${o.backdrop}`);
   await ev(`closeVR()`);await sleep(120);
  }
 }
 fs.writeFileSync(path.join(OUT,'measure.json'),JSON.stringify(rows,null,1));
 console.log('total',rows.length,'backdrop',rows.filter(r=>r.backdrop).length,'upscaled',rows.filter(r=>r.up>1.001).length);
 ws.close();
})().catch(e=>{console.error('FATAL',e.message);process.exit(1)});
