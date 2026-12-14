const http = require('http');
const fs = require('fs');
const path = require('path');
const OUT=require('path').join(__dirname,'..','..','assets','review','verify');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJson = u => new Promise((res, rej) => http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));

(async () => {
  const list = await getJson('http://127.0.0.1:9333/json');
  const page = list.find(t => t.type === 'page');
  const ws = new globalThis.WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let id = 0; const pend = {}; const errs = []; const reqs = []; const fails = [];
  ws.addEventListener('message', ev => {
    const o = JSON.parse(ev.data);
    if (o.id && pend[o.id]) { pend[o.id](o); delete pend[o.id]; }
    if (o.method === 'Runtime.consoleAPICalled' && o.params.type === 'error') errs.push(JSON.stringify(o.params.args).slice(0, 140));
    if (o.method === 'Runtime.exceptionThrown') errs.push('EXC:' + ((o.params.exceptionDetails.exception && o.params.exceptionDetails.exception.description) || o.params.exceptionDetails.text || '').slice(0, 160));
    if (o.method === 'Network.responseReceived') {
      const r = o.params.response;
      reqs.push([r.status, r.url.replace(/^http:\/\/[^/]+/, '')]);
      if (r.status >= 400) fails.push(r.status + ' ' + r.url.replace(/^http:\/\/[^/]+/, ''));
    }
  });
  const send = (m, p = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = (e, ug = false) => send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: ug })
    .then(r => r.result && r.result.result ? r.result.result.value : undefined);
  const shot = async n => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, n), Buffer.from(r.result.data, 'base64')); console.log('shot', n); };

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8123/dist/index.html?v='+Date.now() });
  await sleep(6000);

  console.log('after load, requests:', reqs.length, '| 404:', fails.length ? fails : 'none');
  console.log('photo paths:', await ev(`JSON.stringify(Object.keys(PHOTO_DATA).slice(0,3).map(k=>[k,PHOTO_DATA[k][0]]))`));
  console.log('intro src:', await ev(`document.getElementById('introVideo').getAttribute('src')`));
  await ev(`document.getElementById('intro').classList.add('gone')`);
  await ev(`localStorage.clear(); state={quiz:{},photo:{},score:{},visited:{},name:''}; save();`);
  await ev(`(()=>{const t=document.createElement('style');t.textContent='*,*::before,*::after{animation:none!important;transition:none!important}';document.head.appendChild(t)})()`);

  // 打开一个点位的 VR，确认图片真的加载出来了
  const before = reqs.length;
  await ev(`openVR('cheqiao',0)`); await sleep(2500);
  console.log('VR loaded:', await ev(`JSON.stringify({imgs:VR.imgs.length, nat:VR.imgs.map(i=>i.naturalWidth)})`));
  console.log('  本次新增请求:', reqs.slice(before).map(r => r[0] + r[1]).join(' '));
  await shot('vr.png');
  await ev(`openSpot(0)`); await sleep(700); await shot('spot.png'); await ev(`closeSpot()`);
  await ev(`closeVR()`);

  // 护照 + 结业书（徽章外链能否画进 canvas）
  await ev(`demoFill()`); await sleep(2800);
  await ev(`go('passport')`); await sleep(900);
  await shot('passport.png');
  await ev(`go('cert')`); await sleep(500);
  await ev(`document.getElementById('nameInput').value='李成'`);
  await ev(`genCert()`); await sleep(2500);
  const du = await ev(`(document.querySelector('#certHolder img')||{}).src||''`);
  if (du.startsWith('data:image/png;base64,')) {
    fs.writeFileSync(path.join(OUT, 'cert.png'), Buffer.from(du.split(',')[1], 'base64'));
    console.log('cert 导出成功（说明徽章图未污染 canvas）');
  } else console.log('cert 失败:', du.slice(0, 40));

  console.log('总请求数:', reqs.length, '| 失败:', fails.length ? fails : 'none');
  console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none');
  ws.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
