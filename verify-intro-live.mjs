import puppeteer from 'puppeteer-core';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
for (let i=1;i<=3;i++){
  await page.goto(URL,{waitUntil:'domcontentloaded'});
  await wait(250);
  const early = await page.evaluate(()=>{
    const s=document.getElementById('splash');
    return { present: !!s, gone: s? s.classList.contains('gone') : null };
  });
  await wait(2200);
  const late = await page.evaluate(()=>({
    present: !!document.getElementById('splash'),
    bench: !!window.LabBench,
    parts: window.LabBench ? window.LabBench.state.parts.length : -1
  }));
  console.log(`load ${i}: at 250ms intro=${JSON.stringify(early)} | at 2.45s ${JSON.stringify(late)}`);
}
await page.goto(URL,{waitUntil:'domcontentloaded'});
await wait(300);
await page.tap('#splash');
await wait(400);
console.log('after tap skip:', JSON.stringify(await page.evaluate(()=>({present:!!document.getElementById('splash'), gone: document.getElementById('splash')? document.getElementById('splash').classList.contains('gone'):null}))));
console.log('ERRORS', JSON.stringify(errs));
await b.close();
