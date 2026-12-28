import { describe, it, expect } from 'vitest';
import {
  createKulickodraha, TRACK_COLS, ROWS_AHEAD, DEATH_Y, MIN_X, MAX_X, CAMERA_LOOKAHEAD,
  columnAtX, columnCenterX, moveBall, LIP, type BallMotion,
} from '../game.js';
import { BIT } from '../../input-bits.js';

describe('Kuličkodráha — generování dráhy', () => {
  it('vygeneruje dopředu dost řádků na vykreslení', () => {
    const game = createKulickodraha('start');
    expect(game.state.rows.length).toBeGreaterThanOrEqual(ROWS_AHEAD);
    for (const row of game.state.rows) expect(row).toHaveLength(TRACK_COLS);
  });

  it('prvních 35 řádků je vždy plných — bezpečný start', () => {
    const game = createKulickodraha('bezpecny-start');
    for (let r = 0; r < 35; r++) {
      expect(game.state.rows[r]).toEqual(Array(TRACK_COLS).fill(true));
    }
  });

  it('stejný seed dá stejnou dráhu', () => {
    const rowsFor = (seed: string): string => {
      const game = createKulickodraha(seed);
      for (let i = 0; i < 200; i++) game.step(0);
      return JSON.stringify(game.state.rows.slice(0, 100));
    };
    expect(rowsFor('shoda')).toBe(rowsFor('shoda'));
  });

  it('různé seedy dají různou dráhu za bezpečnou zónou', () => {
    const rowsFor = (seed: string): string => {
      const game = createKulickodraha(seed);
      return JSON.stringify(game.state.rows.slice(35, 80));
    };
    expect(rowsFor('seed-a')).not.toBe(rowsFor('seed-b'));
  });

  it('skóre roste, dokud hra běží', () => {
    const game = createKulickodraha('skore');
    let last = 0;
    for (let i = 0; i < 300; i++) {
      game.step(0);
      expect(game.state.score).toBeGreaterThanOrEqual(last);
      last = game.state.score;
    }
    expect(last).toBeGreaterThan(0);
  });

  it('rychlost roste ke stropu', () => {
    const game = createKulickodraha('rychlost');
    // Plná dráha — test míří na vzorec rychlosti, ne na přežití mezer.
    game.state.rows = Array.from({ length: 20000 }, () => Array(TRACK_COLS).fill(true));
    for (let i = 0; i < 20000; i++) game.step(0);
    expect(game.state.speed).toBeCloseTo(0.5, 1);
  });
});

/**
 * Dráha je vykreslená vycentrovaná na nule: dlaždice `j` zabírá herní x od
 * `j-3.5` do `j-2.5`, takže její střed leží na `j-3`. Kolize musí sahat na
 * tentýž sloupec, nad kterým kulička opravdu je — jinak hráč propadne
 * viditelně pevnou dlaždicí.
 */
describe('Kuličkodráha — souřadnice dráhy', () => {
  it('střed sloupce a sloupec pod polohou jsou navzájem opačné', () => {
    for (let j = 0; j < TRACK_COLS; j++) {
      expect(columnAtX(columnCenterX(j))).toBe(j);
    }
  });

  it('dráha je vycentrovaná na nule', () => {
    expect(columnCenterX(0)).toBe(-(TRACK_COLS - 1) / 2);
    expect(columnCenterX(TRACK_COLS - 1)).toBe((TRACK_COLS - 1) / 2);
  });

  it('kulička startuje uprostřed dráhy, ne na její hraně', () => {
    const game = createKulickodraha('start-uprostred');
    expect(game.state.x).toBe(0);
    expect(columnAtX(game.state.x)).toBe((TRACK_COLS - 1) / 2);
  });

  it('kulička nepropadne dlaždicí, která je pod ní vidět', () => {
    const game = createKulickodraha('pevna-dlazdice');
    // Pevný je jen ten jediný sloupec, nad kterým kulička opravdu stojí.
    // Kdyby kolize sáhla na kterýkoliv jiný, kulička propadne — a přesně
    // tak vypadá „hra se prohrála, i když jsem nikam nespadl".
    const under = columnAtX(game.state.x);
    const rows = Array.from({ length: 400 }, () => {
      const row = Array(TRACK_COLS).fill(false) as boolean[];
      row[under] = true;
      return row;
    });
    game.state.rows = rows;

    for (let i = 0; i < 600; i++) game.step(0);

    expect(game.state.over).toBe(false);
    expect(game.state.onGround).toBe(true);
  });

  it('díra přímo pod kuličkou ji naopak shodí', () => {
    const game = createKulickodraha('dira-pod-nohama');
    const under = columnAtX(game.state.x);
    const rows = Array.from({ length: 400 }, () => Array(TRACK_COLS).fill(true) as boolean[]);
    for (let r = 20; r < rows.length; r++) rows[r]![under] = false;
    game.state.rows = rows;

    let ticks = 0;
    while (!game.state.over && ticks < 2000) {
      game.step(0);
      ticks++;
    }
    expect(game.state.over).toBe(true);
  });
});

describe('Kuličkodráha — pohyb a skok', () => {
  it('řízení do stran posouvá kuličku a nepustí ji do nekonečna', () => {
    const game = createKulickodraha('rizeni');
    for (let i = 0; i < 500; i++) game.step(BIT.left);
    expect(game.state.x).toBeGreaterThanOrEqual(MIN_X);
    const afterLeft = game.state.x;

    const game2 = createKulickodraha('rizeni2');
    for (let i = 0; i < 500; i++) game2.step(BIT.right);
    expect(game2.state.x).toBeLessThanOrEqual(MAX_X);

    expect(afterLeft).toBeLessThan(game2.state.x);
  });

  it('mantinely jsou souměrné — dráha nemá jednu stranu delší', () => {
    expect(MIN_X).toBe(-MAX_X);
  });

  it('drženie skoku dá vyšší a delší skok než ťuknutí', () => {
    const solidRows = (): boolean[][] => Array.from({ length: 300 }, () => Array(TRACK_COLS).fill(true));

    const tapped = createKulickodraha('tap');
    tapped.state.rows = solidRows();
    tapped.step(BIT.a);
    tapped.step(0);
    let tapPeak = 0;
    let tapAirTicks = 0;
    while (!tapped.state.onGround && tapAirTicks < 200) {
      tapped.step(0);
      tapPeak = Math.max(tapPeak, tapped.state.y);
      tapAirTicks++;
    }

    const held = createKulickodraha('hold');
    held.state.rows = solidRows();
    let heldPeak = 0;
    let heldAirTicks = 0;
    held.step(BIT.a);
    while (!held.state.onGround && heldAirTicks < 200) {
      held.step(BIT.a);
      heldPeak = Math.max(heldPeak, held.state.y);
      heldAirTicks++;
    }

    expect(heldPeak).toBeGreaterThan(tapPeak);
    expect(heldAirTicks).toBeGreaterThan(tapAirTicks);
  });

  /**
   * Doba ve vzduchu sama o sobě nestačí — ta byla správná i tehdy, kdy skok
   * vynášel kuličku 29 dlaždic vysoko, tedy dávno mimo obraz. Hlídá se proto
   * výška v šířkách dlaždice, protože kamera je nízko nad dráhou.
   */
  it('skok zůstává v měřítku dráhy', () => {
    const peakOf = (hold: boolean): number => {
      const game = createKulickodraha('vyska');
      game.state.rows = Array.from({ length: 600 }, () => Array(TRACK_COLS).fill(true));
      game.step(BIT.a);
      let peak = 0;
      let ticks = 0;
      while (!game.state.onGround && ticks < 400) {
        game.step(hold ? BIT.a : 0);
        peak = Math.max(peak, game.state.y);
        ticks++;
      }
      return peak;
    };

    expect(peakOf(false)).toBeGreaterThan(0.6);
    expect(peakOf(false)).toBeLessThan(1.6);
    expect(peakOf(true)).toBeLessThan(2.5);
  });

  it('skok jde jen ze země, ne podruhé ve vzduchu', () => {
    const game = createKulickodraha('dvojskok');
    game.state.rows = Array.from({ length: 300 }, () => Array(TRACK_COLS).fill(true));
    game.step(BIT.a);
    game.step(0);
    const vyAfterFirstJump = game.state.vy;
    game.step(BIT.a); // druhý stisk ve vzduchu nesmí nic udělat
    expect(game.state.vy).toBeLessThanOrEqual(vyAfterFirstJump);
  });

  it('pád do mezery bez skoku ukončí hru', () => {
    const game = createKulickodraha('mezera');
    const col = columnAtX(game.state.x);
    const rows = Array.from({ length: 300 }, () => Array(TRACK_COLS).fill(true));
    // Mezera od bezpečné zóny dál, v celém sloupci pod hráčem.
    for (let r = 35; r < 100; r++) rows[r]![col] = false;
    game.state.rows = rows;

    let ticks = 0;
    while (!game.state.over && ticks < 2000) {
      game.step(0);
      ticks++;
    }
    expect(game.state.over).toBe(true);
    expect(game.state.y).toBeLessThan(DEATH_Y);
  });

  it('po konci hry se stav dál nemění', () => {
    const game = createKulickodraha('konec');
    game.state.over = true;
    const snapshot = JSON.stringify(game.state);
    game.step(BIT.a);
    expect(JSON.stringify(game.state)).toBe(snapshot);
  });

  it('stejný seed a stejné vstupy dají stejný běh', () => {
    const play = (): string => {
      const game = createKulickodraha('determinismus');
      for (let i = 0; i < 900; i++) {
        const mask = i % 90 < 20 ? BIT.left : i % 90 < 40 ? BIT.right : i % 150 === 0 ? BIT.a : 0;
        game.step(mask);
      }
      return JSON.stringify({
        x: Math.round(game.state.x * 1000),
        y: Math.round(game.state.y * 1000),
        z: Math.round(game.state.z * 1000),
        score: game.state.score,
        over: game.state.over,
      });
    };
    expect(play()).toBe(play());
  });
});

describe('vlastní generátor dráhy', () => {
  it.each(['a', 'b', 'c', 'den-1', 'den-2'])('dráha ze seedu %s jde projet (mezery i přesuny jsou v dosahu)', (seed) => {
    const game = createKulickodraha(seed);
    // Dráha se generuje dopředu; posuneme ji daleko, ať projde i těžší úseky.
    for (let i = 0; i < 60 && game.state.rows.length < 3000; i++) {
      game.state.z += 50;
      game.state.y = 0;
      game.step(0);
      game.state.over = false;
    }
    const rows = game.state.rows;
    let gap = 0;
    let lastTiles: number[] = [];
    for (const row of rows) {
      const tiles = row.flatMap((t, j) => (t ? [j] : []));
      if (tiles.length === 0) {
        gap++;
        expect(gap, `${seed}: mezera je moc dlouhá`).toBeLessThanOrEqual(5);
        continue;
      }
      if (lastTiles.length > 0) {
        const reach = gap === 0 ? 1 : 3;
        const ok = tiles.some((a) => lastTiles.some((b) => Math.abs(a - b) <= reach));
        expect(ok, `${seed}: navazující řádek je mimo dosah`).toBe(true);
      }
      gap = 0;
      lastTiles = tiles;
    }
    expect(rows.length).toBeGreaterThan(2500);
  });
});

describe('Kuličkodráha — propast', () => {
  it('kulička pod hranou dráhy se už nikdy nevrátí nahoru', () => {
    for (let n = 0; n < 20; n++) {
      const game = createKulickodraha(`propast-${n}`);
      let below = false;
      for (let i = 0; i < 20000 && !game.state.over; i++) {
        // Jen zatáčí, nikdy neskočí: dřív takhle „přežil" tisíce řádků.
        game.step(i % 40 < 20 ? BIT.left : BIT.right);
        if (game.state.y < -LIP) below = true;
        if (below) expect(game.state.y).toBeLessThan(-LIP);
      }
      expect(game.state.over).toBe(true);
    }
  });

  it('propadlá kulička se zastaví o čelo dlaždice a skóre jí neroste', () => {
    const game = createKulickodraha('celo');
    const rows = Array.from({ length: 200 }, () => Array(TRACK_COLS).fill(true) as boolean[]);
    for (let r = 20; r < 22; r++) rows[r] = Array(TRACK_COLS).fill(false);
    game.state.rows = rows;
    while (!game.state.over) game.step(0);
    expect(Math.floor(game.state.z) + CAMERA_LOOKAHEAD).toBe(21);
  });

  it('skok jde i těsně po opuštění hrany a stisk před dopadem se nezapomene', () => {
    const late = createKulickodraha('pozde');
    late.state.rows = Array.from({ length: 200 }, (_, i) => Array(TRACK_COLS).fill(i < 10) as boolean[]);
    while (late.state.onGround) late.step(0);
    late.step(0);
    late.step(BIT.a);
    expect(late.state.vy).toBeGreaterThan(0);

    const early = createKulickodraha('brzo');
    early.state.rows = Array.from({ length: 200 }, () => Array(TRACK_COLS).fill(true) as boolean[]);
    early.step(BIT.a);
    while (early.state.y > 0.25 || early.state.vy > 0) early.step(0);
    early.step(BIT.a);
    let jumpedAgain = false;
    for (let i = 0; i < 12; i++) { early.step(0); if (early.state.vy > 0) jumpedAgain = true; }
    expect(jumpedAgain).toBe(true);
  });
});

/**
 * Průchodnost se skutečnou fyzikou: prohledává se strom vstupů. Poloha podél
 * dráhy závisí jen na počtu kroků, takže všechny větve jdou krok za krokem spolu.
 *
 * Nahrazuje dřívějšího bota, který koukal jeden řádek dopředu a přežíval jen
 * díky tomu, že ho dráha z propasti vracela zpátky nahoru.
 */
const HOLD = 5;

/** Vstupy (každý na `HOLD` kroků), se kterými kulička dojede na `targetRow`; `null`, když cesta není. */
function findPath(seed: string, targetRow: number): number[] | null {
  const game = createKulickodraha(seed);
  /** Stačí najít jednu cestu, takže se drží jen omezený počet různých stavů. */
  const LIMIT = 160;
  type Node = BallMotion & { mask: number; parent: Node | null };
  let front: Node[] = [{ ...game.state, mask: 0, parent: null }];
  const masks = [0, BIT.left, BIT.right, BIT.a, BIT.left | BIT.a, BIT.right | BIT.a];
  while (front.length > 0) {
    if (front[0]!.z >= targetRow) {
      const path: number[] = [];
      for (let n: Node | null = front[0]!; n?.parent; n = n.parent) path.push(n.mask);
      return path.reverse();
    }
    // Dráhu vygeneruje samotná hra, jen ji posouváme dopředu.
    game.state.z = front[0]!.z;
    game.state.y = 0; game.state.falling = false; game.state.over = false;
    game.step(0);
    const rows = game.state.rows;
    const tileAt = (r: number, c: number): boolean => rows[r]?.[c] === true;
    // Nejdřív stavy na zemi — z nich vede nejvíc cest dál.
    front.sort((a, b) => Number(b.onGround) - Number(a.onGround) || a.x - b.x);
    const seen = new Map<string, Node>();
    for (const node of front) for (const mask of masks) {
      const s: Node = {
        x: node.x, y: node.y, vx: node.vx, vy: node.vy, onGround: node.onGround,
        jumpHoldTicks: node.jumpHoldTicks, airTicks: node.airTicks, jumpBuffer: node.jumpBuffer,
        falling: node.falling, z: node.z, speed: node.speed, mask, parent: node,
      };
      for (let k = 0; k < HOLD; k++) moveBall(s, mask, k === 0 ? node.mask : mask, tileAt);
      if (s.falling) continue;
      const key = `${Math.round(s.x * 4)},${Math.round(s.y * 3)},${Math.round(s.vy * 25)},${s.onGround ? 1 : 0},${mask & BIT.a}`;
      if (!seen.has(key)) seen.set(key, s);
    }
    const all = [...seen.values()];
    const stride = Math.max(1, all.length / LIMIT);
    front = [];
    for (let i = 0; i < all.length; i += stride) front.push(all[Math.floor(i)]!);
  }
  return null;
}

describe('Kuličkodráha — hratelnost', () => {
  it.each(['a', 'b', 'c', 'den-1', 'den-2'])('dráhu %s jde projet i v nejvyšší rychlosti', (seed) => {
    const path = findPath(seed, 1700);
    expect(path).not.toBeNull();

    // Nalezené vstupy musí projít i skutečnou hrou, ne jen ověřovačem.
    const game = createKulickodraha(seed);
    for (const mask of path!) for (let k = 0; k < HOLD; k++) game.step(mask);
    expect(game.state.over).toBe(false);
    expect(game.state.falling).toBe(false);
    expect(game.state.z).toBeGreaterThanOrEqual(1700);

    // Bez řízení se tak daleko nikdo nedostane.
    const idle = createKulickodraha(seed);
    for (let i = 0; i < 5000 && !idle.state.over; i++) idle.step(0);
    expect(idle.state.z).toBeLessThan(200);
  }, 20_000);
});
