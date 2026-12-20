import puppeteer from 'puppeteer-core';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await page.evaluateOnNewDocument(()=>{
  window.__a={ctxs:[],osc:0,buf:0,speak:0,voices:0};
  const AC=window.AudioContext;
  window.AudioContext=class extends AC{
    constructor(...a){ super(...a); window.__a.ctxs.push(this); }
    createOscillator(){ window.__a.osc++; const o=super.createOscillator(); const st=o.start.bind(o); o.start=(...x)=>{ window.__a.started=(window.__a.started||0)+1; return st(...x); }; return o; }
    createBufferSource(){ window.__a.buf++; return super.createBufferSource(); }
  };
  const gv = window.speechSynthesis.getVoices.bind(window.speechSynthesis);
  window.speechSynthesis.getVoices = () => { const v=gv(); window.__a.voices=v.length; return v; };
  const sp = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak = (u)=>{ window.__a.speak++; return sp(u); };
});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await page.goto(URL,{waitUntil:'domcontentloaded'});
await page.evaluate(()=>localStorage.setItem('labbench.muted','0'));
await page.reload({waitUntil:'domcontentloaded'});
await wait(600);
console.log('before tap:', JSON.stringify(await page.evaluate(()=>({ctxs:window.__a.ctxs.length, voices:window.__a.voices, mute:localStorage.getItem('labbench.muted'), pressed:document.getElementById('btn-mute').getAttribute('aria-pressed')}))));
await page.tap('#splash');
await wait(900);
console.log('after tap:', JSON.stringify(await page.evaluate(()=>({
  ctxs: window.__a.ctxs.length,
  state: window.__a.ctxs.map(c=>c.state),
  osc: window.__a.osc, started: window.__a.started||0, buf: window.__a.buf,
  speak: window.__a.speak, voices: window.__a.voices
}))));
await page.tap('#btn-mute');
await wait(400);
console.log('after toggle:', JSON.stringify(await page.evaluate(()=>({mute:localStorage.getItem('labbench.muted'), pressed:document.getElementById('btn-mute').getAttribute('aria-pressed'), osc:window.__a.osc, buf:window.__a.buf, state:window.__a.ctxs.map(c=>c.state)}))));
await b.close();
