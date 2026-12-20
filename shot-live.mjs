import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
const r=await page.goto(URL,{waitUntil:'networkidle0'});
console.log('http', r.status());
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await wait(900);
const SH='/home/sandbox/live'; fs.mkdirSync(SH,{recursive:true});
await page.screenshot({path:`${SH}/live-01-splash.png`});
await page.tap('#splash'); await wait(700);
await page.screenshot({path:`${SH}/live-02-bench.png`});
await page.tap('#btn-meter'); await wait(600);
await page.screenshot({path:`${SH}/live-03-meter.png`});
console.log('state', JSON.stringify(await page.evaluate(()=>{
  const L=window.LabBench;
  return {ok:!!L, parts:L.state.parts.length, wires:L.state.wires.length, led:L.sim.led('p2').current, meter:document.getElementById('meter-value').textContent+' '+document.getElementById('meter-unit').textContent};
})));
// scope from the deployed site
await page.evaluate(()=>{ const L=window.LabBench; L.openScope(); L.state.scope={ch1:'h2:5',ch2:null,timeDiv:0.005,voltsDiv:2}; L.runScope(); L.drawScope(); });
await wait(500);
await page.screenshot({path:`${SH}/live-04-scope.png`});
console.log('ERRORS', JSON.stringify(errs));
await b.close();
