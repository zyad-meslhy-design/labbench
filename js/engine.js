// LogicLab — simulation core. Pure functions, no DOM, runs in the browser and in Node.
import { CATALOG, COLS, ROWS, RAIL_HOLES, ST, partPins } from './parts.js';

export { ST };

const P5 = 'P5:0';
const PG = 'PG:0';

class DSU {
  constructor() { this.p = new Map(); }
  find(x) {
    if (!this.p.has(x)) this.p.set(x, x);
    let r = x;
    while (this.p.get(r) !== r) r = this.p.get(r);
    while (this.p.get(x) !== r) { const n = this.p.get(x); this.p.set(x, r); x = n; }
    return r;
  }
  union(a, b) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.p.set(ra, rb);
  }
}

export const hole = (r, c) => `h${r}:${c}`;
export const plusRail = (i) => `p${i}`;
export const minusRail = (i) => `n${i}`;
export const swSocket = (i) => `SW:${i}`;
export const indSocket = (i) => `LI:${i}`;
export const v5Socket = (i) => `P5:${i}`;
export const gndSocket = (i) => `PG:${i}`;
export const pinTerm = (partId, pin) => `pin:${partId}:${pin}`;

export function emptyState() {
  return { version: 1, name: '', parts: [], wires: [], switches: [0, 0, 0, 0], power: false };
}

// ---- gate evaluation ----------------------------------------------------
function evalGate(op, a, b) {
  if (a === ST.X || b === ST.X) return ST.X;
  if (op === 'not') {
    if (a === ST.Z) return ST.Z;
    return a === ST.H ? ST.L : ST.H;
  }
  if (a === ST.Z || b === ST.Z) return ST.Z;
  const A = a === ST.H, B = b === ST.H;
  switch (op) {
    case 'and': return A && B ? ST.H : ST.L;
    case 'or': return A || B ? ST.H : ST.L;
    case 'nand': return A && B ? ST.L : ST.H;
    case 'nor': return A || B ? ST.L : ST.H;
    case 'xor': return A !== B ? ST.H : ST.L;
    default: return ST.Z;
  }
}

// ---- main solve ---------------------------------------------------------
export function simulate(state) {
  const dsu = new DSU();

  // breadboard strips: each column is split into a top strip (rows a-e) and a bottom strip (f-j)
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < 5; r++) dsu.union(hole(r, c), `strip:${c}:t`);
    for (let r = 5; r < ROWS; r++) dsu.union(hole(r, c), `strip:${c}:b`);
  }
  // power rails and the supply sockets on the panel are one node each
  for (let i = 0; i < RAIL_HOLES; i++) { dsu.union(plusRail(i), 'rail:+'); dsu.union(minusRail(i), 'rail:-'); }
  dsu.union('rail:+', P5); dsu.union('rail:+', v5Socket(1));
  dsu.union('rail:-', PG); dsu.union('rail:-', gndSocket(1));

  // parts: every pin lands in the hole it is plugged into
  for (const part of state.parts) {
    for (const p of partPins(part)) dsu.union(pinTerm(part.id, p.pin), hole(p.row, p.col));
  }
  // wires
  for (const w of state.wires) dsu.union(w.a, w.b);

  // ---- nets -------------------------------------------------------------
  const netIndex = new Map();
  const nets = [];
  const netOf = (t) => {
    const root = dsu.find(t);
    let i = netIndex.get(root);
    if (i === undefined) {
      i = nets.length;
      netIndex.set(root, i);
      nets.push({ i, state: ST.Z, conflict: false, pulled: false, strong: [] });
    }
    return i;
  };

  // touch every terminal so nets exist even for empty sockets
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) netOf(hole(r, c));
  for (let i = 0; i < RAIL_HOLES; i++) { netOf(plusRail(i)); netOf(minusRail(i)); }
  for (let i = 0; i < 4; i++) { netOf(swSocket(i)); netOf(indSocket(i)); }
  netOf(v5Socket(0)); netOf(v5Socket(1)); netOf(gndSocket(0)); netOf(gndSocket(1));
  for (const part of state.parts) for (const p of partPins(part)) netOf(pinTerm(part.id, p.pin));

  // ---- drivers ----------------------------------------------------------
  const base = nets.map(() => []);
  const drive = (t, value, prio, src) => {
    const i = netOf(t);
    base[i].push({ value, prio, src });
  };
  if (state.power) {
    drive('rail:+', ST.H, 3, { kind: 'supply', label: '+5V' });
    drive('rail:-', ST.L, 3, { kind: 'supply', label: 'GND' });
  }
  state.switches.forEach((on, i) => {
    if (state.power) drive(swSocket(i), on ? ST.H : ST.L, 3, { kind: 'switch', label: `SW${i + 1}` });
  });

  const resistorNets = [];
  for (const part of state.parts) {
    const def = CATALOG[part.type];
    if (def && def.kind === 'resistor') {
      resistorNets.push({ a: netOf(pinTerm(part.id, 1)), b: netOf(pinTerm(part.id, 2)), r: def.value, id: part.id });
    }
  }

  let extra = nets.map(() => []);
  const compute = () => {
    // 1. strong drivers decide each node
    for (let i = 0; i < nets.length; i++) {
      const strong = base[i].concat(extra[i]).filter(d => d.prio >= 2 && d.value !== ST.Z);
      nets[i].strong = strong;
      if (strong.length === 0) {
        nets[i].state = ST.Z; nets[i].conflict = false; nets[i].pulled = false;
      } else if (strong.every(d => d.value === strong[0].value)) {
        nets[i].state = strong[0].value; nets[i].conflict = false; nets[i].pulled = false;
      } else {
        nets[i].state = ST.X; nets[i].conflict = true; nets[i].pulled = false;
      }
    }
    // 2. resistors carry a level to whatever they touch (Dijkstra from driven nodes)
    const cost = new Float64Array(nets.length).fill(Infinity);
    const lvl = new Int8Array(nets.length).fill(-1);
    const queue = [];
    for (let i = 0; i < nets.length; i++) {
      const s = nets[i].state;
      if (s === ST.H || s === ST.L) { cost[i] = 0; lvl[i] = s; queue.push(i); }
    }
    const done = new Uint8Array(nets.length);
    for (;;) {
      let best = -1, bc = Infinity;
      for (const q of queue) if (!done[q] && cost[q] < bc) { bc = cost[q]; best = q; }
      if (best < 0) break;
      done[best] = 1;
      for (const e of resistorNets) {
        const other = e.a === best ? e.b : e.b === best ? e.a : -1;
        if (other < 0) continue;
        const nc = bc + e.r;
        const better = nc < cost[other] - 1e-9 || (Math.abs(nc - cost[other]) < 1e-9 && lvl[best] === ST.H && lvl[other] !== ST.H);
        if (better) {
          cost[other] = nc; lvl[other] = lvl[best];
          if (!queue.includes(other)) queue.push(other);
          done[other] = 0;
        }
      }
    }
    for (let i = 0; i < nets.length; i++) {
      if (nets[i].state === ST.Z && lvl[i] >= 0) { nets[i].state = lvl[i]; nets[i].pulled = true; }
    }
  };

  const icInfo = new Map();
  const sig = (arr) => arr.map(list => list.map(d => d.value).join('')).join('|');
  let unstable = false;

  compute();
  let lastSig = null;
  for (let iter = 0; iter < 80; iter++) {
    const next = nets.map(() => []);
    // gates
    icInfo.clear();
    for (const part of state.parts) {
      const def = CATALOG[part.type];
      if (!def || def.kind !== 'ic') continue;
      const vcc = nets[netOf(pinTerm(part.id, def.vcc))].state;
      const gnd = nets[netOf(pinTerm(part.id, def.gnd))].state;
      const powered = vcc === ST.H && gnd === ST.L;
      const info = { powered, pins: {}, out: {} };
      for (const g of def.gates) {
        const a = nets[netOf(pinTerm(part.id, g.a))].state;
        const b = g.b ? nets[netOf(pinTerm(part.id, g.b))].state : null;
        const y = powered ? evalGate(g.op, a, b) : ST.Z;
        info.out[g.y] = y;
        next[netOf(pinTerm(part.id, g.y))].push({ value: y, prio: 2, src: { kind: 'gate', label: `${def.title} pin ${g.y}` } });
      }
      icInfo.set(part.id, info);
    }
    extra = next;
    compute();
    const s = sig(extra) + '#' + nets.map(n => n.state).join('');
    if (s === lastSig) break;
    lastSig = s;
    if (iter === 79) unstable = true;
  }

  // ---- per-part readouts -------------------------------------------------
  const ic = (partId) => {
    const info = icInfo.get(partId);
    if (!info) return { powered: false, pins: {} };
    const pins = {};
    for (let p = 1; p <= 14; p++) {
      if (info.out[p] !== undefined) pins[p] = info.out[p];
      else pins[p] = nets[netOf(pinTerm(partId, p))].state;
    }
    return { powered: info.powered, pins };
  };

  // series resistance between two nets through resistors (min total)
  const resEdges = resistorNets;
  const minResistance = (from, to) => {
    if (from === to) return 0;
    const dist = new Map([[from, 0]]);
    const seen = new Set();
    while (true) {
      let best = null, bestD = Infinity;
      for (const [n, d] of dist) if (!seen.has(n) && d < bestD) { best = n; bestD = d; }
      if (best === null) return Infinity;
      if (best === to) return bestD;
      seen.add(best);
      for (const e of resEdges) {
        let other = null;
        if (e.a === best) other = e.b;
        else if (e.b === best) other = e.a;
        if (other === null) continue;
        const nd = bestD + e.r;
        if (!dist.has(other) || nd < dist.get(other)) dist.set(other, nd);
      }
    }
  };
  const resistanceToStrong = (from, want) => {
    // cheapest resistor path from this net to any net driven strongly to `want`
    const dist = new Map([[from, 0]]);
    const seen = new Set();
    while (true) {
      let best = null, bestD = Infinity;
      for (const [n, d] of dist) if (!seen.has(n) && d < bestD) { best = n; bestD = d; }
      if (best === null) return Infinity;
      seen.add(best);
      if (nets[best].state === want && nets[best].strong.some(s => s.value === want)) return bestD;
      for (const e of resEdges) {
        let other = null;
        if (e.a === best) other = e.b;
        else if (e.b === best) other = e.a;
        if (other === null) continue;
        const nd = bestD + e.r;
        if (!dist.has(other) || nd < dist.get(other)) dist.set(other, nd);
      }
    }
  };

  const led = (partId) => {
    const part = state.parts.find(p => p.id === partId);
    const def = CATALOG[part.type];
    const aNet = netOf(pinTerm(partId, 1));
    const cNet = netOf(pinTerm(partId, 2));
    const sa = nets[aNet].state, sc = nets[cNet].state;
    const res = { on: false, brightness: 0, current: 0, warning: null, reversed: false };
    if (sa === ST.H && sc === ST.L) {
      let R = minResistance(aNet, cNet);
      if (!isFinite(R)) {
        const rs = resistanceToStrong(aNet, ST.H);
        const rk = resistanceToStrong(cNet, ST.L);
        if (isFinite(rs) || isFinite(rk)) R = (isFinite(rs) ? rs : 0) + (isFinite(rk) ? rk : 0);
      }
      if (!isFinite(R) || R === 0) {
        res.current = 0.06;
        res.brightness = 1;
        res.on = true;
        res.warning = 'no-resistor';
      } else {
        const I = Math.max(0, (5 - def.vf) / R);
        res.current = I;
        res.brightness = Math.min(1, Math.pow(I / 0.014, 0.6));
        res.on = I > 0.0005;
      }
    } else if (sa === ST.L && sc === ST.H) {
      res.reversed = true;
    }
    return res;
  };

  const indicators = [0, 1, 2, 3].map(i => nets[netOf(indSocket(i))].state === ST.H);

  // ---- warnings ---------------------------------------------------------
  const warnings = [];
  const supplyNet = netOf('rail:+');
  const gndNet = netOf('rail:-');
  if (state.power && supplyNet === gndNet) {
    warnings.push({ type: 'short', text: 'Short circuit: +5V is wired straight to GND.' });
  }
  for (const n of nets) {
    if (n.conflict) {
      const names = n.strong.map(s => s.src && s.src.label).filter(Boolean).slice(0, 3).join(' + ');
      warnings.push({ type: 'conflict', text: `Two outputs are fighting on one node${names ? ` (${names})` : ''}.` });
      break;
    }
  }
  for (const part of state.parts) {
    const def = CATALOG[part.type];
    if (!def || def.kind !== 'led') continue;
    const info = led(part.id);
    if (info.warning === 'no-resistor') {
      warnings.push({ type: 'overcurrent', text: `${def.title} has no series resistor — it would burn out.` });
    }
    if (info.reversed) warnings.push({ type: 'reversed', text: `${def.title} is reversed (anode to GND).` });
  }
  if (unstable) warnings.push({ type: 'unstable', text: 'The circuit does not settle — check for a feedback loop.' });

  // ---- helpers for the UI ------------------------------------------------
  const netState = (t) => nets[netOf(t)].state;
  const voltage = (st) => (st === ST.H ? 5.0 : st === ST.L ? 0.0 : null);
  const tiedCount = (t) => {
    const i = netOf(t);
    let n = 0;
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (netOf(hole(r, c)) === i) n++;
    for (let k = 0; k < RAIL_HOLES; k++) { if (netOf(plusRail(k)) === i) n++; if (netOf(minusRail(k)) === i) n++; }
    return n;
  };

  const stripOf = (r, c) => {
    // the 5 holes of this column's half — the node the finger is on
    const list = [];
    const lo = r < 5 ? 0 : 5, hi = r < 5 ? 4 : 9;
    for (let rr = lo; rr <= hi; rr++) list.push(hole(rr, c));
    return list;
  };

  return {
    nets, netOf, netState, voltage, tiedCount, stripOf, ic, led, indicators, warnings, unstable,
    stateOfTerminal: (t) => nets[netOf(t)].state
  };
}

export function stateName(st) {
  return st === ST.H ? 'HIGH' : st === ST.L ? 'LOW' : st === ST.X ? 'CONFLICT' : 'FLOAT';
}
export function stateShort(st) {
  return st === ST.H ? 'H' : st === ST.L ? 'L' : st === ST.X ? 'X' : 'Z';
}
