import puppeteer from 'puppeteer-core';
const URL='https://zyad-meslhy-design.github.io/labbench/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars']});
const page=await b.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const wait=(ms)=>new Promise(x=>setTimeout(x,ms));
await page.goto(URL,{waitUntil:'networkidle0'});
await wait(400); await page.tap('#splash'); await wait(600);

const probe = async (index, label) => {
  await page.tap('#btn-exp'); await wait(300);
  await page.evaluate((i)=>{ document.querySelectorAll('.exp-item')[i].click(); }, index);
  await wait(400);
  const res = await page.evaluate(async () => {
    const L = window.LabBench;
    const m = await import('./js/circuit.js');
    const st = L.state;
    const td = st.scope.timeDiv;
    const dt = td/50, steps = 500;
    const tr = m.solveTransient(st, { dt, steps, genAt: (t)=>m.genValue(st.gen, t) });
    const ch1 = st.scope.ch1 ? tr.idx(tr.netlist.netOf(st.scope.ch1)) : -1;
    const ch2 = st.scope.ch2 ? tr.idx(tr.netlist.netOf(st.scope.ch2)) : -1;
    const out = [];
    const period = st.gen.on ? 1/st.gen.freq : steps*dt;
    for (let k=0;k<10;k++){
      const tt = k*period/10;
      const i = Math.min(steps-1, Math.round(tt/dt));
      out.push({ t_ms:+(i*dt*1000).toFixed(1),
        ch1: ch1>=0 ? +tr.traces[i][ch1].toFixed(3) : null,
        ch2: ch2>=0 ? +tr.traces[i][ch2].toFixed(3) : null });
    }
    return { name: st.name, gen: st.gen, td, ch1t: st.scope.ch1, ch2t: st.scope.ch2, rows: out };
  });
  console.log(label, JSON.stringify(res, null, 1));
  return res;
};

const rect = await probe(6, '=== HALF-WAVE RECTIFIER ===');
const rc = await probe(4, '=== RC CHARGING ===');
await b.close();
