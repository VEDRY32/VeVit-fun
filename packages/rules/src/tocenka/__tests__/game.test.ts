import { describe, expect, it } from 'vitest';
import { createTocenka, rotate90 } from '../index.js';

describe('Točenka', () => {
  it('nová kostka je složená', () => {
    for (const n of [2, 3, 4]) expect(createTocenka(n).isSolved()).toBe(true);
  });

  it('počet kostiček a nálepek sedí', () => {
    const c = createTocenka(3);
    expect(c.state.cubies).toHaveLength(26);
    expect(c.state.cubies.reduce((s, q) => s + q.stickers.length, 0)).toBe(54);
    expect(createTocenka(4).state.cubies).toHaveLength(56);
  });

  it('čtyři stejná otočení vrátí kostku do původního stavu', () => {
    const c = createTocenka(3);
    for (let i = 0; i < 4; i++) c.turn({ axis: 1, layer: 2, dir: 1 });
    expect(c.isSolved()).toBe(true);
  });

  it('jedno otočení kostku rozloží, opačné ji složí', () => {
    const c = createTocenka(3);
    c.turn({ axis: 0, layer: -2, dir: 1 });
    expect(c.state.solved).toBe(false);
    c.turn({ axis: 0, layer: -2, dir: -1 });
    expect(c.state.solved).toBe(true);
  });

  it('otočení prostřední vrstvy celé kostky (všechny tři) je jen pootočení — stále složeno', () => {
    const c = createTocenka(3);
    for (const layer of [-2, 0, 2]) c.turn({ axis: 2, layer, dir: -1 });
    expect(c.isSolved()).toBe(true);
  });

  it('zamíchání je deterministické a dá nesložený stav', () => {
    const a = createTocenka(3);
    const b = createTocenka(3);
    a.scramble('den');
    b.scramble('den');
    expect(a.isSolved()).toBe(false);
    expect(JSON.stringify(a.state.cubies)).toBe(JSON.stringify(b.state.cubies));
  });

  it('krok zpět vrací tahy', () => {
    const c = createTocenka(2);
    c.turn({ axis: 1, layer: 1, dir: 1 });
    c.turn({ axis: 0, layer: -1, dir: -1 });
    c.undo();
    c.undo();
    expect(c.isSolved()).toBe(true);
  });

  it('rotace je pravotočivá a čtyřikrát dává identitu', () => {
    expect(rotate90([1, 0, 0], 2, 1)).toEqual([0, 1, 0]);
    let v: [number, number, number] = [1, 2, 3];
    for (let i = 0; i < 4; i++) v = rotate90(v, 1, -1);
    expect(v).toEqual([1, 2, 3]);
  });
});
