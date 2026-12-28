import { describe, expect, it } from 'vitest';
import { createOhenVoda, TILE, type OhenVodaGame } from '../game.js';
import { BIT } from '../../input-bits.js';

type Who = 'ohen' | 'voda';
/** Fáze: kdo kam jde (sloupec dlaždice); `hold` = druhý mezitím stojí. */
type Phase = { who: Who; to: number; jumpAt?: number[] };

const col = (g: OhenVodaGame, who: Who): number => Math.floor((g.state[who].body.x + g.state[who].body.w / 2) / TILE);

/**
 * Jednoduchý robot: jde ke sloupci, a když se zasekne (nebo je na
 * vyznačeném sloupci), skočí. Skok se drží pár snímků, ať je plný.
 */
function play(level: number, phases: Phase[]): OhenVodaGame {
  const g = createOhenVoda('bot', level);
  for (let i = 0; i < 30; i++) g.step(0, 0);
  for (const ph of phases) {
    let stuck = 0, lastX = -1, jumpHold = 0;
    for (let t = 0; t < 900; t++) {
      if (g.state.levelDone || g.state.failed) { if (process.env.TRACE) console.log(level, ph.who, 'END', col(g, ph.who), Math.floor((g.state[ph.who].body.y + 20) / TILE), g.state.failed); return g; }
      const hero = g.state[ph.who];
      const c = col(g, ph.who);
      const centered = Math.abs(hero.body.x + hero.body.w / 2 - (ph.to + 0.5) * TILE) < 4;
      if (centered && hero.body.onGround) break;
      let mask = (hero.body.x + hero.body.w / 2 < (ph.to + 0.5) * TILE) ? BIT.right : BIT.left;
      if (Math.abs(hero.body.x - lastX) < 0.2 && hero.body.onGround) stuck++; else stuck = 0;
      lastX = hero.body.x;
      if (jumpHold === 0 && hero.body.onGround && (stuck > 3 || ph.jumpAt?.includes(c))) jumpHold = 14;
      if (jumpHold > 0) { mask |= BIT.up; jumpHold--; }
      if (jumpHold === 0 && !hero.body.onGround) { /* pustit skok */ }
      g.step(ph.who === 'ohen' ? mask : 0, ph.who === 'voda' ? mask : 0);
    }
    for (let i = 0; i < 20; i++) g.step(0, 0);
    if (process.env.TRACE) console.log(level, ph.who, '->', ph.to, 'at', col(g, ph.who), Math.floor((g.state[ph.who].body.y + 20) / TILE), 'failed', g.state.failed);
  }
  for (let i = 0; i < 60 && !g.state.levelDone && !g.state.failed; i++) g.step(0, 0);
  return g;
}

describe('Oheň a Voda — všechny úrovně jdou dohrát', () => {
  it('Seznámení, Přes žíravinu a Brána', () => {
    for (const [level, phases] of [
      [0, [{ who: 'ohen', to: 6 }, { who: 'ohen', to: 3 }, { who: 'voda', to: 13 }, { who: 'voda', to: 20 }]],
      [1, [{ who: 'ohen', to: 4 }, { who: 'ohen', to: 5 }, { who: 'voda', to: 18 }, { who: 'voda', to: 16 }]],
      [2, [{ who: 'ohen', to: 5 }, { who: 'ohen', to: 4 }, { who: 'voda', to: 15 }, { who: 'voda', to: 19 }]],
    ] as [number, Phase[]][]) expect(play(level, phases).state.levelDone, String(level)).toBe(true);
  });

  it('Výměna stran', () => {
    const g = play(3, [{ who: 'voda', to: 17, jumpAt: [5] }, { who: 'voda', to: 16 }, { who: 'ohen', to: 7, jumpAt: [18] }, { who: 'ohen', to: 5 }]);
    expect({ done: g.state.levelDone, failed: g.state.failed }).toEqual({ done: true, failed: false });
  });

  it('Podrž mi bránu', () => {
    const g = play(4, [{ who: 'ohen', to: 9 }, { who: 'voda', to: 18 }, { who: 'ohen', to: 2 }]);
    expect({ done: g.state.levelDone, failed: g.state.failed }).toEqual({ done: true, failed: false });
  });

  it('Výstup', () => {
    const g = play(5, [
      { who: 'ohen', to: 3, jumpAt: [5] }, { who: 'ohen', to: 7, jumpAt: [4] }, { who: 'ohen', to: 12, jumpAt: [8] }, { who: 'ohen', to: 6, jumpAt: [10] },
      { who: 'voda', to: 20, jumpAt: [18] }, { who: 'voda', to: 16, jumpAt: [19] }, { who: 'voda', to: 11, jumpAt: [15] }, { who: 'voda', to: 17, jumpAt: [13] },
    ]);
    expect({ done: g.state.levelDone, failed: g.state.failed, o: col(g, 'ohen'), v: col(g, 'voda'), oy: Math.round(g.state.ohen.body.y / TILE), vy: Math.round(g.state.voda.body.y / TILE) }).toMatchObject({ done: true, failed: false });
  });

  it('Bedna na stráži', () => {
    const g = play(6, [{ who: 'voda', to: 10 }, { who: 'voda', to: 19, jumpAt: [11, 15] }, { who: 'ohen', to: 16 }, { who: 'ohen', to: 13 }, { who: 'voda', to: 21 }]);
    expect({ done: g.state.levelDone, failed: g.state.failed }).toEqual({ done: true, failed: false });
  });

  it('Schod navíc', () => {
    const g = play(7, [{ who: 'voda', to: 10 }, { who: 'voda', to: 18, jumpAt: [13] }, { who: 'ohen', to: 14 }, { who: 'ohen', to: 13 }, { who: 'voda', to: 21 }]);
    expect({ done: g.state.levelDone, failed: g.state.failed }).toEqual({ done: true, failed: false });
  });
});
