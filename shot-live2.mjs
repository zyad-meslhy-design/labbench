import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await page.goto(URL,{waitUntil:'networkidle0'});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await wait(800); await page.tap('#splash'); await wait(500);
fs.mkdirSync('/home/sandbox/live',{recursive:true});
// experiments list
await page.tap('#btn-exp'); await wait(400);
await page.screenshot({path:'/home/sandbox/live/L1-experiments.png'});
const n = await page.evaluate(()=>document.querySelectorAll('.exp-item').length);
// RC preset with the scope
await page.evaluate(()=>{ document.querySelectorAll('.exp-item')[4].click(); });
await wait(500);
await page.evaluate(()=>{ window.LabBench.openScope(); });
await wait(800);
await page.screenshot({path:'/home/sandbox/live/L2-rc-scope.png'});
// Ohm's law with the meter
await page.evaluate(()=>{ window.LabBench.closeInstruments ? 0:0; });
await page.evaluate(()=>{ document.getElementById('scope-close').click(); document.querySelectorAll('#modes button')[0].click(); });
await page.tap('#btn-exp'); await wait(350);
await page.evaluate(()=>{ document.querySelectorAll('.exp-item')[0].click(); });
await wait(400);
await page.tap('#btn-meter'); await wait(600);
await page.screenshot({path:'/home/sandbox/live/L3-ohm-meter.png'});
console.log('presets', n, 'meter', await page.evaluate(()=>document.getElementById('meter-value').textContent+' '+document.getElementById('meter-unit').textContent));
console.log('ERRORS', JSON.stringify(errs));
await b.close();
