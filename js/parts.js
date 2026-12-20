// LogicLab — component catalogue. Pure data, no DOM.

export const COLS = 16;          // breadboard columns (1..16)
export const ROWS = 10;          // breadboard rows (a..j)
export const RAIL_HOLES = 16;    // holes per power rail

// ---- logic states -------------------------------------------------------
export const ST = { L: 0, H: 1, Z: 2, X: 3 };

export const CATALOG = {
  '7408': {
    kind: 'ic', type: '7408', title: '74LS08', sub: 'QUAD 2-IN AND', fn: 'AND',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'and', a: 1, b: 2, y: 3 }, { op: 'and', a: 4, b: 5, y: 6 },
      { op: 'and', a: 9, b: 10, y: 8 }, { op: 'and', a: 12, b: 13, y: 11 }
    ]
  },
  '7432': {
    kind: 'ic', type: '7432', title: '74LS32', sub: 'QUAD 2-IN OR', fn: 'OR',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'or', a: 1, b: 2, y: 3 }, { op: 'or', a: 4, b: 5, y: 6 },
      { op: 'or', a: 9, b: 10, y: 8 }, { op: 'or', a: 12, b: 13, y: 11 }
    ]
  },
  '7400': {
    kind: 'ic', type: '7400', title: '74LS00', sub: 'QUAD 2-IN NAND', fn: 'NAND',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'nand', a: 1, b: 2, y: 3 }, { op: 'nand', a: 4, b: 5, y: 6 },
      { op: 'nand', a: 9, b: 10, y: 8 }, { op: 'nand', a: 12, b: 13, y: 11 }
    ]
  },
  '7486': {
    kind: 'ic', type: '7486', title: '74LS86', sub: 'QUAD 2-IN XOR', fn: 'XOR',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'xor', a: 1, b: 2, y: 3 }, { op: 'xor', a: 4, b: 5, y: 6 },
      { op: 'xor', a: 9, b: 10, y: 8 }, { op: 'xor', a: 12, b: 13, y: 11 }
    ]
  },
  '7402': {
    kind: 'ic', type: '7402', title: '74LS02', sub: 'QUAD 2-IN NOR', fn: 'NOR',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'nor', a: 2, b: 3, y: 1 }, { op: 'nor', a: 5, b: 6, y: 4 },
      { op: 'nor', a: 8, b: 9, y: 10 }, { op: 'nor', a: 11, b: 12, y: 13 }
    ]
  },
  '7404': {
    kind: 'ic', type: '7404', title: '74LS04', sub: 'HEX INVERTER', fn: 'NOT',
    vcc: 14, gnd: 7,
    gates: [
      { op: 'not', a: 1, y: 2 }, { op: 'not', a: 3, y: 4 }, { op: 'not', a: 5, y: 6 },
      { op: 'not', a: 9, y: 8 }, { op: 'not', a: 11, y: 10 }, { op: 'not', a: 13, y: 12 }
    ]
  },

  'R220': { kind: 'resistor', type: 'R220', title: '220Ω', value: 220, bands: ['#c0392b', '#c0392b', '#6b4423', '#d4af37'] },
  'R1K': { kind: 'resistor', type: 'R1K', title: '1kΩ', value: 1000, bands: ['#6b4423', '#111111', '#c0392b', '#d4af37'] },
  'R4K7': { kind: 'resistor', type: 'R4K7', title: '4.7kΩ', value: 4700, bands: ['#f1c40f', '#7b3f00', '#c0392b', '#d4af37'] },
  'R10K': { kind: 'resistor', type: 'R10K', title: '10kΩ', value: 10000, bands: ['#6b4423', '#111111', '#f39c12', '#d4af37'] },

  'LEDR': { kind: 'led', type: 'LEDR', title: 'LED red', color: '#ff3b30', vf: 1.8 },
  'LEDG': { kind: 'led', type: 'LEDG', title: 'LED green', color: '#2fd45c', vf: 2.1 },
  'LEDY': { kind: 'led', type: 'LEDY', title: 'LED yellow', color: '#ffcc00', vf: 2.0 },
  'LEDB': { kind: 'led', type: 'LEDB', title: 'LED blue', color: '#3f8bff', vf: 3.0 }
};

export const LIBRARY = [
  { group: '74xx DIP-14', items: ['7408', '7432', '7400', '7486', '7402', '7404'] },
  { group: 'Resistors', items: ['R220', 'R1K', 'R4K7', 'R10K'] },
  { group: 'LEDs', items: ['LEDR', 'LEDG', 'LEDY', 'LEDB'] }
];

// ---- geometry -----------------------------------------------------------
// A part's pins map to breadboard holes. row 4 = row "e" (just above the
// centre channel), row 5 = row "f" (just below it).
export function partPins(part) {
  const def = CATALOG[part.type];
  if (!def) return [];
  if (def.kind === 'ic') {
    const out = [];
    for (let p = 1; p <= 7; p++) out.push({ pin: p, row: 4, col: part.col + p - 1 });
    for (let p = 8; p <= 14; p++) out.push({ pin: p, row: 5, col: part.col + (14 - p) });
    return out;
  }
  if (def.kind === 'resistor') {
    return [{ pin: 1, row: part.row, col: part.col }, { pin: 2, row: part.row, col: part.col + 3 }];
  }
  if (def.kind === 'led') {
    return [{ pin: 1, row: part.row, col: part.col }, { pin: 2, row: part.row, col: part.col + 2 }];
  }
  return [];
}

export function partWidth(part) {
  const def = CATALOG[part.type];
  if (!def) return 1;
  if (def.kind === 'ic') return 7;
  if (def.kind === 'resistor') return 4;
  return 3;
}

// valid top-left positions for a part type
export function canPlaceAt(state, type, row, col) {
  const def = CATALOG[type];
  if (!def) return false;
  const w = def.kind === 'ic' ? 7 : def.kind === 'resistor' ? 4 : 3;
  if (col < 0 || col + w > COLS) return false;
  const rows = def.kind === 'ic' ? [4, 5] : [row];
  if (def.kind !== 'ic' && (row < 0 || row >= ROWS)) return false;
  const probe = { type, row, col };
  const pins = partPins(probe);
  const occupied = new Set();
  for (const p of state.parts) for (const q of partPins(p)) occupied.add(`${q.row}:${q.col}`);
  for (const p of pins) if (occupied.has(`${p.row}:${p.col}`)) return false;
  return true;
}

export function partLabel(part) {
  const def = CATALOG[part.type];
  return def ? def.title : part.type;
}
