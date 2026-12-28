import { describe, it, expect } from 'vitest';
import { createHledacMin, DIFFICULTIES, type HledacGame } from '../game.js';

const countMines = (game: HledacGame): number => game.state.mines.filter(Boolean).length;

/** Najde pole, které po prvním odkrytí zůstalo skryté. */
function hiddenCell(game: HledacGame): { x: number; y: number; index: number } {
  const index = game.state.cells.findIndex((c) => c === 'hidden');
  if (index === -1) throw new Error('Všechna pole jsou odkrytá — test potřebuje jiné zadání.');
  return { x: index % game.config.width, y: Math.floor(index / game.config.width), index };
}

describe('Hledač min — rozmístění', () => {
  it('obtížnosti mají zadané rozměry a počty min', () => {
    expect(DIFFICULTIES.zacatecnik).toEqual({ width: 9, height: 9, mines: 10 });
    expect(DIFFICULTIES.pokrocily).toEqual({ width: 16, height: 16, mines: 40 });
    expect(DIFFICULTIES.expert).toEqual({ width: 30, height: 16, mines: 99 });
  });

  it('miny se rozmístí až po prvním kliknutí', () => {
    const game = createHledacMin('start');
    expect(game.state.started).toBe(false);
    expect(countMines(game)).toBe(0);
    game.reveal(4, 4);
    expect(game.state.started).toBe(true);
    expect(countMines(game)).toBe(10);
  });

  it('první kliknutí je bezpečné včetně celého okolí', () => {
    // Sto různých seedů — kdyby byla pojistka děravá, projeví se to.
    for (let i = 0; i < 100; i++) {
      const game = createHledacMin(`bezpecne-${i}`);
      game.reveal(4, 4);
      expect(game.state.over).toBe(false);
      const first = game.index(4, 4);
      expect(game.state.mines[first]).toBe(false);
      for (const n of game.neighbours(first)) {
        expect(game.state.mines[n]).toBe(false);
      }
      // Bezpečné okolí navíc znamená, že první pole má vždy nulu.
      expect(game.state.counts[first]).toBe(0);
    }
  });

  it('stejný seed dá stejné rozmístění', () => {
    const a = createHledacMin('stejne');
    const b = createHledacMin('stejne');
    a.reveal(3, 3);
    b.reveal(3, 3);
    expect(a.state.mines).toEqual(b.state.mines);
  });

  it('počet min v okolí sedí s rozmístěním', () => {
    const game = createHledacMin('pocty', { width: 12, height: 12, mines: 20 });
    game.reveal(5, 5);
    for (let i = 0; i < 12 * 12; i++) {
      if (game.state.mines[i]) {
        expect(game.state.counts[i]).toBe(-1);
      } else {
        expect(game.state.counts[i]).toBe(game.neighbours(i).filter((n) => game.state.mines[n]).length);
      }
    }
  });

  it('nikdy nezadá víc min, než kolik zbývá bezpečných polí', () => {
    const game = createHledacMin('moc-min', { width: 5, height: 5, mines: 999 });
    game.reveal(2, 2);
    expect(countMines(game)).toBe(25 - 9);
  });
});

describe('Hledač min — odkrývání', () => {
  it('prázdné pole se rozlije do okolí', () => {
    const game = createHledacMin('rozliti', { width: 16, height: 16, mines: 10 });
    game.reveal(8, 8);
    expect(game.state.revealedCount).toBeGreaterThan(1);
  });

  it('vlajka brání odkrytí', () => {
    const game = createHledacMin('vlajka');
    game.reveal(4, 4);
    const target = hiddenCell(game);
    game.toggleFlag(target.x, target.y);
    const before = game.state.revealedCount;
    game.reveal(target.x, target.y);
    expect(game.state.revealedCount).toBe(before);
    expect(game.state.cells[target.index]).toBe('flagged');
  });

  it('vlajka se přepíná tam a zpět', () => {
    const game = createHledacMin('prepinani');
    game.reveal(4, 4);
    const target = hiddenCell(game);
    game.toggleFlag(target.x, target.y);
    expect(game.state.cells[target.index]).toBe('flagged');
    expect(game.state.flagsUsed).toBe(1);
    game.toggleFlag(target.x, target.y);
    expect(game.state.cells[target.index]).toBe('hidden');
    expect(game.state.flagsUsed).toBe(0);
  });

  it('otazník je třetí stav, když je zapnutý', () => {
    const game = createHledacMin('otaznik', { questionMarks: true });
    game.reveal(4, 4);
    const target = hiddenCell(game);
    game.toggleFlag(target.x, target.y);
    game.toggleFlag(target.x, target.y);
    expect(game.state.cells[target.index]).toBe('question');
    game.toggleFlag(target.x, target.y);
    expect(game.state.cells[target.index]).toBe('hidden');
  });

  it('odkrytí miny hru ukončí a označí místo výbuchu', () => {
    const game = createHledacMin('vybuch', { width: 10, height: 10, mines: 15 });
    game.reveal(5, 5);
    const mineIndex = game.state.mines.findIndex(Boolean);
    game.reveal(mineIndex % 10, Math.floor(mineIndex / 10));
    expect(game.state.over).toBe(true);
    expect(game.state.won).toBe(false);
    expect(game.state.explodedAt).toBe(mineIndex);
  });

  it('odkrytí všech bezpečných polí je výhra', () => {
    const game = createHledacMin('vyhra', { width: 8, height: 8, mines: 5 });
    game.reveal(4, 4);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (!game.state.mines[game.index(x, y)]) game.reveal(x, y);
      }
    }
    expect(game.state.won).toBe(true);
    expect(game.state.over).toBe(true);
  });

  it('po konci hry už nejde nic odkrýt', () => {
    const game = createHledacMin('po-konci', { width: 10, height: 10, mines: 15 });
    game.reveal(5, 5);
    const target = hiddenCell(game);
    const mineIndex = game.state.mines.findIndex(Boolean);
    game.reveal(mineIndex % 10, Math.floor(mineIndex / 10));
    const revealed = game.state.revealedCount;
    game.reveal(target.x, target.y);
    expect(game.state.revealedCount).toBe(revealed);
  });
});

describe('Hledač min — hromadné odkrytí', () => {
  it('odkryje okolí, když počet vlajek sedí', () => {
    const game = createHledacMin('chord', { width: 10, height: 10, mines: 12 });
    game.reveal(5, 5);
    // Najdi odkryté číslo a označ všechny miny v jeho okolí.
    const numbered = game.state.cells.findIndex(
      (c, i) => c === 'revealed' && game.state.counts[i]! > 0,
    );
    if (numbered === -1) return;
    for (const n of game.neighbours(numbered)) {
      if (game.state.mines[n]) game.toggleFlag(n % 10, Math.floor(n / 10));
    }
    const before = game.state.revealedCount;
    game.chord(numbered % 10, Math.floor(numbered / 10));
    expect(game.state.revealedCount).toBeGreaterThanOrEqual(before);
    expect(game.state.over).toBe(false);
  });

  it('nic neudělá, když počet vlajek nesedí', () => {
    const game = createHledacMin('chord-nesedi', { width: 10, height: 10, mines: 12 });
    game.reveal(5, 5);
    const numbered = game.state.cells.findIndex(
      (c, i) => c === 'revealed' && game.state.counts[i]! > 0,
    );
    if (numbered === -1) return;
    const before = game.state.revealedCount;
    game.chord(numbered % 10, Math.floor(numbered / 10));
    expect(game.state.revealedCount).toBe(before);
  });
});


describe('Hledač min — čas', () => {
  it('čas běží až od prvního odkrytí', () => {
    const game = createHledacMin('cas');
    for (let i = 0; i < 60; i++) game.tick();
    expect(game.elapsedMs()).toBe(0);
    game.reveal(4, 4);
    for (let i = 0; i < 60; i++) game.tick();
    expect(game.elapsedMs()).toBe(1000);
  });
});

describe('prohra', () => {
  it('odkryje všechny miny a označí vlajky vedle', () => {
    const game = createHledacMin('seed-prohra', {
      width: 5, height: 5, mines: 3, noGuessing: false, questionMarks: false,
    });
    // První odkrytí rozmístí miny; teprve pak víme, kde jsou.
    game.reveal(0, 0);
    const mines = game.state.mines
      .map((mine, i) => (mine ? i : -1))
      .filter((i) => i >= 0);
    expect(mines.length).toBe(3);

    // Vlajka na bezpečné pole, které hráč odhadl špatně.
    const safe = game.state.cells.findIndex((cell, i) => cell === 'hidden' && !game.state.mines[i]);
    expect(safe).toBeGreaterThanOrEqual(0);
    game.toggleFlag(safe % 5, Math.floor(safe / 5));

    const boom = mines[0]!;
    game.reveal(boom % 5, Math.floor(boom / 5));

    expect(game.state.over).toBe(true);
    for (const mine of mines) expect(game.state.cells[mine]).toBe('revealed');
    expect(game.state.cells[safe]).toBe('wrongFlag');
  });
});

describe('bez hádání na větším počtu zadání', () => {
  /** Nezávislý řešitel: jen základní pravidla a porovnání dvou čísel. */
  const finish = (seed: string, difficulty: 'zacatecnik' | 'pokrocily'): boolean => {
    const game = createHledacMin(seed, { ...DIFFICULTIES[difficulty], noGuessing: true });
    const { width } = game.config;
    game.reveal(4, 4);
    for (let guard = 0; guard < 2000 && !game.state.over; guard++) {
      const facts = [];
      let safe = -1;
      for (let i = 0; i < game.state.cells.length; i++) {
        if (game.state.cells[i] !== 'revealed' || game.state.counts[i]! <= 0) continue;
        const around = game.neighbours(i);
        const cells = around.filter((n) => game.state.cells[n] === 'hidden');
        const mines = game.state.counts[i]! - around.filter((n) => game.state.cells[n] === 'flagged').length;
        if (cells.length > 0) facts.push({ cells, mines });
      }
      const apply = (cells: number[], mines: number): boolean => {
        if (cells.length === 0) return false;
        if (mines === 0) { safe = cells[0]!; return true; }
        if (mines === cells.length) { for (const n of cells) game.toggleFlag(n % width, Math.floor(n / width)); return true; }
        return false;
      };
      let moved = facts.some((f) => apply(f.cells, f.mines));
      for (const a of facts) {
        if (moved) break;
        for (const b of facts) {
          if (a === b || !a.cells.every((n) => b.cells.includes(n))) continue;
          if (apply(b.cells.filter((n) => !a.cells.includes(n)), b.mines - a.mines)) { moved = true; break; }
        }
      }
      if (!moved) return false;
      if (safe >= 0) game.reveal(safe % width, Math.floor(safe / width));
    }
    return game.state.won;
  };

  it('dvě stě malých a čtyřicet velkých polí jde dohrát čistou logikou', () => {
    for (let i = 0; i < 200; i++) expect(finish(`male-${i}`, 'zacatecnik'), `male-${i}`).toBe(true);
    for (let i = 0; i < 40; i++) expect(finish(`velke-${i}`, 'pokrocily'), `velke-${i}`).toBe(true);
  });
});
