import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const LIVE = process.argv[2] === 'live';
const ROOT='/home/sandbox/logiclab', PORT=8171;
let server=null;
if (!LIVE) {
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
  server=http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0].split('#')[0]);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
  await new Promise(r=>server.listen(PORT,r));
}
const URL = LIVE ? 'https://zyad-meslhy-design.github.io/labbench/' : `http://localhost:${PORT}/`;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await page.goto(URL,{waitUntil:'domcontentloaded'});
const t0=Date.now();
const samples=[];
let shotAt=null;
for (let i=0;i<40;i++){
  const s = await page.evaluate(()=>{
    const el=document.querySelector('.splash .by');
    const sp=document.getElementById('splash');
    if(!el) return {gone:true};
    const st=getComputedStyle(el);
    const r=el.getBoundingClientRect();
    return {op:+st.opacity, vis:st.visibility, top:Math.round(r.top), h:Math.round(r.height), text:el.textContent,
      splash: sp? !sp.classList.contains('gone') : false};
  });
  const t=Date.now()-t0;
  samples.push({t, ...s});
  if (!shotAt && s.op !== undefined && s.op >= 0.85) {
    shotAt = t;
    await page.screenshot({path:'/home/sandbox/final/W1-settled.png'});
  }
  if (s.gone) break;
  await wait(60);
}
const firstVisible = samples.find(s=>s.op>=0.85);
const removed = samples.find(s=>s.gone);
console.log('url:', URL);
console.log('line text:', firstVisible? firstVisible.text : 'n/a');
console.log('fully visible from ~', firstVisible? firstVisible.t+'ms' : 'never', 'to intro clear at ~', removed? removed.t+'ms' : '?');
console.log('screenshot taken at', shotAt, 'ms');
await b.close(); if (server) server.close();
