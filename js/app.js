// LabBench — app shell: camera, touch, instruments, persistence, sharing.
import {
  PARTS, LIBRARY, COLS, ROWS, RAIL_HOLES, emptyState, partPins, partWidth, canPlaceAt,
  solveDC, solveTransient, measureResistance, genValue, hole, plusRail, minusRail, GEN_PLUS, GEN_MINUS
} from './circuit.js';
import {
  GEO, draw, termPos, holeX, holeY, SUPPLY_BTN, GEN_BTN, fmtFreq
} from './render.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const scopeCanvas = $('scope');
const sctx = scopeCanvas.getContext('2d');

let state = emptyState();
let sim = solveDC(state);
let trace = null;
let cam = { x: GEO.W / 2, y: GEO.H / 2, scale: 0.6 };
let fitScale = 0.6;
let ui = { mode: 'wire', selectedType: null, selectedPart: null, selectedWire: null, wireStart: null, probeAt: null, stripHighlight: null, armed: null };
let cssW = 0, cssH = 0, dpr = 1;
let undoStack = [];
let partSeq = 1, wireSeq = 1;
let rafId = 0;

// ------------------------------------------------------------------ camera
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  cssW = Math.max(1, r.width);
  cssH = Math.max(1, r.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  fitScale = Math.min((cssW - 10) / GEO.W, (cssH - 10) / GEO.H);
  clampCam();
  requestDraw();
}
function fit() {
  cam.scale = fitScale; cam.x = GEO.W / 2; cam.y = GEO.H / 2;
  clampCam(); requestDraw();
}
function clampCam() {
  const halfW = cssW / (2 * cam.scale), halfH = cssH / (2 * cam.scale);
  const minX = GEO.W / 2 - (GEO.W / 2 - Math.min(halfW, GEO.W / 2)) - 30;
  const maxX = GEO.W - minX;
  const minY = GEO.H / 2 - (GEO.H / 2 - Math.min(halfH, GEO.H / 2)) - 30;
  const maxY = GEO.H - minY;
  cam.x = Math.min(maxX, Math.max(minX, cam.x));
  cam.y = Math.min(maxY, Math.max(minY, cam.y));
}
const toWorld = (sx, sy) => ({ x: (sx - cssW / 2) / cam.scale + cam.x, y: (sy - cssH / 2) / cam.scale + cam.y });
function zoomAt(sx, sy, factor) {
  const before = toWorld(sx, sy);
  cam.scale = Math.min(fitScale * 3.4, Math.max(fitScale * 0.85, cam.scale * factor));
  const after = toWorld(sx, sy);
  cam.x += before.x - after.x; cam.y += before.y - after.y;
  clampCam(); requestDraw();
}
function requestDraw() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => { rafId = 0; draw(ctx, cssW, cssH, dpr, cam, state, sim, ui); });
}

// ------------------------------------------------------------------ solving
function recompute(record = true) {
  if (record) pushUndo();
  sim = solveDC(state);
  trace = null;
  if (!$('scopeCard').hidden) runScope();
  updateMeter();
  renderBanner();
  saveLocal();
  requestDraw();
}
function pushUndo() {
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 40) undoStack.shift();
}
function undo() {
  if (!undoStack.length) return;
  state = JSON.parse(undoStack.pop());
  sim = solveDC(state);
  trace = null;
  if (!$('scopeCard').hidden) runScope();
  updateMeter();
  ui.selectedPart = null;
  renderBanner(); saveLocal(); updateHint(); requestDraw();
}

function renderBanner() {
  const b = $('banner');
  const w = sim.warnings && sim.warnings[0];
  if (!w) { b.hidden = true; return; }
  b.className = 'banner' + (w.level === 'warn' ? ' warn' : '');
  b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg><span></span>`;
  b.querySelector('span').textContent = w.text;
  b.hidden = false;
}

// ------------------------------------------------------------------ terminals
function allTerminals() {
  const list = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) list.push(hole(r, c));
  for (let i = 0; i < RAIL_HOLES; i++) { list.push(plusRail(i)); list.push(minusRail(i)); }
  list.push(GEN_PLUS, GEN_MINUS);
  return list;
}
const TERMS = allTerminals().map(t => ({ t, p: termPos(t) })).filter(o => o.p);

function nearestTerminal(world, limit) {
  const lim = limit !== undefined ? limit : Math.min(20, 24 / cam.scale);
  let best = null, bestD = Infinity;
  for (const o of TERMS) {
    const d = Math.hypot(o.p.x - world.x, o.p.y - world.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return bestD <= lim ? best : null;
}
function nearestPinnedHole(world) {
  let best = null, bestD = Infinity;
  for (const part of state.parts) {
    for (const p of partPins(part)) {
      const x = holeX(p.col), y = holeY(p.row);
      const d = Math.hypot(world.x - x, world.y - y);
      if (d < bestD) { bestD = d; best = { t: hole(p.row, p.col), p: { x, y } }; }
    }
  }
  return bestD <= 11 ? best : null;
}
function partAt(world) {
  for (let i = state.parts.length - 1; i >= 0; i--) {
    const part = state.parts[i];
    const def = PARTS[part.type];
    if (!def) continue;
    const x0 = holeX(part.col), x1 = holeX(part.col + (def.kind === 'resistor' ? 3 : 2));
    const y = holeY(part.row);
    if (world.x >= x0 - 4 && world.x <= x1 + 4 && Math.abs(world.y - y) <= 12) return part;
  }
  return null;
}
function wireAt(world) {
  const limit = 9 / cam.scale;
  for (let i = state.wires.length - 1; i >= 0; i--) {
    const w = state.wires[i];
    const a = termPos(w.a), b = termPos(w.b);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const bow = Math.min(52, 16 + d * 0.22);
    const cx = (a.x + b.x) / 2 + (-dy / d) * bow, cy = (a.y + b.y) / 2 + (dx / d) * bow;
    for (let s = 0; s <= 24; s++) {
      const t = s / 24, u = 1 - t;
      const x = u * u * a.x + 2 * u * t * cx + t * t * b.x;
      const y = u * u * a.y + 2 * u * t * cy + t * t * b.y;
      if (Math.hypot(world.x - x, world.y - y) <= limit) return w;
    }
  }
  return null;
}

// ------------------------------------------------------------------ hint
function termLabel(t) {
  if (!t) return '—';
  if (t[0] === 'h') { const m = /^h(\d+):(\d+)$/.exec(t); return `row ${'abcdefghij'[+m[1]]} · col ${+m[2] + 1}`; }
  if (t[0] === 'p') return `+ rail · col ${+t.slice(1) + 1}`;
  if (t[0] === 'n') return `− rail · col ${+t.slice(1) + 1}`;
  if (t === GEN_PLUS) return 'generator +';
  if (t === GEN_MINUS) return 'generator −';
  return t;
}
function setHint(html) { $('hint').innerHTML = html; }
function updateHint() {
  if (ui.armed) {
    setHint(`Tap a hole for the <b>${ui.armed === 'red' ? 'RED' : ui.armed === 'black' ? 'COM' : ui.armed === 'ch1' ? 'CH1' : 'CH2'}</b> lead`);
    return;
  }
  if (ui.mode === 'place') setHint(ui.selectedType ? `Tap the board to place the <b>${PARTS[ui.selectedType].title}</b>` : 'Pick a part from the tray below');
  else if (ui.mode === 'wire') setHint(ui.wireStart ? `From <b>${termLabel(ui.wireStart)}</b> — tap where it goes` : 'Tap a hole to start a wire');
  else if (ui.mode === 'probe') setHint(ui.probeAt ? ui.probeAt.html : 'Tap any hole to read it');
  else setHint('Tap a wire or a part to remove it');
}
function updateCaption() {
  const c = $('caption');
  const n = (state.name || '').trim();
  c.textContent = n; c.hidden = !n;
}

// ------------------------------------------------------------------ wire / place
const wireColors = ['#f5c518', '#4aa3ff', '#43d17a', '#ff6b6b', '#c07bff', '#ff9f43', '#ffffff'];
function startWire(t) {
  ui.wireStart = t;
  const m = /^h(\d+):(\d+)$/.exec(t);
  ui.stripHighlight = m ? stripOf(+m[1], +m[2]) : null;
  updateHint(); requestDraw();
}
function stripOf(r, c) {
  const lo = r < 5 ? 0 : 5, hi = r < 5 ? 4 : 9;
  const out = [];
  for (let rr = lo; rr <= hi; rr++) out.push(hole(rr, c));
  return out;
}
function finishWire(t) {
  const a = ui.wireStart;
  ui.wireStart = null; ui.stripHighlight = null;
  if (t === a) { updateHint(); requestDraw(); return; }
  const idx = state.wires.findIndex(w => (w.a === a && w.b === t) || (w.a === t && w.b === a));
  if (idx >= 0) state.wires.splice(idx, 1);
  else state.wires.push({ id: 'w' + (wireSeq++), a, b: t, color: wireColors[(wireSeq - 1) % wireColors.length] });
  recompute();
  updateHint();
}
function placePart(type, row, col) {
  let best = null, bestD = Infinity;
  const w = partWidth({ type });
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - w; c++) {
      if (!canPlaceAt(state, type, r, c)) continue;
      const d = Math.abs(r - row) * 1.6 + Math.abs(c - col);
      if (d < bestD) { bestD = d; best = { row: r, col: c }; }
    }
  }
  if (!best) { setHint('No room left on the board for that'); return; }
  state.parts.push({ id: 'p' + (partSeq++), type, row: best.row, col: best.col });
  recompute(); updateHint();
}

// ------------------------------------------------------------------ pointer
const pointers = new Map();
let dragStart = null, moved = false, pinchStart = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY, camx: cam.x, camy: cam.y }; moved = false; }
  else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), scale: cam.scale };
    dragStart = null;
  }
}, { passive: true });
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const rect = canvas.getBoundingClientRect();
    zoomAt(mid.x - rect.left, mid.y - rect.top, (pinchStart.scale * (d / pinchStart.d)) / cam.scale);
    moved = true;
  } else if (dragStart && pointers.size === 1) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (!moved && Math.hypot(dx, dy) > 7) moved = true;
    if (moved) { cam.x = dragStart.camx - dx / cam.scale; cam.y = dragStart.camy - dy / cam.scale; clampCam(); requestDraw(); }
  }
}, { passive: true });
function endPointer(e) {
  const had = pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size === 1) {
    const [a] = [...pointers.values()];
    dragStart = { x: a.x, y: a.y, camx: cam.x, camy: cam.y };
    moved = true;
  }
  if (pointers.size === 0) {
    pinchStart = null;
    if (had && !moved && dragStart) {
      const rect = canvas.getBoundingClientRect();
      onTap(toWorld(e.clientX - rect.left, e.clientY - rect.top));
    }
    dragStart = null;
  }
}
canvas.addEventListener('pointerup', endPointer, { passive: true });
canvas.addEventListener('pointercancel', endPointer, { passive: true });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
}, { passive: false });

// ------------------------------------------------------------------ tap
const inRect = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

function onTap(world) {
  // supply panel
  if (inRect(world, SUPPLY_BTN.on, 3)) { state.supply.on = !state.supply.on; recompute(); updateHint(); return; }
  if (inRect(world, SUPPLY_BTN.minus, 3)) { state.supply.volts = Math.max(0, +(state.supply.volts - 0.5).toFixed(1)); recompute(); return; }
  if (inRect(world, SUPPLY_BTN.plus, 3)) { state.supply.volts = Math.min(20, +(state.supply.volts + 0.5).toFixed(1)); recompute(); return; }
  // generator panel
  if (inRect(world, GEN_BTN.on, 3)) { state.gen.on = !state.gen.on; recompute(); return; }
  for (const k of ['sine', 'square', 'tri']) if (inRect(world, GEN_BTN[k], 3)) { state.gen.wave = k; state.gen.on = true; recompute(); return; }
  if (inRect(world, GEN_BTN.fminus, 3)) { state.gen.freq = stepFreq(state.gen.freq, -1); recompute(); return; }
  if (inRect(world, GEN_BTN.fplus, 3)) { state.gen.freq = stepFreq(state.gen.freq, 1); recompute(); return; }
  if (inRect(world, GEN_BTN.aminus, 3)) { state.gen.amp = Math.max(0.2, +(state.gen.amp - 0.2).toFixed(1)); recompute(); return; }
  if (inRect(world, GEN_BTN.aplus, 3)) { state.gen.amp = Math.min(10, +(state.gen.amp + 0.2).toFixed(1)); recompute(); return; }

  const part = partAt(world);
  const wire = wireAt(world);
  let term = nearestTerminal(world);
  const pinHole = (ui.mode === 'wire' || ui.mode === 'erase') ? nearestPinnedHole(world) : null;
  if (pinHole) term = pinHole;

  // armed instrument lead
  if (ui.armed) {
    if (term) attachLead(ui.armed, term.t);
    ui.armed = null;
    updateHint(); requestDraw();
    return;
  }

  if (ui.mode === 'erase') {
    if (wire) { pushUndo(); state.wires = state.wires.filter(w => w.id !== wire.id); recompute(false); return; }
    if (part) { pushUndo(); state.parts = state.parts.filter(p => p.id !== part.id); recompute(false); return; }
    if (term) { pushUndo(); state.wires = state.wires.filter(w => w.a !== term.t && w.b !== term.t); recompute(false); return; }
    return;
  }
  if (ui.mode === 'place' && ui.selectedType) {
    if (term && term.t[0] === 'h') {
      const m = /^h(\d+):(\d+)$/.exec(term.t);
      placePart(ui.selectedType, +m[1], +m[2]);
      return;
    }
    if (part) { openPart(part); return; }
    if (world.y > GEO.plate.y && world.y < GEO.plate.y + GEO.plate.h && world.x > GEO.plate.x && world.x < GEO.plate.x + GEO.plate.w) {
      const col = Math.round((world.x - holeX(0)) / GEO.pitch);
      const row = Math.round((world.y - holeY(0)) / GEO.pitch);
      placePart(ui.selectedType, Math.max(0, Math.min(ROWS - 1, row)), Math.max(0, Math.min(COLS - 1, col)));
      return;
    }
  }
  if (ui.mode === 'wire') {
    if (term && (!part || pinHole)) {
      if (!ui.wireStart) startWire(term.t);
      else finishWire(term.t);
      return;
    }
    if (part) { openPart(part); return; }
    if (term) { if (!ui.wireStart) startWire(term.t); else finishWire(term.t); return; }
    if (ui.wireStart) { ui.wireStart = null; ui.stripHighlight = null; updateHint(); requestDraw(); }
    return;
  }
  if (ui.mode === 'probe') {
    if (part) { openPart(part); return; }
    if (term) {
      const v = sim.nodeVoltage(term.t);
      const m = /^h(\d+):(\d+)$/.exec(term.t);
      ui.probeAt = { ...term.p, html: `<b>${termLabel(term.t)}</b> · ${v.toFixed(2)} V` };
      ui.stripHighlight = m ? stripOf(+m[1], +m[2]) : null;
      updateHint(); requestDraw();
    }
  }
}

function stepFreq(f, dir) {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  let i = 0, bestD = Infinity;
  steps.forEach((s, k) => { const d = Math.abs(s - f); if (d < bestD) { bestD = d; i = k; } });
  i = Math.min(steps.length - 1, Math.max(0, i + dir));
  return steps[i];
}

// ------------------------------------------------------------------ instruments
function attachLead(which, t) {
  if (which === 'red') state.meter.red = t;
  if (which === 'black') state.meter.black = t;
  if (which === 'ch1') state.scope.ch1 = t;
  if (which === 'ch2') state.scope.ch2 = t;
  recompute();
  if ((which === 'ch1' || which === 'ch2') && !$('scopeCard').hidden) { autoRange(); runScope(); updateScopeUI(); }
}

function fmtVolts(v) {
  if (Math.abs(v) < 0.0005) return '0.000';
  if (Math.abs(v) < 1) return v.toFixed(3);
  if (Math.abs(v) < 100) return v.toFixed(2);
  return v.toFixed(1);
}
function updateMeter() {
  if ($('meterCard').hidden) return;
  const { mode, red, black } = state.meter;
  const valEl = $('meter-value'), unitEl = $('meter-unit'), note = $('meter-note');
  note.textContent = '';
  note.className = 'inst-note';
  if (!red) { valEl.textContent = '---'; unitEl.textContent = mode === 'Ω' ? 'Ω' : mode; return; }
  if (mode === 'V') {
    const v = sim.nodeVoltage(red) - (black ? sim.nodeVoltage(black) : 0);
    valEl.textContent = fmtVolts(v);
    unitEl.textContent = 'V';
    if (Math.abs(v) < 0.0005 && state.supply.on) note.textContent = 'Nothing on this node — check the wiring.';
  } else if (mode === 'A') {
    if (!black) { valEl.textContent = '---'; unitEl.textContent = 'A'; note.textContent = 'An ammeter goes IN the circuit: put COM on one side, RED on the other.'; return; }
    const I = sim.currents.get('meterShunt');
    if (I === undefined) { valEl.textContent = '---'; unitEl.textContent = 'A'; return; }
    const mA = I * 1000;
    valEl.textContent = Math.abs(mA) < 10 ? mA.toFixed(2) : mA.toFixed(1);
    unitEl.textContent = 'mA';
    if (Math.abs(I) > 1.5) {
      note.textContent = 'Over range — that is far more current than the meter can take.';
      note.className = 'inst-note bad';
    }
  } else {
    if (state.supply.on) {
      valEl.textContent = '---'; unitEl.textContent = 'Ω';
      note.textContent = 'Switch the supply OFF to measure resistance — a live circuit gives a wrong reading.';
      note.className = 'inst-note warn';
      return;
    }
    if (!black) { valEl.textContent = '---'; unitEl.textContent = 'Ω'; note.textContent = 'Put COM on the other end of the part.'; return; }
    const R = measureResistance(state, red, black);
    if (!isFinite(R)) { valEl.textContent = 'O.L'; unitEl.textContent = 'Ω'; note.textContent = 'Open circuit — no path between the leads.'; return; }
    valEl.textContent = R < 1000 ? R.toFixed(1) : (R / 1000).toFixed(2);
    unitEl.textContent = R < 1000 ? 'Ω' : 'kΩ';
  }
}

function autoRange() {
  if (state.gen.on) {
    const period = 1 / state.gen.freq;
    const want = (period * 2) / 10;
    let best = TD_STEPS[0];
    for (const t of TD_STEPS) if (t <= want) best = t;
    state.scope.timeDiv = best;
  }
  if (!trace) return;
  let max = 0;
  for (const ch of [state.scope.ch1, state.scope.ch2]) {
    if (!ch) continue;
    const node = trace.idx(trace.netlist.netOf(ch));
    if (node === undefined || node < 0) continue;
    for (const row of trace.traces) max = Math.max(max, Math.abs(row[node] || 0));
  }
  if (max > 0.01) {
    for (const v of VD_STEPS) if (max <= v * 2) { state.scope.voltsDiv = v; break; }
  }
}

function runScope() {
  const td = state.scope.timeDiv;
  const dt = td / 50;
  const steps = 500;
  const tr = solveTransient(state, { dt, steps, genAt: (t) => genValue(state.gen, t) });
  trace = tr;
  drawScope();
}
function drawScope() {
  const w = scopeCanvas.width, h = scopeCanvas.height;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, w, h);
  sctx.fillStyle = '#080d10';
  sctx.fillRect(0, 0, w, h);
  // grid
  sctx.strokeStyle = 'rgba(80,150,130,.22)'; sctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) { const x = (w / 10) * i; sctx.beginPath(); sctx.moveTo(x, 0); sctx.lineTo(x, h); sctx.stroke(); }
  for (let i = 1; i < 4; i++) { const y = (h / 4) * i; sctx.beginPath(); sctx.moveTo(0, y); sctx.lineTo(w, y); sctx.stroke(); }
  sctx.strokeStyle = 'rgba(120,190,170,.4)';
  sctx.beginPath(); sctx.moveTo(0, h / 2); sctx.lineTo(w, h / 2); sctx.stroke();

  if (!trace) return;
  const chans = [
    { t: state.scope.ch1, col: '#ffd54a' },
    { t: state.scope.ch2, col: '#38d6ff' }
  ];
  const vdiv = state.scope.voltsDiv;
  for (const ch of chans) {
    if (!ch.t) continue;
    const node = trace.idx(trace.netlist.netOf(ch.t));
    if (node === undefined || node < 0) continue;
    sctx.strokeStyle = ch.col; sctx.lineWidth = 2.2; sctx.lineJoin = 'round';
    sctx.beginPath();
    for (let s = 0; s < trace.traces.length; s++) {
      const v = trace.traces[s][node] || 0;
      const x = (s / (trace.traces.length - 1)) * w;
      const y = h / 2 - (v / vdiv) * (h / 4);
      if (s === 0) sctx.moveTo(x, Math.max(2, Math.min(h - 2, y)));
      else sctx.lineTo(x, Math.max(2, Math.min(h - 2, y)));
    }
    sctx.stroke();
  }
}

function fmtTime(td) {
  if (td >= 0.5) return (td * 1000).toFixed(0) + 'ms';
  if (td >= 0.001) return (td * 1000).toFixed(td < 0.01 ? 1 : 0) + 'ms';
  return (td * 1e6).toFixed(0) + 'µs';
}
const TD_STEPS = [0.00005, 0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1];
const VD_STEPS = [0.1, 0.2, 0.5, 1, 2, 3, 5, 10];
function updateScopeUI() {
  $('tdiv').textContent = fmtTime(state.scope.timeDiv);
  $('vdiv').textContent = (state.scope.voltsDiv < 1 ? state.scope.voltsDiv.toFixed(1) : state.scope.voltsDiv) + 'V';
  $('lead-ch1').querySelector('b').textContent = state.scope.ch1 ? termLabel(state.scope.ch1) : 'not connected';
  $('lead-ch2').querySelector('b').textContent = state.scope.ch2 ? termLabel(state.scope.ch2) : 'not connected';
  $('lead-red').querySelector('b').textContent = state.meter.red ? termLabel(state.meter.red) : 'not connected';
  $('lead-black').querySelector('b').textContent = state.meter.black ? termLabel(state.meter.black) : 'not connected';
}

function openMeter() {
  $('meterCard').hidden = false;
  $('scopeCard').hidden = true;
  $('btn-meter').setAttribute('aria-pressed', 'true');
  $('btn-scope').setAttribute('aria-pressed', 'false');
  updateMeter(); updateScopeUI();
}
function openScope() {
  $('scopeCard').hidden = false;
  $('meterCard').hidden = true;
  $('btn-scope').setAttribute('aria-pressed', 'true');
  $('btn-meter').setAttribute('aria-pressed', 'false');
  runScope();
  if (state.scope.ch1 || state.scope.ch2) { autoRange(); runScope(); }
  updateScopeUI();
}
function closeInstruments() {
  $('meterCard').hidden = true;
  $('scopeCard').hidden = true;
  $('btn-meter').setAttribute('aria-pressed', 'false');
  $('btn-scope').setAttribute('aria-pressed', 'false');
}

// ------------------------------------------------------------------ sheets
let sheetOpenedAt = 0;
function openSheet(id) {
  closeSheets();
  $('scrim').hidden = false;
  $(id).hidden = false;
  sheetOpenedAt = performance.now();
}
function closeSheets() {
  $('scrim').hidden = true;
  $('sheet').hidden = true;
  $('menu').hidden = true;
  $('help').hidden = true;
  $('exp').hidden = true;
}

function openPart(part) {
  const def = PARTS[part.type];
  if (!def) return;
  ui.selectedPart = part.id;
  requestDraw();
  $('sheet-title').textContent = def.title;
  const badge = $('sheet-badge');
  badge.hidden = false;
  if (def.kind === 'resistor') {
    $('sheet-sub').textContent = 'RESISTOR';
    badge.textContent = 'R';
    badge.className = 'badge';
    $('sheet-body').innerHTML = `<div class="gate-line">${def.value} Ω between col ${part.col + 1} and col ${part.col + 4}.</div>
      <p class="gate-line" style="color:#6f7d92">Measure it with the meter in Ω mode, supply off.</p>`;
  } else if (def.kind === 'capacitor') {
    $('sheet-sub').textContent = def.electrolytic ? 'ELECTROLYTIC CAPACITOR' : 'CAPACITOR';
    badge.textContent = 'C';
    badge.className = 'badge';
    $('sheet-body').innerHTML = `<div class="gate-line">${def.title} between col ${part.col + 1} and col ${part.col + 3}.</div>
      <p class="gate-line" style="color:#6f7d92">Charging time constant τ = R × C with the resistor in series.</p>`;
  } else if (def.kind === 'diode') {
    $('sheet-sub').textContent = 'SILICON DIODE';
    badge.textContent = 'D';
    badge.className = 'badge';
    $('sheet-body').innerHTML = `<div class="gate-line">Forward drop ≈ ${def.vf.toFixed(2)} V. Anode is the left leg (col ${part.col + 1}).</div>
      <p class="gate-line" style="color:#6f7d92">Reverse it and it blocks — the meter will read the whole supply across it.</p>`;
  } else {
    const info = sim.led(part.id);
    $('sheet-sub').textContent = 'LED · ' + def.title.replace('LED ', '').toUpperCase();
    badge.textContent = info.on ? 'LIT' : 'OFF';
    badge.className = 'badge' + (info.on ? '' : ' off');
    $('sheet-body').innerHTML = `<div class="gate-line">Forward drop ≈ ${def.vf.toFixed(2)} V.</div>
      <div class="gate-line">${info.on ? `Current <b>${(info.current * 1000).toFixed(1)} mA</b>` : 'No current through it.'}</div>
      <p class="gate-line" style="color:#6f7d92">It needs a series resistor, or it draws too much and burns.</p>`;
  }
  $('sheet-remove').onclick = () => {
    pushUndo();
    state.parts = state.parts.filter(p => p.id !== part.id);
    recompute(false); closeSheets(); updateHint();
  };
  openSheet('sheet');
}

// ------------------------------------------------------------------ tray
function buildTray() {
  const tray = $('tray');
  tray.innerHTML = '';
  for (const g of LIBRARY) {
    const wrap = document.createElement('div');
    wrap.className = 'grp';
    for (const type of g.items) {
      const def = PARTS[type];
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.type = type;
      if (def.kind === 'resistor') b.innerHTML = `<span class="ic">${def.title}</span><span class="sub">RES</span>`;
      else if (def.kind === 'capacitor') b.innerHTML = `<span class="ic">${def.title}</span><span class="sub">CAP</span>`;
      else if (def.kind === 'diode') b.innerHTML = `<span class="ic">4148</span><span class="sub">DIODE</span>`;
      else b.innerHTML = `<span class="swatch" style="background:${def.color};color:${def.color}"></span><span class="sub">${def.title.replace('LED ', '')}</span>`;
      b.addEventListener('click', () => {
        ui.selectedType = type;
        setMode('place');
        tray.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
        if (cam.scale <= fitScale * 1.02) { cam.scale = fitScale * 1.55; cam.x = GEO.W / 2; cam.y = 320; clampCam(); }
        updateHint(); requestDraw();
      });
      wrap.appendChild(b);
    }
    tray.appendChild(wrap);
  }
}

function setMode(mode) {
  Sound.tap();
  ui.mode = mode;
  ui.wireStart = null; ui.stripHighlight = null; ui.probeAt = null;
  $('modes').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  if (mode !== 'place') { ui.selectedType = null; document.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); }
  updateHint(); requestDraw();
}

// ------------------------------------------------------------------ persist
function saveLocal() {
  try { localStorage.setItem('labbench.v2', JSON.stringify(state)); } catch (e) { }
}
function loadLocal() {
  try {
    const raw = localStorage.getItem('labbench.v2');
    if (!raw) return null;
    return normalize(JSON.parse(raw));
  } catch (e) { return null; }
}
function normalize(s) {
  if (!s || !Array.isArray(s.parts) || !Array.isArray(s.wires)) return null;
  const out = emptyState();
  out.name = typeof s.name === 'string' ? s.name.slice(0, 60) : '';
  out.parts = s.parts.filter(p => p && PARTS[p.type]).map(p => ({ id: String(p.id), type: p.type, row: +p.row, col: +p.col }));
  out.wires = s.wires.filter(w => w && typeof w.a === 'string' && typeof w.b === 'string')
    .map(w => ({ id: String(w.id), a: w.a, b: w.b, color: w.color || '#f5c518' }));
  if (s.supply) out.supply = { on: !!s.supply.on, volts: Math.max(0, Math.min(20, +s.supply.volts || 0)) };
  if (s.gen) out.gen = { on: !!s.gen.on, wave: ['sine', 'square', 'tri'].includes(s.gen.wave) ? s.gen.wave : 'sine', freq: +s.gen.freq || 50, amp: +s.gen.amp || 2, offset: 0 };
  if (s.meter) out.meter = { mode: ['V', 'A', 'Ω'].includes(s.meter.mode) ? s.meter.mode : 'V', red: s.meter.red || null, black: s.meter.black || null };
  if (s.scope) out.scope = { ch1: s.scope.ch1 || null, ch2: s.scope.ch2 || null, timeDiv: +s.scope.timeDiv || 0.002, voltsDiv: +s.scope.voltsDiv || 2 };
  return out;
}

// ------------------------------------------------------------------ sharing
function circuitName() { return (state.name || '').trim() || 'LabBench circuit'; }
function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64decode(s) {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function pack(s) {
  return {
    n: s.name || '',
    p: s.parts.map(p => [p.type, p.row, p.col]),
    w: s.wires.map(w => [w.a, w.b, w.color || '#f5c518']),
    s: [s.supply.on ? 1 : 0, s.supply.volts],
    g: [s.gen.on ? 1 : 0, s.gen.wave, s.gen.freq, s.gen.amp],
    m: [s.meter.mode, s.meter.red, s.meter.black],
    sc: [s.scope.ch1, s.scope.ch2, s.scope.timeDiv, s.scope.voltsDiv]
  };
}
function unpack(o) {
  if (!o || !Array.isArray(o.p) || !Array.isArray(o.w)) return null;
  const out = emptyState();
  out.name = typeof o.n === 'string' ? o.n : '';
  out.parts = o.p.filter(p => Array.isArray(p) && PARTS[p[0]]).map((p, i) => ({ id: 'p' + (i + 1), type: p[0], row: +p[1], col: +p[2] }));
  out.wires = o.w.filter(w => Array.isArray(w) && w.length >= 2).map((w, i) => ({ id: 'w' + (i + 1), a: String(w[0]), b: String(w[1]), color: w[2] || '#f5c518' }));
  if (Array.isArray(o.s)) out.supply = { on: !!o.s[0], volts: +o.s[1] || 0 };
  if (Array.isArray(o.g)) out.gen = { on: !!o.g[0], wave: o.g[1] || 'sine', freq: +o.g[2] || 50, amp: +o.g[3] || 2, offset: 0 };
  if (Array.isArray(o.m)) out.meter = { mode: o.m[0] || 'V', red: o.m[1] || null, black: o.m[2] || null };
  if (Array.isArray(o.sc)) out.scope = { ch1: o.sc[0] || null, ch2: o.sc[1] || null, timeDiv: +o.sc[2] || 0.002, voltsDiv: +o.sc[3] || 2 };
  return out;
}
function shareUrl() { return `${location.origin}${location.pathname}#c=${b64encode(JSON.stringify(pack(state)))}`; }
let toastTimer = 0;
function toast(msg, kind) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
async function copyText(text) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) { }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
async function doShare() {
  const url = shareUrl(), title = circuitName();
  if (navigator.share) {
    try { await navigator.share({ title, text: `${title} — a LabBench circuit`, url }); closeSheets(); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const ok = await copyText(url);
  toast(ok ? 'Link copied — paste it anywhere' : 'Copy failed — use Save as a file', ok ? 'good' : '');
  if (ok) closeSheets();
}
async function doCopy() {
  const ok = await copyText(shareUrl());
  toast(ok ? 'Link copied' : 'Copy failed', ok ? 'good' : '');
  if (ok) closeSheets();
}
function saveFile() {
  const payload = { app: 'labbench', version: 2, saved: new Date().toISOString(), author: 'Zyad Meslhy', circuit: state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = `labbench-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.labbench`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  closeSheets();
}
function loadFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const s = normalize(data.circuit || data);
      if (!s) throw new Error('bad');
      pushUndo(); state = s;
      partSeq = Math.max(1, ...state.parts.map(p => parseInt(String(p.id).replace(/\D/g, ''), 10) || 0)) + 1;
      wireSeq = Math.max(1, ...state.wires.map(w => parseInt(String(w.id).replace(/\D/g, ''), 10) || 0)) + 1;
      recompute(false); fit(); closeSheets(); updateHint(); updateCaption();
    } catch (e) { setHint('That file is not a LabBench circuit'); }
  };
  reader.readAsText(file);
}


// ------------------------------------------------------------------ experiments
const PRESETS = [
  {
    id: 'ohm', name: "Ohm's law", sub: 'V, I and R on one resistor', tag: 'Ω',
    make() {
      const s = emptyState();
      s.name = "Ohm's law — 220 Ω";
      s.supply = { on: true, volts: 5 };
      s.parts = [{ id: 'p1', type: 'R220', row: 2, col: 2 }];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 5), b: minusRail(5), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 2), black: minusRail(2) };
      s.scope = { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 };
      return s;
    },
    steps: ['The meter is across the 220 Ω. Read the volts.', 'Switch it to A to read the current.', 'Divide one by the other: that is R.']
  },
  {
    id: 'series', name: 'Resistors in series', sub: 'the same current through both', tag: 'R+R',
    make() {
      const s = emptyState();
      s.name = 'Resistors in series — 1 kΩ + 1 kΩ';
      s.supply = { on: true, volts: 6 };
      s.parts = [
        { id: 'p1', type: 'R1K', row: 2, col: 2 },
        { id: 'p2', type: 'R1K', row: 2, col: 8 }
      ];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 5), b: hole(2, 8), color: '#f5c518' },
        { id: 'w3', a: hole(2, 11), b: minusRail(11), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 5), black: minusRail(5) };
      s.scope = { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 };
      return s;
    },
    steps: ['The meter sits between the resistors — half the supply.', 'Move the red lead up: the first resistor takes 3 V.', 'The two add up to the supply; the current is the same.']
  },
  {
    id: 'parallel', name: 'Resistors in parallel', sub: 'the same voltage across both', tag: 'R‖R',
    make() {
      const s = emptyState();
      s.name = 'Resistors in parallel — 1 kΩ ‖ 1 kΩ';
      s.supply = { on: true, volts: 5 };
      s.parts = [
        { id: 'p1', type: 'R1K', row: 2, col: 2 },
        { id: 'p2', type: 'R1K', row: 2, col: 8 }
      ];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: plusRail(8), b: hole(2, 8), color: '#ff6b6b' },
        { id: 'w3', a: hole(2, 11), b: minusRail(11), color: '#8a94a6' }
      ];
      s.meter = { mode: 'A', red: hole(2, 5), black: minusRail(5) };
      s.scope = { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 };
      return s;
    },
    steps: ['The ammeter is in series with the left resistor.', 'Move the red lead to the other branch — same current.', 'Two together take twice the current: half the resistance.']
  },
  {
    id: 'kirchhoff', name: "Kirchhoff's current law", sub: 'current in = current out', tag: 'ΣI',
    make() {
      const s = emptyState();
      s.name = 'Kirchhoff — one node, two branches';
      s.supply = { on: true, volts: 6 };
      s.parts = [
        { id: 'p1', type: 'R1K', row: 2, col: 2 },
        { id: 'p2', type: 'R1K', row: 2, col: 8 },
        { id: 'p3', type: 'R1K', row: 2, col: 12 }
      ];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 5), b: hole(2, 8), color: '#f5c518' },
        { id: 'w3', a: hole(2, 5), b: hole(2, 12), color: '#f5c518' },
        { id: 'w4', a: hole(2, 11), b: minusRail(11), color: '#8a94a6' },
        { id: 'w5', a: hole(2, 15), b: minusRail(15), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 5), black: minusRail(5) };
      s.scope = { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 };
      return s;
    },
    steps: ['One resistor feeds the node, two take current away.', 'Measure the node, then each branch in A.', 'What goes in equals what comes out.']
  },
  {
    id: 'rc', name: 'RC charging', sub: 'watch the capacitor fill', tag: 'τ',
    make() {
      const s = emptyState();
      s.name = 'RC charging — 1 kΩ, 100 µF';
      s.supply = { on: true, volts: 5 };
      s.parts = [
        { id: 'p1', type: 'R1K', row: 2, col: 2 },
        { id: 'p2', type: 'C100', row: 2, col: 8 }
      ];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 5), b: hole(2, 8), color: '#f5c518' },
        { id: 'w3', a: hole(2, 10), b: minusRail(10), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 8), black: minusRail(8) };
      s.scope = { ch1: hole(2, 8), ch2: null, timeDiv: 0.02, voltsDiv: 1 };
      return s;
    },
    steps: ['Open the SCOPE — the capacitor voltage climbs to 5 V.', 'τ = R × C = 0.1 s. At one τ it is at 63%.', 'Change the resistor and the curve changes with it.']
  },
  {
    id: 'diode', name: 'Diode characteristic', sub: 'the 0.7 V step', tag: 'D',
    make() {
      const s = emptyState();
      s.name = 'Diode — forward drop';
      s.supply = { on: true, volts: 5 };
      s.parts = [
        { id: 'p1', type: 'R1K', row: 2, col: 2 },
        { id: 'p2', type: 'D4148', row: 2, col: 8 }
      ];
      s.wires = [
        { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 5), b: hole(2, 8), color: '#f5c518' },
        { id: 'w3', a: hole(2, 10), b: minusRail(10), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 8), black: hole(2, 10) };
      s.scope = { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 };
      return s;
    },
    steps: ['The meter is across the diode — about 0.67 V.', 'Raise the supply: the drop barely moves.', 'Turn it round and it blocks the whole supply.']
  },
  {
    id: 'rectifier', name: 'Half-wave rectifier', sub: 'only half the wave gets through', tag: '⌐',
    make() {
      const s = emptyState();
      s.name = 'Half-wave rectifier';
      s.supply = { on: false, volts: 5 };
      s.gen = { on: true, wave: 'sine', freq: 50, amp: 3, offset: 0 };
      s.parts = [
        { id: 'p1', type: 'D4148', row: 2, col: 2 },
        { id: 'p2', type: 'R1K', row: 2, col: 8 }
      ];
      s.wires = [
        { id: 'w1', a: GEN_PLUS, b: hole(2, 2), color: '#ff6b6b' },
        { id: 'w2', a: hole(2, 4), b: hole(2, 8), color: '#f5c518' },
        { id: 'w3', a: hole(2, 11), b: minusRail(11), color: '#8a94a6' },
        { id: 'w4', a: GEN_MINUS, b: minusRail(0), color: '#8a94a6' }
      ];
      s.meter = { mode: 'V', red: hole(2, 8), black: minusRail(8) };
      s.scope = { ch1: hole(2, 2), ch2: hole(2, 8), timeDiv: 0.005, voltsDiv: 2 };
      return s;
    },
    steps: ['Open the SCOPE — CH1 is the input, CH2 the output.', 'The diode passes the positive half only.', 'That is a one-sided wave, not a steady voltage.']
  }
];

function buildExperiments() {
  const list = $('exp-list');
  list.innerHTML = '';
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'exp-item';
    b.innerHTML = `<i>${p.tag}</i><div><b>${p.name}</b><span>${p.sub}</span></div>`;
    b.addEventListener('click', () => loadPreset(p));
    list.appendChild(b);
  }
}
function loadPreset(p) {
  pushUndo();
  state = p.make();
  partSeq = Math.max(1, ...state.parts.map(x => parseInt(String(x.id).replace(/\D/g, ''), 10) || 0)) + 1;
  wireSeq = Math.max(1, ...state.wires.map(w => parseInt(String(w.id).replace(/\D/g, ''), 10) || 0)) + 1;
  sim = solveDC(state);
  trace = null;
  if (!$('scopeCard').hidden) { runScope(); autoRange(); runScope(); }
  updateMeter(); updateScopeUI();
  closeSheets(); fit(); updateCaption(); renderBanner();
  setHint(`<b>${p.name}</b> — ${p.steps[0]}`);
  saveLocal(); requestDraw();
  toast(p.name, 'good');
}

// ------------------------------------------------------------------ demo
function demo() {
  const s = emptyState();
  s.name = "Ohm's law — 220 Ω";
  s.supply = { on: true, volts: 5 };
  s.parts = [
    { id: 'p1', type: 'R220', row: 2, col: 2 },
    { id: 'p2', type: 'LEDR', row: 4, col: 8 }
  ];
  s.wires = [
    { id: 'w1', a: plusRail(2), b: hole(2, 2), color: '#ff6b6b' },
    { id: 'w2', a: hole(2, 5), b: hole(4, 8), color: '#f5c518' },
    { id: 'w3', a: hole(4, 10), b: minusRail(10), color: '#8a94a6' }
  ];
  s.meter = { mode: 'V', red: hole(2, 2), black: minusRail(2) };
  return s;
}

// ------------------------------------------------------------------ wire-up
$('btn-meter').addEventListener('click', () => { if ($('meterCard').hidden) openMeter(); else closeInstruments(); });
$('btn-scope').addEventListener('click', () => { if ($('scopeCard').hidden) openScope(); else closeInstruments(); });
$('meter-close').addEventListener('click', closeInstruments);
$('scope-close').addEventListener('click', closeInstruments);
$('meter-modes').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (!b) return;
  state.meter.mode = b.dataset.mode;
  $('meter-modes').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  recompute();
});
for (const [id, key] of [['lead-red', 'red'], ['lead-black', 'black'], ['lead-ch1', 'ch1'], ['lead-ch2', 'ch2']]) {
  $(id).addEventListener('click', () => { ui.armed = ui.armed === key ? null : key; updateHint(); });
}
$('tminus').addEventListener('click', () => { const i = TD_STEPS.indexOf(state.scope.timeDiv); state.scope.timeDiv = TD_STEPS[Math.max(0, i - 1)]; runScope(); updateScopeUI(); });
$('tplus').addEventListener('click', () => { const i = TD_STEPS.indexOf(state.scope.timeDiv); state.scope.timeDiv = TD_STEPS[Math.min(TD_STEPS.length - 1, i + 1)]; runScope(); updateScopeUI(); });
$('vminus').addEventListener('click', () => { const i = VD_STEPS.indexOf(state.scope.voltsDiv); state.scope.voltsDiv = VD_STEPS[Math.max(0, i - 1)]; drawScope(); updateScopeUI(); });
$('vplus').addEventListener('click', () => { const i = VD_STEPS.indexOf(state.scope.voltsDiv); state.scope.voltsDiv = VD_STEPS[Math.min(VD_STEPS.length - 1, i + 1)]; drawScope(); updateScopeUI(); });

$('btn-undo').addEventListener('click', undo);
$('modes').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (b) setMode(b.dataset.mode);
});
$('z-in').addEventListener('click', () => zoomAt(cssW / 2, cssH / 2, 1.25));
$('z-out').addEventListener('click', () => zoomAt(cssW / 2, cssH / 2, 1 / 1.25));
$('z-fit').addEventListener('click', fit);

$('btn-menu').addEventListener('click', () => { $('circuit-name').value = state.name || ''; openSheet('menu'); });
$('btn-help').addEventListener('click', () => openSheet('help'));
$('btn-exp').addEventListener('click', () => openSheet('exp'));
$('btn-share').addEventListener('click', () => { $('circuit-name').value = state.name || ''; openSheet('menu'); });
$('scrim').addEventListener('click', () => { if (performance.now() - sheetOpenedAt < 400) return; closeSheets(); });
['sheet-close', 'menu-close', 'help-close', 'exp-close'].forEach(id => $(id).addEventListener('click', closeSheets));
$('mi-share').addEventListener('click', doShare);
$('mi-copy').addEventListener('click', doCopy);
$('mi-save').addEventListener('click', saveFile);
$('mi-load').addEventListener('click', () => $('file').click());
$('mi-clear').addEventListener('click', () => {
  pushUndo();
  state.parts = []; state.wires = [];
  recompute(false); closeSheets(); updateHint();
});
$('mi-demo').addEventListener('click', () => {
  pushUndo(); state = demo(); recompute(false); fit(); closeSheets(); updateHint(); updateCaption();
});
$('circuit-name').addEventListener('input', (e) => { state.name = e.target.value.slice(0, 60); saveLocal(); updateCaption(); });
$('file').addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) loadFile(e.target.files[0]);
  e.target.value = '';
});

// ------------------------------------------------------------------ sound
// Everything goes through one master gain so the mute is instant and the
// level is reportable. The context is created inside a real gesture.
const Sound = (() => {
  let ctx = null, master = null;
  let muted = true;
  let lastError = '';

  const ensure = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { lastError = 'no-webaudio'; return null; }
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
      return ctx;
    } catch (e) { lastError = String(e && e.message || e); ctx = null; return null; }
  };
  const ready = () => { const c = ensure(); return c && c.state === 'running' ? c : null; };

  const noiseClick = (c, at, vol) => {
    const n = Math.floor(c.sampleRate * 0.04);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.9;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(at);
  };
  const tone = (c, at, freq, vol, len, type) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(master);
    o.start(at); o.stop(at + len + 0.02);
    return o;
  };

  return {
    get muted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { if (master) master.gain.value = muted ? 0 : 0.9; } catch (e) { }
    },
    state() {
      return {
        ctx: !!ctx,
        state: ctx ? ctx.state : 'none',
        gain: master ? master.gain.value : null,
        muted,
        error: lastError
      };
    },
    unlock() { ensure(); },
    // one soft click, the switch
    click() {
      if (muted) return false;
      const c = ready(); if (!c) return false;
      try { noiseClick(c, c.currentTime + 0.005, 0.12); return true; } catch (e) { return false; }
    },
    // switch click + relay-ish power-on, pitched where a phone speaker can play it
    chime() {
      if (muted) return false;
      const c = ready(); if (!c) return false;
      try {
        const t = c.currentTime + 0.02;
        noiseClick(c, t, 0.12);
        tone(c, t + 0.02, 330, 0.15, 0.30, 'triangle');
        const sweep = c.createOscillator();
        const g = c.createGain();
        sweep.type = 'sine';
        sweep.frequency.setValueAtTime(520, t + 0.03);
        sweep.frequency.exponentialRampToValueAtTime(880, t + 0.22);
        g.gain.setValueAtTime(0, t + 0.03);
        g.gain.linearRampToValueAtTime(0.07, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        sweep.connect(g); g.connect(master);
        sweep.start(t + 0.03); sweep.stop(t + 0.3);
        return true;
      } catch (e) { return false; }
    },
    // short two-note confirmation, so anyone can hear that sound works
    confirm() {
      if (muted) return false;
      const c = ready(); if (!c) return false;
      try {
        const t = c.currentTime + 0.01;
        tone(c, t, 880, 0.16, 0.09, 'sine');
        tone(c, t + 0.11, 1320, 0.16, 0.11, 'sine');
        return true;
      } catch (e) { return false; }
    },
    offTone() {
      if (!muted) return false;
      const c = ready(); if (!c) return false;
      try {
        if (master) master.gain.value = 0.9;
        const t = c.currentTime + 0.01;
        tone(c, t, 520, 0.10, 0.09, 'sine');
        tone(c, t + 0.09, 390, 0.10, 0.10, 'sine');
        setTimeout(() => { if (muted && master) master.gain.value = 0; }, 260);
        return true;
      } catch (e) { return false; }
    },
    settleTicks() {
      if (muted) return;
      const c = ready(); if (!c) return;
      try {
        const t = c.currentTime + 0.02;
        tone(c, t + 0.42, 3000, 0.05, 0.05, 'sine');
        tone(c, t + 0.58, 2400, 0.04, 0.05, 'sine');
      } catch (e) { }
    }
  };
})();

// create / resume the audio context on the very first real touch anywhere
window.addEventListener('pointerdown', () => Sound.unlock(), { once: true, capture: true });

// speak the name once, on the tap, only with a real English voice
let spokenThisLoad = false;
function speakName() {
  if (spokenThisLoad || Sound.muted) return false;
  let synth;
  try { synth = window.speechSynthesis; } catch (e) { return false; }
  if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return false;
  const say = () => {
    if (spokenThisLoad || Sound.muted) return false;
    let voices = [];
    try { voices = synth.getVoices() || []; } catch (e) { voices = []; }
    const english = voices.filter(v => /^en[-_]/i.test(v.lang || ''));
    if (!english.length) return false;
    const pick = english.find(v => v.localService) || english[0];
    try {
      const u = new SpeechSynthesisUtterance('LabBench. Made by Zyad Meslhy.');
      u.voice = pick; u.lang = pick.lang; u.rate = 0.97; u.pitch = 1.0; u.volume = 1.0;
      spokenThisLoad = true;
      try { synth.cancel(); } catch (e) { }
      synth.speak(u);
      return true;
    } catch (e) { return false; }
  };
  // voices often arrive a moment after load; retry in the background
  let tries = 0;
  const attempt = () => {
    if (say()) return;
    if (++tries < 5 && !spokenThisLoad) setTimeout(attempt, 320);
  };
  setTimeout(attempt, 0);
  return false;
}
try {
  if (window.speechSynthesis) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      try { window.speechSynthesis.getVoices(); } catch (e) { }
    });
  }
} catch (e) { }

const returning = !!localStorage.getItem('labbench.visited');
let mutedStored = localStorage.getItem('labbench.muted');
if (mutedStored === null) mutedStored = returning ? '1' : '0';
Sound.setMuted(mutedStored === '1');
try { localStorage.setItem('labbench.visited', '1'); } catch (e) { }

function paintMute() {
  const on = Sound.muted;
  for (const id of ['btn-mute', 'intro-mute']) {
    const b = $(id);
    if (b) b.setAttribute('aria-pressed', String(on));
  }
}
function toggleMute() {
  const turningOn = Sound.muted;
  Sound.setMuted(!Sound.muted);
  try { localStorage.setItem('labbench.muted', Sound.muted ? '1' : '0'); } catch (e) { }
  paintMute();
  if (turningOn) {
    const ok = Sound.confirm();
    if (!ok) toast('Sound could not start on this device');
  } else {
    Sound.offTone();
  }
}
paintMute();
$('btn-mute').addEventListener('click', toggleMute);
$('intro-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });

// ------------------------------------------------------------------ intro
const splash = $('splash');
let introOver = false;
function finishIntro(byTap) {
  if (introOver) return;
  introOver = true;
  if (byTap) {
    const chimed = Sound.chime();
    speakName();
    setTimeout(() => { if (chimed && !spokenThisLoad) Sound.settleTicks(); }, 700);
    setTimeout(() => {
      const s = Sound.state();
      if (s.state !== 'running') toast('Tap the speaker to turn sound on');
    }, 400);
  }
  splash.classList.add('gone');
  setTimeout(() => { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 700);
}
// the intro plays on every page load; one tap skips it
splash.addEventListener('click', () => finishIntro(true));
setTimeout(() => finishIntro(false), 1800);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeSheets(); ui.wireStart = null; ui.stripHighlight = null; ui.armed = null; updateHint(); requestDraw(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  if (e.key === '1') setMode('wire');
  if (e.key === '2') setMode('place');
  if (e.key === '3') setMode('probe');
  if (e.key === '4') setMode('erase');
});
window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

// boot
buildTray();
buildExperiments();
let fromLink = null;
if (location.hash.startsWith('#c=')) {
  try { fromLink = unpack(JSON.parse(b64decode(location.hash.slice(3)))); } catch (e) { fromLink = null; }
}
state = fromLink || loadLocal() || demo();
partSeq = Math.max(1, ...state.parts.map(p => parseInt(String(p.id).replace(/\D/g, ''), 10) || 0)) + 1;
wireSeq = Math.max(1, ...state.wires.map(w => parseInt(String(w.id).replace(/\D/g, ''), 10) || 0)) + 1;
sim = solveDC(state);
resize(); fit(); updateCaption(); updateScopeUI(); renderBanner(); updateHint(); requestDraw();
if (fromLink) {
  history.replaceState(null, '', location.pathname);
  toast('Shared circuit loaded — it is yours to edit', 'good');
}

window.LabBench = {
  get state() { return state; },
  get sim() { return sim; },
  get cam() { return cam; },
  get ui() { return ui; },
  get pointers() { return pointers.size; },
  toScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    return { x: (x - cam.x) * cam.scale + rect.width / 2, y: (y - cam.y) * cam.scale + rect.height / 2 };
  },
  place(type, row, col) { placePart(type, row, col); },
  wire(a, b) { state.wires.push({ id: 'w' + (wireSeq++), a, b, color: '#f5c518' }); recompute(); },
  setState(s) { state = s; sim = solveDC(state); requestDraw(); },
  openMeter, openScope, updateMeter, updateScopeUI, runScope, drawScope,
  audio: () => Sound.state(),
  speakNow: () => speakName(),
  setMuted: (v) => { Sound.setMuted(v); paintMute(); }
};
