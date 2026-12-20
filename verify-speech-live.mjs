import puppeteer from 'puppeteer-core';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await page.evaluateOnNewDocument(()=>{
  window.__spoken=[];
  const fake={ getVoices:()=>[{name:'Google UK English Female',lang:'en-GB',localService:true}],
    speak:(u)=>{window.__spoken.push({text:u.text,lang:u.lang,voice:u.voice&&u.voice.name});}, cancel:()=>{} };
  Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true});
  window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
});
const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await page.goto(URL,{waitUntil:'domcontentloaded'});
await page.evaluate(()=>localStorage.setItem('labbench.muted','0'));
await page.reload({waitUntil:'domcontentloaded'});
await wait(700);
await page.screenshot({path:'/home/sandbox/final/V1-live-intro.png'});
console.log('intro text:', await page.evaluate(()=>{const e=document.querySelector('.splash .by'); return e?e.textContent:null;}));
await page.tap('#splash');
await wait(600);
console.log('spoken:', JSON.stringify(await page.evaluate(()=>window.__spoken)));
console.log('bench:', JSON.stringify(await page.evaluate(()=>({bench:!!window.LabBench, parts:window.LabBench.state.parts.length}))));
console.log('ERRORS', JSON.stringify(errs));
await b.close();
