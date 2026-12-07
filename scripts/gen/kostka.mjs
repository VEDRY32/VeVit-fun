#!/usr/bin/env node
/**
 * Generátor úrovní Kostky.
 *
 * Začne z náhodného ostrova dlaždic a postupně z něj ubírá a mění dlaždice
 * (díry, křehké, mosty se spínačem) tak, aby úroveň zůstala řešitelná
 * a nejkratší řešení se prodlužovalo. Výstup se ručně projde a vloží do
 * `packages/rules/src/kostka/levels.ts`; generátor tedy nepíše do repa sám.
 *
 *   node scripts/gen/kostka.mjs [počet] [seed]
 */
import { solveKostka, reachableCells } from '../../packages/rules/src/kostka/solver.ts';

const COUNT = Number(process.argv[2] ?? 24);
let seed = Number(process.argv[3] ?? 7);
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));

function makeIsland(w, h) {
  const g = Array.from({ length: h }, () => Array(w).fill(' '));
  const blobs = ri(3, 6);
  for (let b = 0; b < blobs; b++) {
    const bw = ri(3, 6), bh = ri(2, 5);
    const x0 = ri(1, w - bw - 1), y0 = ri(1, h - bh - 1);
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) g[y][x] = '#';
  }
  return g;
}

const toRows = (g) => g.map((r) => r.join(''));
const floorCells = (g) => {
  const out = [];
  g.forEach((r, y) => r.forEach((c, x) => { if (c === '#') out.push([x, y]); }));
  return out;
};

function generate(w, h, withBridges, withFragile) {
  const g = makeIsland(w, h);
  const cells = floorCells(g);
  if (cells.length < 12) return null;
  const [sx, sy] = cells[ri(0, cells.length - 1)];
  let [gx, gy] = cells[ri(0, cells.length - 1)];
  if (Math.abs(sx - gx) + Math.abs(sy - gy) < 4) return null;
  g[sy][sx] = '@';
  g[gy][gx] = 'o';
  let best = solveKostka(toRows(g));
  if (best.moves == null) return null;

  if (withBridges) {
    // Spínač na náhodné dlaždici, most na dvou sousedních dlaždicích.
    const fl = floorCells(g);
    const [bx, by] = fl[ri(0, fl.length - 1)];
    const horizontal = rand() < 0.5;
    const [cx, cy] = horizontal ? [bx + 1, by] : [bx, by + 1];
    if (g[cy]?.[cx] === '#') {
      const copy = g.map((r) => [...r]);
      copy[by][bx] = 'm';
      copy[cy][cx] = 'm';
      const sw = floorCells(copy);
      const [wx, wy] = sw[ri(0, sw.length - 1)];
      copy[wy][wx] = 's';
      const res = solveKostka(toRows(copy));
      if (res.moves != null && res.moves >= best.moves) {
        for (let y = 0; y < h; y++) g[y] = copy[y];
        best = res;
      }
    }
  }

  for (let iter = 0; iter < 260; iter++) {
    const fl = floorCells(g);
    if (fl.length < 10) break;
    const [x, y] = fl[ri(0, fl.length - 1)];
    const prev = g[y][x];
    g[y][x] = withFragile && rand() < 0.25 ? 'k' : ' ';
    const res = solveKostka(toRows(g), 60000);
    if (res.moves != null && res.moves >= best.moves) best = res;
    else g[y][x] = prev;
  }

  // Dlaždice, na které kostka nikdy nedosedne, jsou jen šum.
  const reach = reachableCells(toRows(g));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ('#kmMs'.includes(g[y][x]) && !reach.has(y * w + x)) g[y][x] = ' ';
    }
  }

  // Ořez prázdných okrajů na rámeček jedné buňky.
  let rows = toRows(g);
  const used = (r) => r.trim().length > 0;
  while (rows.length && !used(rows[0])) rows.shift();
  while (rows.length && !used(rows[rows.length - 1])) rows.pop();
  let left = Math.min(...rows.map((r) => r.search(/\S/)).filter((i) => i >= 0));
  let right = Math.max(...rows.map((r) => r.trimEnd().length));
  rows = rows.map((r) => ' ' + r.slice(left, right) + ' ');
  const blank = ' '.repeat(rows[0].length);
  rows = [blank, ...rows, blank];
  const final = solveKostka(rows);
  if (final.moves == null) return null;
  return { rows, moves: final.moves, explored: final.explored };
}

const NAMES = [
  'Schody', 'Klikatka', 'Přívoz', 'Okno', 'Hrad', 'Vlnolam', 'Most přes nic', 'Ostruha',
  'Pastička', 'Kolotoč', 'Úžlabina', 'Dvojí dno', 'Šachovnice', 'Hřeben', 'Brod',
  'Labyrint', 'Kladivo', 'Poloostrov', 'Výhybka', 'Rozcestí', 'Kotva', 'Střecha',
  'Mělčina', 'Přístav', 'Vyhlídka', 'Zub', 'Křižovatka', 'Souostroví', 'Pevnost', 'Vrchol',
];

const found = [];
let attempts = 0;
while (found.length < COUNT * 4 && attempts < 4000) {
  attempts++;
  const w = ri(11, 15), h = ri(8, 10);
  const lvl = generate(w, h, rand() < 0.45, rand() < 0.6);
  if (lvl && lvl.moves >= 9 && lvl.moves <= 45) found.push(lvl);
}
// Rozprostřít obtížnost: seřadit podle délky řešení a vybrat rovnoměrně.
found.sort((a, b) => a.moves - b.moves || a.explored - b.explored);
const picked = [];
for (let i = 0; i < COUNT; i++) picked.push(found[Math.floor((i * (found.length - 1)) / Math.max(1, COUNT - 1))]);

const out = picked.map((l, i) => `  {\n    name: '${NAMES[i % NAMES.length]}',\n    par: ${l.moves},\n    rows: [\n${l.rows.map((r) => `      '${r}',`).join('\n')}\n    ],\n  },`).join('\n');
console.log(out);
console.error(`vygenerováno ${found.length} kandidátů z ${attempts} pokusů; délky: ${picked.map((l) => l.moves).join(', ')}`);
