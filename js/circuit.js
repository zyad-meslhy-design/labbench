// PhysicsLab — analogue circuit engine (modified nodal analysis).
// Pure functions, no DOM. Runs in the browser and in Node.

export const PARTS = {
  R100: { kind: 'resistor', title: '100 Ω', value: 100, bands: ['#7b3f00', '#111111', '#7b3f00', '#d4af37'] },
  R220: { kind: 'resistor', title: '220 Ω', value: 220, bands: ['#c0392b', '#c0392b', '#7b3f00', '#d4af37'] },
  R470: { kind: 'resistor', title: '470 Ω', value: 470, bands: ['#f1c40f', '#c07bff', '#7b3f00', '#d4af37'] },
  R1K: { kind: 'resistor', title: '1 kΩ', value: 1000, bands: ['#7b3f00', '#111111', '#c0392b', '#d4af37'] },
  R4K7: { kind: 'resistor', title: '4.7 kΩ', value: 4700, bands: ['#f1c40f', '#c07bff', '#c0392b', '#d4af37'] },
  R10K: { kind: 'resistor', title: '10 kΩ', value: 10000, bands: ['#7b3f00', '#111111', '#f39c12', '#d4af37'] },
  C1: { kind: 'capacitor', title: '1 µF', value: 1e-6, electrolytic: false },
  C10: { kind: 'capacitor', title: '10 µF', value: 10e-6, electrolytic: true },
  C100: { kind: 'capacitor', title: '100 µF', value: 100e-6, electrolytic: true },
  C470: { kind: 'capacitor', title: '470 µF', value: 470e-6, electrolytic: true },
  D4148: { kind: 'diode', title: '1N4148', vf: 0.66, ron: 2, color: '#2b2b2b' },
  LEDR: { kind: 'led', title: 'LED red', vf: 1.8, ron: 12, color: '#ff3b30' },
  LEDG: { kind: 'led', title: 'LED green', vf: 2.1, ron: 14, color: '#2fd45c' },
  LEDB: { kind: 'led', title: 'LED blue', vf: 3.0, ron: 16, color: '#3f8bff' }
};

export const LIBRARY = [
  { group: 'Resistors', items: ['R100', 'R220', 'R470', 'R1K', 'R4K7', 'R10K'] },
  { group: 'Capacitors', items: ['C1', 'C10', 'C100', 'C470'] },
  { group: 'Diodes & LEDs', items: ['D4148', 'LEDR', 'LEDG', 'LEDB'] }
];

export const COLS = 16, ROWS = 10, RAIL_HOLES = 16;
export const GEN_PLUS = 'GEN:0', GEN_MINUS = 'GEN:1';

export const hole = (r, c) => `h${r}:${c}`;
export const plusRail = (i) => `p${i}`;
export const minusRail = (i) => `n${i}`;

export function emptyState() {
  return {
    version: 2,
    name: '',
    parts: [],
    wires: [],
    supply: { on: false, volts: 5 },
    gen: { on: false, wave: 'sine', freq: 50, amp: 2, offset: 0 },
    meter: { mode: 'V', red: null, black: null },
    scope: { ch1: null, ch2: null, timeDiv: 0.002, voltsDiv: 2 }
  };
}

export function partPins(part) {
  const def = PARTS[part.type];
  if (!def) return [];
  const span = def.kind === 'resistor' ? 3 : 2;
  return [{ pin: 1, row: part.row, col: part.col }, { pin: 2, row: part.row, col: part.col + span }];
}
export function partWidth(part) {
  const def = PARTS[part.type];
  if (!def) return 1;
  return def.kind === 'resistor' ? 4 : 3;
}
export function canPlaceAt(state, type, row, col) {
  const def = PARTS[type];
  if (!def) return false;
  const w = partWidth({ type });
  if (row < 0 || row >= ROWS || col < 0 || col + w > COLS) return false;
  const occupied = new Set();
  for (const p of state.parts) for (const q of partPins(p)) occupied.add(`${q.row}:${q.col}`);
  for (const q of partPins({ type, row, col })) if (occupied.has(`${q.row}:${q.col}`)) return false;
  return true;
}

class DSU {
  constructor() { this.p = new Map(); }
  find(x) {
    if (!this.p.has(x)) this.p.set(x, x);
    let r = x;
    while (this.p.get(r) !== r) r = this.p.get(r);
    while (this.p.get(x) !== r) { const n = this.p.get(x); this.p.set(x, r); x = n; }
    return r;
  }
  union(a, b) { const ra = this.find(a), rb = this.find(b); if (ra !== rb) this.p.set(ra, rb); }
}

// ---------------------------------------------------------------- netlist
export function compile(state) {
  const dsu = new DSU();
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < 5; r++) dsu.union(hole(r, c), `strip:${c}:t`);
    for (let r = 5; r < ROWS; r++) dsu.union(hole(r, c), `strip:${c}:b`);
  }
  for (let i = 0; i < RAIL_HOLES; i++) { dsu.union(plusRail(i), 'rail:+'); dsu.union(minusRail(i), 'rail:-'); }
  for (const part of state.parts) for (const p of partPins(part)) dsu.union(`pin:${part.id}:${p.pin}`, hole(p.row, p.col));
  for (const w of state.wires) dsu.union(w.a, w.b);
  dsu.union(GEN_MINUS, GEN_MINUS);
  dsu.union(GEN_PLUS, GEN_PLUS);

  const index = new Map();
  const nets = [];
  const netOf = (t) => {
    if (!t) return -1;
    const root = dsu.find(t);
    let i = index.get(root);
    if (i === undefined) { i = nets.length; index.set(root, i); nets.push({ i, terminals: [] }); }
    return i;
  };
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) netOf(hole(r, c));
  for (let i = 0; i < RAIL_HOLES; i++) { netOf(plusRail(i)); netOf(minusRail(i)); }
  for (const part of state.parts) for (const p of partPins(part)) netOf(`pin:${part.id}:${p.pin}`);
  netOf(GEN_PLUS); netOf(GEN_MINUS);

  const ground = netOf('rail:-');
  const elements = [];
  for (const part of state.parts) {
    const def = PARTS[part.type];
    if (!def) continue;
    const a = netOf(`pin:${part.id}:1`), b = netOf(`pin:${part.id}:2`);
    if (def.kind === 'resistor') elements.push({ type: 'R', a, b, value: def.value, id: part.id });
    else if (def.kind === 'capacitor') elements.push({ type: 'C', a, b, value: def.value, id: part.id });
    else if (def.kind === 'diode') elements.push({ type: 'D', a, b, vf: def.vf, ron: def.ron, id: part.id, part });
    else if (def.kind === 'led') elements.push({ type: 'D', a, b, vf: def.vf, ron: def.ron, id: part.id, led: true, part });
  }
  if (state.supply.on) {
    elements.push({ type: 'V', a: netOf('rail:+'), b: ground, value: state.supply.volts, rout: 0.5, id: 'supply' });
  }
  if (state.gen.on) {
    elements.push({ type: 'G', a: netOf(GEN_PLUS), b: netOf(GEN_MINUS), rout: 50, id: 'gen' });
  }
  if (state.meter.mode === 'A' && state.meter.red && state.meter.black) {
    elements.push({ type: 'R', a: netOf(state.meter.red), b: netOf(state.meter.black), value: 0.1, id: 'meterShunt' });
  }
  return { nets, netOf, ground, elements, dsu };
}

// ---------------------------------------------------------------- linalg
function solveLinear(A, z) {
  const n = z.length;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    if (Math.abs(A[piv][i]) < 1e-15) continue;
    if (piv !== i) { const t = A[i]; A[i] = A[piv]; A[piv] = t; const s = z[i]; z[i] = z[piv]; z[piv] = s; }
    const d = A[i][i];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / d;
      if (f === 0) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      z[r] -= f * z[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = Math.abs(A[i][i]) < 1e-15 ? 0 : s / A[i][i];
  }
  return x;
}
function stampR(A, z, a, b, g) {
  if (a >= 0) A[a][a] += g;
  if (b >= 0) A[b][b] += g;
  if (a >= 0 && b >= 0) { A[a][b] -= g; A[b][a] -= g; }
}
function stampI(A, z, a, b, i) {
  if (a >= 0) z[a] -= i;
  if (b >= 0) z[b] += i;
}

// ---------------------------------------------------------------- DC solve
export function solveDC(state) {
  const nl = compile(state);
  const { nets, ground, elements } = nl;
  const map = new Map();
  let k = 0;
  for (const n of nets) if (n.i !== ground) map.set(n.i, k++);
  const nNet = k;
  const srcs = elements.filter(e => e.type === 'V' || e.type === 'G');

  // one internal node per source that has output resistance
  let nodeCount = nNet;
  const srcInfo = srcs.map(e => ({ e, m: e.rout ? nodeCount++ : -1 }));
  const n = nodeCount + srcs.length;
  const idx = (net) => (net === ground || net === -1 ? -1 : map.get(net));

  const on = new Map();
  for (const e of elements) if (e.type === 'D') on.set(e.id, false);

  let v = new Float64Array(nodeCount);
  let branch = new Float64Array(srcs.length);

  for (let iter = 0; iter < 60; iter++) {
    const A = Array.from({ length: n }, () => new Float64Array(n));
    const z = new Float64Array(n);
    for (const e of elements) {
      if (e.type === 'R') stampR(A, z, idx(e.a), idx(e.b), 1 / Math.max(1e-6, e.value));
      else if (e.type === 'D') {
        const a = idx(e.a), b = idx(e.b);
        if (on.get(e.id)) {
          const g = 1 / Math.max(0.5, e.ron);
          stampR(A, z, a, b, g);
          stampI(A, z, a, b, -e.vf * g);
        } else stampR(A, z, a, b, 1e-12);
      }
    }
    for (let i = 0; i < nodeCount; i++) A[i][i] += 1e-9; // gmin
    srcInfo.forEach(({ e, m }, si) => {
      const row = nodeCount + si;
      const val = e.type === 'G' ? 0 : e.value;
      const plusNode = m >= 0 ? m : idx(e.a);
      const minusNode = idx(e.b);
      if (plusNode >= 0) { A[plusNode][row] += 1; A[row][plusNode] += 1; }
      if (minusNode >= 0) { A[minusNode][row] -= 1; A[row][minusNode] -= 1; }
      z[row] = val;
      if (m >= 0) stampR(A, z, idx(e.a), m, 1 / e.rout);
    });

    const x = solveLinear(A, z);
    v = x.subarray(0, nodeCount);
    branch = x.subarray(nodeCount, nodeCount + srcs.length);

    let changed = false;
    for (const e of elements) {
      if (e.type !== 'D') continue;
      const vd = (idx(e.a) < 0 ? 0 : v[idx(e.a)]) - (idx(e.b) < 0 ? 0 : v[idx(e.b)]);
      const st = on.get(e.id);
      if (!st) {
        if (vd > e.vf + 1e-4) { on.set(e.id, true); changed = true; }
      } else {
        const i = (vd - e.vf) / Math.max(0.5, e.ron);
        if (i < 0) { on.set(e.id, false); changed = true; }
      }
    }
    if (!changed) break;
  }

  const nodeVoltage = (t) => {
    const net = typeof t === 'string' ? nl.netOf(t) : t;
    if (net < 0) return 0;
    const i = map.get(net);
    return i === undefined ? 0 : v[i];
  };
  const currents = new Map();
  for (const e of elements) {
    if (e.type === 'R') currents.set(e.id, (nodeVoltage(e.a) - nodeVoltage(e.b)) / Math.max(1e-6, e.value));
    else if (e.type === 'D') {
      const vd = nodeVoltage(e.a) - nodeVoltage(e.b);
      currents.set(e.id, on.get(e.id) ? Math.max(0, (vd - e.vf) / e.ron) : 0);
    }
  }
  srcInfo.forEach(({ e }, si) => { currents.set(e.id, branch[si]); });

  // LED read-out
  const leds = new Map();
  for (const e of elements) {
    if (!e.led) continue;
    const I = Math.max(0, currents.get(e.id) || 0);
    leds.set(e.id, {
      on: I > 0.0004,
      current: I,
      brightness: Math.min(1, Math.pow(I / 0.014, 0.6)),
      over: I > 0.03
    });
  }
  const led = (id) => leds.get(id) || { on: false, current: 0, brightness: 0, over: false };

  const warnings = [];
  const supplyI = currents.get('supply');
  if (state.supply.on && supplyI !== undefined && Math.abs(supplyI) > 1.2) {
    warnings.push({ level: 'bad', text: `Short circuit: the supply is pushing ${Math.abs(supplyI).toFixed(1)} A. Check the wiring between + and -.` });
  }
  for (const [id, info] of leds) {
    if (info.over) warnings.push({ level: 'warn', text: `An LED is taking ${(info.current * 1000).toFixed(0)} mA - it needs a bigger series resistor.` });
  }
  const shunt = currents.get('meterShunt');
  if (shunt !== undefined && Math.abs(shunt) > 1.5) {
    warnings.push({ level: 'bad', text: 'The ammeter is across the supply - in the lab that blows its fuse.' });
  }

  return { nl, v, nodeVoltage, currents, diodeOn: on, map, idx, ground, nNet, led, leds, warnings };
}

// ---------------------------------------------------------------- transient
export function genValue(gen, t) {
  if (!gen.on) return 0;
  const w = 2 * Math.PI * gen.freq;
  const ph = w * t;
  switch (gen.wave) {
    case 'square': return gen.offset + gen.amp * (Math.sin(ph) >= 0 ? 1 : -1);
    case 'triangle': return gen.offset + gen.amp * (2 / Math.PI) * Math.asin(Math.sin(ph));
    default: return gen.offset + gen.amp * Math.sin(ph);
  }
}

export function solveTransient(state, opts = {}) {
  const nl = compile(state);
  const { nets, ground, elements } = nl;
  const map = new Map();
  let k = 0;
  for (const n of nets) if (n.i !== ground) map.set(n.i, k++);
  const nNet = k;
  const srcs = elements.filter(e => e.type === 'V' || e.type === 'G');
  let nodeCount = nNet;
  const srcInfo = srcs.map(e => ({ e, m: e.rout ? nodeCount++ : -1 }));
  const n = nodeCount + srcs.length;
  const idx = (net) => (net === ground || net === -1 ? -1 : map.get(net));

  const dt = opts.dt || 1e-5;
  const steps = opts.steps || 4000;
  const genAt = opts.genAt || (() => 0);

  const capV = new Map();
  for (const e of elements) if (e.type === 'C') capV.set(e.id, 0);
  const on = new Map();
  for (const e of elements) if (e.type === 'D') on.set(e.id, false);

  const traces = [];
  let v = new Float64Array(nodeCount);

  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    for (let iter = 0; iter < 10; iter++) {
      const A = Array.from({ length: n }, () => new Float64Array(n));
      const z = new Float64Array(n);
      for (const e of elements) {
        if (e.type === 'R') stampR(A, z, idx(e.a), idx(e.b), 1 / Math.max(1e-6, e.value));
        else if (e.type === 'C') {
          const g = e.value / dt;
          stampR(A, z, idx(e.a), idx(e.b), g);
          stampI(A, z, idx(e.a), idx(e.b), -g * (capV.get(e.id) || 0));
        } else if (e.type === 'D') {
          const a = idx(e.a), b = idx(e.b);
          if (on.get(e.id)) { const g = 1 / Math.max(0.5, e.ron); stampR(A, z, a, b, g); stampI(A, z, a, b, -e.vf * g); }
          else stampR(A, z, a, b, 1e-12);
        }
      }
      for (let i = 0; i < nodeCount; i++) A[i][i] += 1e-9; // gmin
      srcInfo.forEach(({ e, m }, si) => {
        const row = nodeCount + si;
        const val = e.type === 'G' ? genAt(t) : e.value;
        const plusNode = m >= 0 ? m : idx(e.a);
        const minusNode = idx(e.b);
        if (plusNode >= 0) { A[plusNode][row] += 1; A[row][plusNode] += 1; }
        if (minusNode >= 0) { A[minusNode][row] -= 1; A[row][minusNode] -= 1; }
        z[row] = val;
        if (m >= 0) stampR(A, z, idx(e.a), m, 1 / e.rout);
      });
      const x = solveLinear(A, z);
      v = x.subarray(0, nodeCount);
      let changed = false;
      for (const e of elements) {
        if (e.type !== 'D') continue;
        const vd = (idx(e.a) < 0 ? 0 : v[idx(e.a)]) - (idx(e.b) < 0 ? 0 : v[idx(e.b)]);
        const st = on.get(e.id);
        if (!st) {
          if (vd > e.vf + 1e-4) { on.set(e.id, true); changed = true; }
        } else {
          const i = (vd - e.vf) / Math.max(0.5, e.ron);
          if (i < 0) { on.set(e.id, false); changed = true; }
        }
      }
      if (!changed) break;
    }
    for (const e of elements) if (e.type === 'C') {
      capV.set(e.id, (idx(e.a) < 0 ? 0 : v[idx(e.a)]) - (idx(e.b) < 0 ? 0 : v[idx(e.b)]));
    }
    traces.push(Float64Array.from(v.subarray(0, nNet)));
  }

  return { traces, map, ground, idx, dt, nNet, netlist: nl };
}

// resistance seen between two terminals with all sources off
export function measureResistance(state, t1, t2) {
  if (!t1 || !t2) return null;
  const nl = compile(state);
  const { nets, ground } = nl;
  const map = new Map();
  let k = 0;
  for (const n of nets) if (n.i !== ground) map.set(n.i, k++);
  const nNet = k;
  const idx = (net) => (net === ground || net === -1 ? -1 : map.get(net));
  const n = nNet;
  const A = Array.from({ length: n }, () => new Float64Array(n));
  const z = new Float64Array(n);
  const testI = 1e-3;
  for (let i = 0; i < n; i++) A[i][i] += 1e-9;
  // all sources off: voltage sources become shorts, so tie their nodes together
  for (const e of nl.elements) {
    if (e.type === 'R') stampR(A, z, idx(e.a), idx(e.b), 1 / Math.max(1e-6, e.value));
    else if (e.type === 'V' || e.type === 'G') {
      // shorted source
      const g = 1e6;
      stampR(A, z, idx(e.a), idx(e.b), g);
    }
  }
  stampI(A, z, idx(nl.netOf(t1)), idx(nl.netOf(t2)), testI);
  const x = solveLinear(A, z);
  const va = idx(nl.netOf(t1)) < 0 ? 0 : x[idx(nl.netOf(t1))];
  const vb = idx(nl.netOf(t2)) < 0 ? 0 : x[idx(nl.netOf(t2))];
  const r = (vb - va) / testI;
  return Math.abs(r) > 5e7 ? Infinity : r;
}
