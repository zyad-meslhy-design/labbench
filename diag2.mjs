import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT='/home/sandbox/logiclab', PORT=8181;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0].split('#')[0]);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await page.evaluateOnNewDocument(()=>{
  window.__a={osc:0,buf:0,started:0,speak:0,text:null};
  const AC=window.AudioContext;
  window.AudioContext=class extends AC{
    createOscillator(){ window.__a.osc++; const o=super.createOscillator(); const st=o.start.bind(o); o.start=(...x)=>{window.__a.started++; return st(...x);}; return o; }
    createBufferSource(){ window.__a.buf++; const s=super.createBufferSource(); const st=s.start.bind(s); s.start=(...x)=>{window.__a.started++; return st(...x);}; return s; }
  };
  const orig = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak = (u)=>{ window.__a.speak++; window.__a.text=u.text; return orig(u); };
});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
const errs=[]; page.on('pageerror',e=>errs.push(e.message));
await page.goto(`http://localhost:${PORT}/`,{waitUntil:'domcontentloaded'});
await page.evaluate(()=>localStorage.setItem('labbench.muted','0'));
await page.reload({waitUntil:'domcontentloaded'});
await wait(500);
console.log('before tap audio:', JSON.stringify(await page.evaluate(()=>window.LabBench.audio())));
await page.tap('#splash');
await wait(1200);
console.log('after tap:', JSON.stringify(await page.evaluate(()=>({audio:window.LabBench.audio(), a:window.__a}))));
await page.tap('#btn-mute'); await wait(300);
const off = await page.evaluate(()=>({audio:window.LabBench.audio(), buf:window.__a.buf}));
await page.tap('#btn-mute'); await wait(400);
const on = await page.evaluate(()=>({audio:window.LabBench.audio(), osc:window.__a.osc, buf:window.__a.buf}));
console.log('toggle off:', JSON.stringify(off));
console.log('toggle on:', JSON.stringify(on));
console.log('errors', JSON.stringify(errs));
await b.close(); server.close();
