// PhysicsLab — canvas renderer: bench, parts, wires, read-outs.
import { PARTS, COLS, ROWS, RAIL_HOLES, partPins } from './circuit.js';

export const GEO = {
  W: 640, H: 570,
  pitch: 28,
  gridX: 110, gridY: 222,
  plusY: 186, minusY: 514,
  plate: { x: 86, y: 156, w: 468, h: 400 },
  supplyPanel: { x: 24, y: 14, w: 292, h: 126 },
  genPanel: { x: 328, y: 14, w: 288, h: 126 }
};
export const holeX = (c) => GEO.gridX + c * GEO.pitch;
export const holeY = (r) => GEO.gridY + r * GEO.pitch;

const C = {
  ink: '#5d6675', ink2: '#8d95a3', railPlus: '#d8443c', railMinus: '#3f6ad8'
};

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function tracked(ctx, text, x, y, sp, align = 'left') {
  const chars = [...text];
  let w = 0;
  for (const c of chars) w += ctx.measureText(c).width + sp;
  w = Math.max(0, w - sp);
  let sx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  for (const c of chars) { ctx.fillText(c, sx, y); sx += ctx.measureText(c).width + sp; }
  return w;
}
export function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------------------------------------------------------------- board
function drawBackdrop(ctx, w, h) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.25, 0, w * 0.5, h * 0.6, Math.max(w, h) * 0.95);
  g.addColorStop(0, '#182130');
  g.addColorStop(0.55, '#0c1118');
  g.addColorStop(1, '#05070a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawBoardBase(ctx) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.62)';
  ctx.shadowBlur = 46; ctx.shadowOffsetY = 20;
  rr(ctx, 0, 0, GEO.W, GEO.H, 26);
  ctx.fillStyle = '#f4f2ed'; ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, 0, 0, GEO.H);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(120,110,95,.22)');
  rr(ctx, 0, 0, GEO.W, GEO.H, 26);
  ctx.fillStyle = g; ctx.fill();
  rr(ctx, 1.2, 1.2, GEO.W - 2.4, GEO.H - 2.4, 25);
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4; ctx.stroke();
  for (const [x, y] of [[22, 22], [618, 22], [22, GEO.H - 22], [618, GEO.H - 22]]) {
    const sg = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 7);
    sg.addColorStop(0, '#fbfaf7'); sg.addColorStop(1, '#b8b3a8');
    ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = sg; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3.4, y); ctx.lineTo(x + 3.4, y);
    ctx.strokeStyle = 'rgba(90,85,75,.55)'; ctx.lineWidth = 1.3; ctx.stroke();
  }
}

function insetPanel(ctx, x, y, w, h, r = 12) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = '#e4e0d7'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(120,112,98,.35)'; ctx.lineWidth = 3;
  rr(ctx, x + 1.5, y + 1.5, w - 3, h - 3, r); ctx.stroke();
  ctx.restore();
  rr(ctx, x, y, w, h, r); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.stroke();
}

function post(ctx, x, y, color, live) {
  ctx.beginPath(); ctx.arc(x, y, 8, 0, 7);
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 7.2, 0, 7);
  ctx.fillStyle = live ? color : hexA(color, 0.35); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7);
  ctx.fillStyle = '#2b303a'; ctx.fill();
  ctx.beginPath(); ctx.arc(x - 1, y - 1.2, 1.3, 0, 7);
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
}

export const SUPPLY_BTN = { on: { x: 40, y: 40, w: 46, h: 34 }, minus: { x: 100, y: 86, w: 32, h: 24 }, plus: { x: 204, y: 86, w: 32, h: 24 } };
export const SUPPLY_POST = { plus: { x: 256, y: 58 }, minus: { x: 286, y: 58 } };
export const GEN_BTN = {
  sine: { x: 342, y: 40, w: 40, h: 24 }, square: { x: 386, y: 40, w: 40, h: 24 }, tri: { x: 430, y: 40, w: 40, h: 24 },
  on: { x: 478, y: 40, w: 46, h: 24 },
  fminus: { x: 384, y: 78, w: 26, h: 22 }, fplus: { x: 448, y: 78, w: 26, h: 22 },
  aminus: { x: 384, y: 106, w: 26, h: 22 }, aplus: { x: 448, y: 106, w: 26, h: 22 }
};
export const GEN_POST = { plus: { x: 566, y: 62 }, minus: { x: 566, y: 104 } };

function drawPanels(ctx, state, sim) {
  // ---------- DC supply
  const p = GEO.supplyPanel;
  insetPanel(ctx, p.x, p.y, p.w, p.h);
  ctx.fillStyle = C.ink;
  ctx.font = '700 9.5px ui-monospace,SFMono-Regular,Menlo,monospace';
  tracked(ctx, 'DC POWER SUPPLY', p.x + 16, p.y + 20, 1.4);

  // on/off rocker
  const on = SUPPLY_BTN.on;
  rr(ctx, on.x, on.y, on.w, on.h, 7);
  ctx.fillStyle = state.supply.on ? '#1f7a3c' : '#4a5260'; ctx.fill();
  rr(ctx, on.x + 3, on.y + 3, on.w - 6, on.h / 2 - 3, 4);
  ctx.fillStyle = state.supply.on ? 'rgba(120,255,170,.45)' : 'rgba(255,255,255,.14)'; ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 8px ui-monospace,Menlo,monospace';
  tracked(ctx, state.supply.on ? 'ON' : 'OFF', on.x + on.w / 2, on.y + on.h - 8, 1, 'center');

  // display
  rr(ctx, 100, 40, 136, 34, 6);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
  ctx.fillStyle = state.supply.on ? '#155c33' : '#9aa3b0';
  ctx.font = '700 21px ui-monospace,SFMono-Regular,Menlo,monospace';
  tracked(ctx, state.supply.volts.toFixed(1) + ' V', 168, 64, 0.5, 'center');

  // output posts
  post(ctx, SUPPLY_POST.plus.x, SUPPLY_POST.plus.y, C.railPlus, state.supply.on);
  post(ctx, SUPPLY_POST.minus.x, SUPPLY_POST.minus.y, C.railMinus, state.supply.on);
  ctx.font = '700 7px ui-monospace,Menlo,monospace';
  ctx.fillStyle = C.railPlus; tracked(ctx, '+', SUPPLY_POST.plus.x, SUPPLY_POST.plus.y - 12, 0, 'center');
  ctx.fillStyle = C.ink; tracked(ctx, '−', SUPPLY_POST.minus.x, SUPPLY_POST.minus.y - 12, 0, 'center');

  // - / + steppers
  for (const [k, label] of [['minus', '−'], ['plus', '+']]) {
    const b = SUPPLY_BTN[k];
    rr(ctx, b.x, b.y, b.w, b.h, 6);
    ctx.fillStyle = 'rgba(90,100,115,.22)'; ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = '700 15px ui-monospace,Menlo,monospace';
    tracked(ctx, label, b.x + b.w / 2, b.y + 17, 0, 'center');
  }
  ctx.fillStyle = C.ink2;
  ctx.font = '700 7px ui-monospace,Menlo,monospace';
  tracked(ctx, 'SET VOLTS', 168, 102, 1, 'center');

  // ---------- function generator
  const gp = GEO.genPanel;
  insetPanel(ctx, gp.x, gp.y, gp.w, gp.h);
  ctx.fillStyle = C.ink;
  ctx.font = '700 9.5px ui-monospace,Menlo,monospace';
  tracked(ctx, 'FUNCTION GENERATOR', gp.x + 14, gp.y + 20, 1.4);

  const waves = [['sine', '∿'], ['square', '⊓'], ['tri', '⋀']];
  for (const [k, glyph] of waves) {
    const b = GEN_BTN[k];
    rr(ctx, b.x, b.y, b.w, b.h, 5);
    const active = state.gen.wave === k && state.gen.on;
    ctx.fillStyle = active ? 'rgba(47,111,237,.9)' : 'rgba(90,100,115,.2)';
    ctx.fill();
    ctx.fillStyle = active ? '#fff' : C.ink;
    ctx.font = '700 13px ui-monospace,Menlo,monospace';
    tracked(ctx, glyph, b.x + b.w / 2, b.y + 17, 0, 'center');
  }
  const gon = GEN_BTN.on;
  rr(ctx, gon.x, gon.y, gon.w, gon.h, 5);
  ctx.fillStyle = state.gen.on ? '#1f7a3c' : '#4a5260'; ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 7.5px ui-monospace,Menlo,monospace';
  tracked(ctx, state.gen.on ? 'ON' : 'OFF', gon.x + gon.w / 2, gon.y + 16, 0.8, 'center');

  // freq + amplitude rows
  ctx.font = '700 7.5px ui-monospace,Menlo,monospace';
  ctx.fillStyle = C.ink2;
  tracked(ctx, 'FREQ', 344, 82, 1);
  tracked(ctx, 'AMPL', 344, 110, 1);
  for (const k of ['fminus', 'fplus', 'aminus', 'aplus']) {
    const b = GEN_BTN[k];
    rr(ctx, b.x, b.y, b.w, b.h, 5);
    ctx.fillStyle = 'rgba(90,100,115,.22)'; ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = '700 13px ui-monospace,Menlo,monospace';
    tracked(ctx, k.endsWith('plus') ? '+' : '−', b.x + b.w / 2, b.y + 16, 0, 'center');
  }
  ctx.fillStyle = '#1c3f6b';
  ctx.font = '700 11px ui-monospace,Menlo,monospace';
  tracked(ctx, fmtFreq(state.gen.freq), 429, 94, 0.3, 'center');
  tracked(ctx, state.gen.amp.toFixed(1) + 'V', 429, 122, 0.3, 'center');

  // output posts (their own terminals, not the supply rails)
  post(ctx, GEN_POST.plus.x, GEN_POST.plus.y, C.railPlus, state.gen.on);
  post(ctx, GEN_POST.minus.x, GEN_POST.minus.y, C.railMinus, state.gen.on);
  ctx.fillStyle = C.ink2;
  ctx.font = '700 7px ui-monospace,Menlo,monospace';
  tracked(ctx, 'OUTPUT', 566, 84, 1, 'center');
  ctx.fillStyle = C.railPlus; ctx.fillText('+', 582, 66);
  ctx.fillStyle = C.ink; ctx.fillText('−', 582, 108);
}

export function fmtFreq(f) {
  if (f >= 1000) return (f / 1000).toFixed(f % 1000 === 0 ? 0 : 1) + 'kHz';
  return f.toFixed(f < 10 ? 1 : 0) + 'Hz';
}

function drawBreadboard(ctx, sim, ui) {
  const p = GEO.plate;
  ctx.save();
  ctx.shadowColor = 'rgba(90,80,64,.32)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  rr(ctx, p.x, p.y, p.w, p.h, 12); ctx.fillStyle = '#fbfaf6'; ctx.fill();
  ctx.restore();
  rr(ctx, p.x, p.y, p.w, p.h, 12); ctx.strokeStyle = 'rgba(140,132,116,.35)'; ctx.lineWidth = 1; ctx.stroke();

  ctx.strokeStyle = 'rgba(216,68,60,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(holeX(0) - 4, GEO.plusY + 11); ctx.lineTo(holeX(COLS - 1) + 4, GEO.plusY + 11); ctx.stroke();
  ctx.strokeStyle = 'rgba(63,106,216,.5)';
  ctx.beginPath(); ctx.moveTo(holeX(0) - 4, GEO.minusY - 11); ctx.lineTo(holeX(COLS - 1) + 4, GEO.minusY - 11); ctx.stroke();
  ctx.fillStyle = C.railPlus; ctx.font = '700 11px ui-monospace,Menlo,monospace';
  ctx.fillText('+', p.x + 10, GEO.plusY + 4);
  ctx.fillStyle = C.railMinus;
  ctx.fillText('−', p.x + 10, GEO.minusY + 4);

  rr(ctx, p.x + 12, holeY(4) + 9, p.w - 24, holeY(5) - holeY(4) - 18, 4);
  ctx.fillStyle = 'rgba(120,112,96,.14)'; ctx.fill();

  ctx.fillStyle = 'rgba(110,104,92,.85)';
  ctx.font = '600 7.5px ui-monospace,Menlo,monospace';
  for (let c = 0; c < COLS; c++) tracked(ctx, String(c + 1), holeX(c), GEO.gridY - 12, 0, 'center');
  for (let r = 0; r < ROWS; r++) tracked(ctx, 'abcdefghij'[r], p.x + 14, holeY(r) + 3, 0, 'center');

  const all = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) all.push([holeX(c), holeY(r)]);
  for (let i = 0; i < RAIL_HOLES; i++) { all.push([holeX(i), GEO.plusY]); all.push([holeX(i), GEO.minusY]); }
  ctx.beginPath();
  for (const [x, y] of all) { ctx.moveTo(x + 4.9, y); ctx.arc(x, y, 4.9, 0, 7); }
  ctx.fillStyle = '#c9c3b6'; ctx.fill();
  ctx.beginPath();
  for (const [x, y] of all) { ctx.moveTo(x + 3.6, y); ctx.arc(x, y, 3.6, 0, 7); }
  ctx.fillStyle = '#2e343e'; ctx.fill();

  if (ui.stripHighlight && ui.stripHighlight.length) {
    ctx.save();
    ctx.strokeStyle = 'rgba(47,111,237,.9)'; ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(47,111,237,.8)'; ctx.shadowBlur = 10;
    ctx.beginPath();
    for (const t of ui.stripHighlight) {
      const m = /^h(\d+):(\d+)$/.exec(t);
      if (!m) continue;
      const x = holeX(+m[2]), y = holeY(+m[1]);
      ctx.moveTo(x + 8.5, y); ctx.arc(x, y, 8.5, 0, 7);
    }
    ctx.stroke(); ctx.restore();
  }
  if (ui.wireStart) {
    const pt = termPos(ui.wireStart);
    if (pt) {
      ctx.save();
      ctx.strokeStyle = '#2f6fed'; ctx.lineWidth = 2.4;
      ctx.shadowColor = 'rgba(47,111,237,.9)'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 10.5, 0, 7); ctx.stroke(); ctx.restore();
    }
  }
}

export function termPos(t) {
  if (!t) return null;
  if (t[0] === 'h') { const m = /^h(\d+):(\d+)$/.exec(t); if (m) return { x: holeX(+m[2]), y: holeY(+m[1]) }; }
  if (t[0] === 'p') return { x: holeX(+t.slice(1)), y: GEO.plusY };
  if (t[0] === 'n') return { x: holeX(+t.slice(1)), y: GEO.minusY };
  if (t === 'GEN:0') return { x: GEN_POST.plus.x, y: GEN_POST.plus.y };
  if (t === 'GEN:1') return { x: GEN_POST.minus.x, y: GEN_POST.minus.y };
  return null;
}

// ---------------------------------------------------------------- wires
export function wirePath(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  const bow = Math.min(52, 16 + d * 0.22);
  return { cx: (a.x + b.x) / 2 + nx * bow, cy: (a.y + b.y) / 2 + ny * bow };
}

function drawWires(ctx, state, ui) {
  for (const w of state.wires) {
    const a = termPos(w.a), b = termPos(w.b);
    if (!a || !b) continue;
    const { cx, cy } = wirePath(a, b);
    const col = w.color || '#f5c518';
    const sel = ui.selectedWire === w.id;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy + 4, b.x, b.y);
    ctx.strokeStyle = 'rgba(40,34,24,.22)'; ctx.lineWidth = 5.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y);
    ctx.strokeStyle = sel ? '#2f6fed' : col; ctx.lineWidth = sel ? 4.6 : 3.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy - 1, b.x, b.y);
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.1; ctx.stroke();
    for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 7); ctx.fillStyle = col; ctx.fill(); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- parts
function drawParts(ctx, state, sim, ui) {
  for (const part of state.parts) {
    const def = PARTS[part.type];
    if (!def) continue;
    if (def.kind === 'resistor') drawResistor(ctx, part, def);
    else if (def.kind === 'capacitor') drawCapacitor(ctx, part, def);
    else if (def.kind === 'diode') drawDiode(ctx, part, def);
    else if (def.kind === 'led') drawLED(ctx, part, def, sim);
  }
}

function lead(ctx, x1, y, x2) {
  ctx.strokeStyle = '#b9b3a6'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
}

function drawResistor(ctx, part, def) {
  const x0 = holeX(part.col), x1 = holeX(part.col + 3), y = holeY(part.row);
  lead(ctx, x0, y, x0 + 11); lead(ctx, x1 - 11, y, x1);
  const bx = x0 + 9, bw = x1 - x0 - 18, bh = 15;
  ctx.save();
  ctx.shadowColor = 'rgba(40,34,24,.35)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2.5;
  rr(ctx, bx, y - bh / 2, bw, bh, 6.5); ctx.fillStyle = '#e8d9b8'; ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, y - bh / 2, 0, y + bh / 2);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(120,100,60,.35)');
  rr(ctx, bx, y - bh / 2, bw, bh, 6.5); ctx.fillStyle = g; ctx.fill();
  const pos = [0.22, 0.36, 0.5, 0.82];
  (def.bands || []).forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(bx + bw * pos[i], y - bh / 2 + 1, bw * 0.09, bh - 2);
  });
  ctx.fillStyle = 'rgba(70,60,40,.8)';
  ctx.font = '700 6.4px ui-monospace,Menlo,monospace';
  tracked(ctx, def.title, x0 + 1, y + 19, 0, 'center');
}

function drawCapacitor(ctx, part, def) {
  const x0 = holeX(part.col), x1 = holeX(part.col + 2), y = holeY(part.row);
  const cx = (x0 + x1) / 2;
  lead(ctx, x0, y, cx - 5); lead(ctx, cx + 5, y, x1);
  ctx.save();
  ctx.shadowColor = 'rgba(40,34,24,.3)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
  if (def.electrolytic) {
    rr(ctx, cx - 8, y - 10, 16, 20, 4); ctx.fillStyle = '#2b3a55'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(cx + 2, y - 10, 4, 20);
    ctx.fillStyle = 'rgba(220,235,255,.9)';
    ctx.font = '700 7px ui-monospace,Menlo,monospace';
    ctx.fillText('+', cx - 6, y - 12);
  } else {
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(cx - 5, y - 9, 3.4, 18);
    ctx.fillRect(cx + 1.6, y - 9, 3.4, 18);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(70,60,40,.8)';
  ctx.font = '700 6.4px ui-monospace,Menlo,monospace';
  tracked(ctx, def.title, cx, y + 19, 0, 'center');
}

function drawDiode(ctx, part, def) {
  const x0 = holeX(part.col), x1 = holeX(part.col + 2), y = holeY(part.row);
  const cx = (x0 + x1) / 2;
  lead(ctx, x0, y, cx - 8); lead(ctx, cx + 8, y, x1);
  ctx.save();
  ctx.shadowColor = 'rgba(40,34,24,.3)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
  rr(ctx, cx - 8, y - 6, 16, 12, 3); ctx.fillStyle = '#25282e'; ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(230,235,245,.9)';
  ctx.fillRect(cx + 4, y - 6, 3, 12);
  ctx.fillStyle = 'rgba(70,60,40,.8)';
  ctx.font = '700 6.4px ui-monospace,Menlo,monospace';
  tracked(ctx, def.title, cx, y + 19, 0, 'center');
}

function drawLED(ctx, part, def, sim) {
  const x0 = holeX(part.col), x1 = holeX(part.col + 2), y = holeY(part.row);
  const cx = (x0 + x1) / 2;
  lead(ctx, x0, y, cx - 7); lead(ctx, cx + 7, y, x1);
  const info = sim.led(part.id);
  if (info.on) {
    const r = 26 * (0.55 + info.brightness * 0.75);
    const g = ctx.createRadialGradient(cx, y, 1, cx, y, r);
    g.addColorStop(0, hexA(def.color, 0.85 * (0.4 + info.brightness * 0.6)));
    g.addColorStop(0.4, hexA(def.color, 0.3 * info.brightness));
    g.addColorStop(1, hexA(def.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y, r, 0, 7); ctx.fill();
  }
  ctx.save();
  ctx.shadowColor = 'rgba(40,34,24,.4)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
  ctx.beginPath(); ctx.arc(cx, y, 9.2, 0, 7);
  ctx.fillStyle = info.on ? def.color : hexA(def.color, 0.42); ctx.fill();
  ctx.restore();
  const g2 = ctx.createRadialGradient(cx - 3, y - 3.5, 1, cx, y, 10);
  g2.addColorStop(0, info.on ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)');
  g2.addColorStop(0.5, 'rgba(255,255,255,.08)');
  g2.addColorStop(1, 'rgba(0,0,0,.28)');
  ctx.beginPath(); ctx.arc(cx, y, 9.2, 0, 7); ctx.fillStyle = g2; ctx.fill();
  if (info.on) {
    ctx.fillStyle = 'rgba(20,26,20,.85)';
    ctx.font = '700 6.4px ui-monospace,Menlo,monospace';
    tracked(ctx, `${(info.current * 1000).toFixed(1)}mA`, cx, y + 21, 0, 'center');
  }
}

// ---------------------------------------------------------------- probes
function drawLeads(ctx, state, ui) {
  const marks = [
    { t: state.meter.red, col: '#ff4d4d', label: 'V+' },
    { t: state.meter.black, col: '#2b303a', label: 'COM' },
    { t: state.scope.ch1, col: '#ffd54a', label: 'CH1' },
    { t: state.scope.ch2, col: '#38d6ff', label: 'CH2' }
  ];
  for (const m of marks) {
    if (!m.t) continue;
    const p = termPos(m.t);
    if (!p) continue;
    ctx.save();
    ctx.strokeStyle = m.col; ctx.lineWidth = 2;
    ctx.shadowColor = hexA(m.col, 0.9); ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, 7); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = m.col;
    ctx.font = '700 6.5px ui-monospace,Menlo,monospace';
    tracked(ctx, m.label, p.x, p.y - 15, 0, 'center');
  }
}

export function draw(ctx, cssW, cssH, dpr, cam, state, sim, ui) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  drawBackdrop(ctx, cssW, cssH);
  ctx.save();
  ctx.translate(cssW / 2, cssH / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  drawBoardBase(ctx);
  drawPanels(ctx, state, sim);
  drawBreadboard(ctx, sim, ui);
  drawParts(ctx, state, sim, ui);
  drawWires(ctx, state, ui);
  drawLeads(ctx, state, ui);
  if (ui.probeAt) {
    ctx.save();
    ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255,213,74,.9)'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(ui.probeAt.x, ui.probeAt.y, 11, 0, 7); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
