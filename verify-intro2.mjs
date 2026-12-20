import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await page.goto(URL,{waitUntil:'domcontentloaded'});
await wait(600); await page.screenshot({path:'/home/sandbox/final/N1-intro-load1.png'});
await wait(1700);
console.log('at 2.3s:', JSON.stringify(await page.evaluate(()=>{
  const s=document.getElementById('splash');
  return {present:!!s, gone: s?s.classList.contains('gone'):null};
})));
await page.screenshot({path:'/home/sandbox/final/N2-bench-after.png'});
await b.close();
