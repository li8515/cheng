const http=require('http'),fs=require('fs'),path=require('path');
const OUT=require('path').join(__dirname,'..','..','assets','review','verify');
fs.mkdirSync(OUT,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const getJson=u=>new Promise((res,rej)=>http.get(u,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)))}).on('error',rej));
(async()=>{
 const l=await getJson('http://127.0.0.1:9333/json');const p=l.find(t=>t.type==='page');
 const ws=new globalThis.WebSocket(p.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j)});
 let id=0;const pend={};const errs=[];
 ws.addEventListener('message',e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}
  if(o.method==='Runtime.exceptionThrown')errs.push('EXC');
  if(o.method==='Runtime.consoleAPICalled'&&o.params.type==='error')errs.push('ERR')});
 const send=(m,pp={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:pp}))});
 const ev=e=>send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true}).then(r=>r.result&&r.result.result?r.result.result.value:undefined);
 const shot=async n=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(OUT,n),Buffer.from(r.result.data,'base64'))};
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setCacheDisabled',{cacheDisabled:true});

 // 手机
 await send('Emulation.setDeviceMetricsOverride',{width:393,height:873,deviceScaleFactor:2,mobile:true});
 await send('Page.navigate',{url:'http://127.0.0.1:8123/dist/index.html?v='+Date.now()});
 await sleep(7000);
 await ev(`document.fonts.ready`);
 console.log('[手机] 楷体可用:',await ev(`document.fonts.check("16px 'XLF Kai'")`),'宋体可用:',await ev(`document.fonts.check("16px 'XLF Song'")`));
 console.log('[手机] 正文:',await ev(`getComputedStyle(document.body).fontFamily.slice(0,30)`));
 console.log('[手机] 标题块显示:',await ev(`getComputedStyle(document.querySelector('.intro-brand')).display`));
 console.log('[手机] 影片尺寸:',await ev(`(function(){var r=document.getElementById('introVideo').getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height)})()`));
 await shot('mobile-intro.png');
 await ev(`document.getElementById('intro').classList.add('gone')`);await sleep(500);
 console.log('[手机] 入场可隐藏:',await ev(`getComputedStyle(document.getElementById('intro')).display`));
 await shot('mobile-home.png');

 // 桌面
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:8123/dist/index.html?v='+Date.now()});
 await sleep(6000);
 console.log('[桌面] 正文:',await ev(`getComputedStyle(document.body).fontFamily.slice(0,46)`));
 console.log('[桌面] --kai:',await ev(`getComputedStyle(document.documentElement).getPropertyValue('--kai').slice(0,40)`));
 console.log('[桌面] 标题块显示:',await ev(`getComputedStyle(document.querySelector('.intro-brand')).display`));
 console.log('[桌面] 影片 objectFit:',await ev(`getComputedStyle(document.getElementById('introVideo')).objectFit`));
 await shot('desktop-intro.png');
 await ev(`document.getElementById('intro').classList.add('gone')`);await sleep(400);
 await shot('desktop-home.png');
 console.log('JS 错误:',errs.length?errs.length:'none');
 ws.close();
})().catch(e=>{console.error('FATAL',e.message);process.exit(1)});
