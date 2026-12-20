import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await page.evaluateOnNewDocument(()=>{
  window.__audio={ctx:0,osc:0,buf:0};
  const AC=window.AudioContext;
  window.AudioContext=class extends AC{
    constructor(...a){super(...a);window.__audio.ctx++;}
    createOscillator(){window.__audio.osc++;return super.createOscillator();}
    createBufferSource(){window.__audio.buf++;return super.createBufferSource();}
  };
});
const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
const r=await page.goto(URL,{waitUntil:'domcontentloaded'});
console.log('http', r.status());
fs.mkdirSync('/home/sandbox/final',{recursive:true});
await wait(600);
await page.screenshot({path:'/home/sandbox/final/F1-intro.png'});
await page.tap('#splash');
await wait(900);
console.log('audio after tap', await page.evaluate(()=>window.__audio));
await page.screenshot({path:'/home/sandbox/final/F2-bench.png'});
// experiments
await page.tap('#btn-exp'); await wait(400);
await page.screenshot({path:'/home/sandbox/final/F3-experiments.png'});
const n = await page.evaluate(()=>document.querySelectorAll('.exp-item').length);
// RC preset + scope
await page.evaluate(()=>{ document.querySelectorAll('.exp-item')[4].click(); });
await wait(400);
await page.tap('#btn-scope'); await wait(900);
await page.screenshot({path:'/home/sandbox/final/F4-rc-scope.png'});
// rectifier preset + scope
await page.tap('#scope-close'); await wait(200);
await page.tap('#btn-exp'); await wait(300);
await page.evaluate(()=>{ document.querySelectorAll('.exp-item')[6].click(); });
await wait(400);
await page.tap('#btn-scope'); await wait(900);
await page.screenshot({path:'/home/sandbox/final/F5-rectifier.png'});
// ohm's law + meter
await page.tap('#scope-close'); await wait(200);
await page.tap('#btn-exp'); await wait(300);
await page.evaluate(()=>{ document.querySelectorAll('.exp-item')[0].click(); });
await wait(400);
await page.tap('#btn-meter'); await wait(700);
await page.screenshot({path:'/home/sandbox/final/F6-meter.png'});
console.log('presets', n, 'meter', await page.evaluate(()=>document.getElementById('meter-value').textContent+' '+document.getElementById('meter-unit').textContent));
// landscape
await page.setViewport({width:844,height:390,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await wait(600);
await page.screenshot({path:'/home/sandbox/final/F7-landscape.png'});
console.log('ERRORS', JSON.stringify(errs));
await b.close();
