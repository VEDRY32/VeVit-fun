#!/usr/bin/env node
/**
 * Generátor úrovní Skladníka — „hra pozpátku".
 *
 * Bedny začnou na cílech a skladník je náhodně *tahá* (opačný tah k
 * tlačení). Co takhle vznikne, jde vždycky vyřešit. Řešič pak spočítá
 * nejmenší počet posunů a slabé úrovně se zahodí. Výstup jde do
 * `packages/rules/src/skladnik/levels.ts`.
 *
 *   node scripts/gen/skladnik.mjs [počet] [seed] > levels.ts
 */
import { parseLevel, solveSkladnik } from '../../packages/rules/src/skladnik/solver.ts';

const COUNT = Number(process.argv[2] ?? 30);
let seed = Number(process.argv[3] ?? 11);
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const int = (a, b) => a + Math.floor(rand() * (b - a));

function room(w, h) {
  const g = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g.push(x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : ' ');
  // Pár vnitřních zdí: krátké výstupky a sloupky.
  const blocks = int(Math.floor((w * h) / 12), Math.floor((w * h) / 7));
  for (let k = 0; k < blocks; k++) {
    const x = int(1, w - 1), y = int(1, h - 1);
    g[y * w + x] = '#';
    if (rand() < 0.5) { const nx = x + (rand() < 0.5 ? 1 : 0), ny = y + (rand() < 0.5 ? 0 : 1); if (nx < w - 1 && ny < h - 1) g[ny * w + nx] = '#'; }
  }
  return g;
}

function connected(g, w) {
  const free = g.map((c, i) => (c !== '#' ? i : -1)).filter((i) => i >= 0);
  if (free.length === 0) return false;
  const seen = new Set([free[0]]);
  const st = [free[0]];
  while (st.length) { const p = st.pop(); for (const d of [1, -1, w, -w]) { const q = p + d; if (g[q] !== '#' && !seen.has(q)) { seen.add(q); st.push(q); } } }
  return seen.size === free.length;
}

function generate(w, h, nBoxes, steps) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const g = room(w, h);
    if (!connected(g, w)) continue;
    const free = g.map((c, i) => (c === ' ' ? i : -1)).filter((i) => i >= 0);
    const pick = () => free[int(0, free.length)];
    const goals = new Set();
    while (goals.size < nBoxes) goals.add(pick());
    let boxes = [...goals];
    let player = pick();
    while (goals.has(player)) player = pick();
    const D = [1, -1, w, -w];
    for (let s = 0; s < steps; s++) {
      const d = D[int(0, 4)];
      const to = player + d;
      if (g[to] === '#' || boxes.includes(to)) continue;
      // Tah: bedna za zády jde se skladníkem.
      const behind = player - d;
      const bi = boxes.indexOf(behind);
      if (bi >= 0 && rand() < 0.65) boxes[bi] = player;
      player = to;
    }
    if (boxes.filter((b) => goals.has(b)).length > Math.floor(nBoxes / 2)) continue;
    const rows = [];
    for (let y = 0; y < h; y++) {
      let r = '';
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const goal = goals.has(i), box = boxes.includes(i);
        r += g[i] === '#' ? '#' : i === player ? (goal ? '+' : '@') : box ? (goal ? '*' : '$') : goal ? '.' : ' ';
      }
      rows.push(r);
    }
    const pushes = solveSkladnik(parseLevel(rows), 300000);
    if (pushes < 0) continue;
    return { rows, pushes };
  }
  return null;
}

const out = [];
const plan = [];
for (let i = 0; i < COUNT; i++) {
  const t = i / COUNT;
  plan.push({ w: 6 + Math.round(t * 3), h: 6 + Math.round(t * 2), boxes: 2 + Math.round(t * 2.4), steps: 120 + Math.round(t * 600), min: 5 + Math.round(t * 14) });
}
const NAMES = ['Sklípek', 'Komora', 'Spíž', 'Kůlna', 'Sklad', 'Půda', 'Stodola', 'Garáž', 'Dílna', 'Hala', 'Přístav', 'Nádraží', 'Pošta', 'Mlýn', 'Pivovar', 'Sýpka', 'Hangár', 'Doky', 'Rampa', 'Depo', 'Archiv', 'Trezor', 'Bludiště', 'Labyrint', 'Kobka', 'Podkroví', 'Sklepení', 'Překladiště', 'Terminál', 'Velkosklad'];
for (const [i, p] of plan.entries()) {
  let best = null;
  for (let k = 0; k < 120; k++) {
    const lvl = generate(p.w, p.h, p.boxes, p.steps);
    if (lvl && (!best || lvl.pushes > best.pushes)) best = lvl;
    if (best && best.pushes >= p.min) break;
  }
  if (!best || best.pushes < 3) { console.error('úroveň', i, 'se nepovedla'); continue; }
  out.push({ name: NAMES[i % NAMES.length], rows: best.rows, par: best.pushes });
  console.error(i, best.pushes);
}
console.log(`/**
 * Úrovně Skladníka — vygenerované \`scripts/gen/skladnik.mjs\` (hra pozpátku)
 * a ověřené řešičem. \`par\` je nejmenší počet posunů beden.
 */

export interface SkladnikLevel { name: string; rows: string[]; par: number }

export const LEVELS: SkladnikLevel[] = [
${out.map((l) => `  { name: '${l.name}', par: ${l.par}, rows: [\n${l.rows.map((r) => `    '${r}',`).join('\n')}\n  ] },`).join('\n')}
];`);
