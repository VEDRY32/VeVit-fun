#!/usr/bin/env node
/**
 * Generátor úrovní plošinovek z boku (Super skokan, Nájezdník).
 *
 * Drží se bezpečných mezí fyziky ze `packages/rules/src/platform`:
 * propast nejvýš 4 dlaždice (skok jich přeletí ~7), plošina nejvýš
 * 4 dlaždice nad zemí (skok vynese ~7). Výstup se vkládá do levels.ts.
 *
 *   node scripts/gen/plosinovka.mjs skokan|najezdnik počet seed
 */
const [kind = 'skokan', countArg = '8', seedArg = '5'] = process.argv.slice(2);
let seed = Number(seedArg);
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));

const H = 10;
const GROUND = 8;
const STAND = 7;

function level(difficulty, opts) {
  const W = 56 + difficulty * 6;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const cave = opts.cave;
  if (cave) {
    for (let x = 0; x < W; x++) { g[0][x] = '#'; g[H - 1][x] = '#'; }
  }
  // Zem po úsecích s propastmi.
  let x = 0;
  const groundSegs = [];
  while (x < W) {
    const len = x === 0 ? ri(8, 11) : ri(Math.max(4, 10 - difficulty), 13 - Math.floor(difficulty / 2));
    const end = Math.min(W, x + len);
    groundSegs.push([x, end]);
    for (let i = x; i < end; i++) g[GROUND][i] = '#';
    x = end;
    if (x >= W - 8) {
      for (let i = x; i < W; i++) g[GROUND][i] = '#';
      groundSegs[groundSegs.length - 1][1] = W;
      break;
    }
    const gap = ri(2, Math.min(4, 2 + Math.floor(difficulty / 2)));
    if (cave || opts.spikePits) for (let i = x; i < x + gap; i++) { g[GROUND][i] = '#'; g[STAND][i] = '^'; }
    x += gap;
  }
  if (cave) for (let xx = 0; xx < W; xx++) if (g[GROUND][xx] === '.') g[GROUND][xx] = '#';

  // Plošiny s odměnami.
  for (let px = 6; px < W - 8; px += ri(7, 11)) {
    const len = ri(3, 5);
    const row = ri(STAND - 4, STAND - 2);
    for (let i = px; i < Math.min(W - 2, px + len); i++) g[row][i] = '=';
    const reward = opts.rewards[ri(0, opts.rewards.length - 1)];
    const count = reward === 'o' ? Math.min(len, 3) : 1;
    for (let i = 0; i < count; i++) if (row - 1 >= 1) g[row - 1][px + i + (len > count ? 1 : 0)] = reward;
    // Druhé patro nad vyššími plošinami.
    if (difficulty >= 3 && row <= STAND - 3 && rand() < 0.5 && row - 3 >= 1) {
      const r2 = row - 3;
      for (let i = px + 2; i < Math.min(W - 2, px + 2 + len); i++) g[r2][i] = '=';
      if (r2 - 1 >= 1) g[r2 - 1][px + 3] = opts.rewards[0];
    }
  }

  // Nepřátelé a trny na zemi (ne u startu, ne v cíli).
  for (const [a, b] of groundSegs) {
    for (let i = Math.max(a + 1, 10); i < Math.min(b - 1, W - 6); i++) {
      if (g[STAND][i] !== '.') continue;
      const r = rand();
      if (r < 0.05 + difficulty * 0.012) g[STAND][i] = opts.enemies[ri(0, opts.enemies.length - 1)];
      else if (!cave && r < 0.07 + difficulty * 0.016 && b - a > 6 && g[STAND][i - 1] === '.' && g[STAND][i + 1] === '.') g[STAND][i] = '^';
    }
  }
  // Každá úroveň má aspoň dva nepřátele.
  let enemies = g[STAND].filter((c) => opts.enemies.includes(c)).length;
  for (let tries = 0; enemies < 2 && tries < 200; tries++) {
    const i = ri(12, W - 8);
    if (g[STAND][i] === '.' && g[GROUND][i] === '#') { g[STAND][i] = opts.enemies[0]; enemies++; }
  }
  g[STAND][0] = '@';
  g[STAND][W - 2] = opts.goal;
  return g.map((r) => r.join(''));
}

const configs = {
  skokan: {
    names: ['Louka', 'Kopečky', 'Mlýnský náhon', 'Pod hradem', 'Sluneční skály', 'Lom', 'Bažina', 'Zámecký park', 'Vrcholky', 'Hvězdná cesta'],
    opts: (d) => ({ rewards: ['o'], enemies: d < 2 ? ['e'] : ['e', 's'], goal: 'F', cave: false, spikePits: d >= 5 }),
  },
  najezdnik: {
    names: ['Výsadek', 'Skladiště', 'Reaktor', 'Hangár', 'Doly', 'Chladírna', 'Velín', 'Vysílač', 'Jádro', 'Únik'],
    opts: (d) => ({ rewards: ['n', 'h', 'n'], enemies: d < 2 ? ['v'] : ['v', 'v', 't'], goal: 'X', cave: d % 2 === 1, spikePits: true }),
  },
};

const cfg = configs[kind];
const count = Number(countArg);
const out = [];
for (let i = 0; i < count; i++) {
  const d = Math.min(7, 1 + Math.floor((i * 7) / Math.max(1, count - 1)));
  const rows = level(d, cfg.opts(d));
  out.push(`  {\n    name: '${cfg.names[i % cfg.names.length]}',\n    rows: [\n${rows.map((r) => `      '${r}',`).join('\n')}\n    ],\n  },`);
}
console.log(out.join('\n'));
