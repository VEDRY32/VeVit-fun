import { describe, it, expect } from 'vitest';
import {
  createCihlobijec, CIHLOBIJEC_LEVEL_COUNT, SLOW_FACTOR, FIELD_W, FIELD_H, PADDLE_Y, BRICK_TOP, BRICK_H, BRICK_W, PADDLE_MAX_SPEED,
  type CihlobijecGame,
} from '../game.js';

const BRICK_W_TEST = BRICK_W;

/** Posune hru o `n` kroků s pádlem na daném místě. */
function run(game: CihlobijecGame, n: number, paddle = FIELD_W / 2): void {
  for (let i = 0; i < n; i++) game.step(paddle, false, false);
}

/** Vystřelí míček z pádla. */
function release(game: CihlobijecGame): void {
  game.step(FIELD_W / 2, true, false);
}

describe('Cihlobijec — start', () => {
  it('začíná s míčkem přilepeným na pádle', () => {
    const game = createCihlobijec('start');
    expect(game.state.balls).toHaveLength(1);
    expect(game.state.balls[0]!.stuck).toBe(true);
    expect(game.state.lives).toBe(3);
  });

  it('přilepený míček se drží pádla', () => {
    const game = createCihlobijec('drzeni');
    run(game, 5, 120);
    expect(game.state.balls[0]!.x).toBeCloseTo(game.state.paddleX, 1);
    expect(game.state.balls[0]!.y).toBeLessThan(PADDLE_Y);
  });

  it('vystřelení míček rozpohybuje', () => {
    const game = createCihlobijec('vystrel');
    release(game);
    expect(game.state.balls[0]!.stuck).toBe(false);
    expect(game.state.balls[0]!.vy).toBeLessThan(0);
  });

  it('úroveň má rozbitné i nerozbitné cihly podle mapy', () => {
    const game = createCihlobijec('mapa');
    expect(game.remaining()).toBeGreaterThan(0);
    expect(game.state.bricks.every((b) => b.col >= 0 && b.col < 10)).toBe(true);
  });

  it('stejný seed dá stejné rozmístění vylepšení', () => {
    const a = createCihlobijec('stejne');
    const b = createCihlobijec('stejne');
    expect(a.state.bricks.map((x) => x.powerup)).toEqual(b.state.bricks.map((x) => x.powerup));
  });
});

describe('Cihlobijec — odrazy', () => {
  it('míček se odrazí od boční stěny', () => {
    const game = createCihlobijec('stena');
    release(game);
    game.state.balls[0] = { x: 10, y: 300, vx: -6, vy: -2, stuck: false, piercing: false };
    run(game, 4);
    expect(game.state.balls[0]!.vx).toBeGreaterThan(0);
    expect(game.state.balls[0]!.x).toBeGreaterThanOrEqual(0);
  });

  it('míček se odrazí od stropu', () => {
    const game = createCihlobijec('strop');
    release(game);
    game.state.balls[0] = { x: 240, y: 8, vx: 1, vy: -6, stuck: false, piercing: false };
    run(game, 3);
    expect(game.state.balls[0]!.vy).toBeGreaterThan(0);
  });

  it('úhel odrazu závisí na místě dopadu na pádlo', () => {
    const left = createCihlobijec('padlo-vlevo');
    release(left);
    left.state.paddleX = 240;
    left.state.balls[0] = { x: 210, y: PADDLE_Y - 8, vx: 0, vy: 5, stuck: false, piercing: false };
    left.step(240, false, false);
    const leftVx = left.state.balls[0]!.vx;

    const right = createCihlobijec('padlo-vpravo');
    release(right);
    right.state.paddleX = 240;
    right.state.balls[0] = { x: 270, y: PADDLE_Y - 8, vx: 0, vy: 5, stuck: false, piercing: false };
    right.step(240, false, false);
    const rightVx = right.state.balls[0]!.vx;

    // Dopad vlevo od středu posílá míček doleva a naopak.
    expect(leftVx).toBeLessThan(0);
    expect(rightVx).toBeGreaterThan(0);
  });

  it('míček se od pádla odrazí vždy nahoru', () => {
    const game = createCihlobijec('nahoru');
    release(game);
    game.state.paddleX = 240;
    game.state.balls[0] = { x: 240, y: PADDLE_Y - 8, vx: 2, vy: 6, stuck: false, piercing: false };
    game.step(240, false, false);
    expect(game.state.balls[0]!.vy).toBeLessThan(0);
  });
});

describe('Cihlobijec — spojitá kolize', () => {
  /**
   * Kvůli tomuhle existuje swept test: rychlý míček urazí za krok víc,
   * než je tloušťka cihly, a kontrola překryvu po kroku by ho pustila skrz.
   */
  it('rychlý míček neprolétne cihlou', () => {
    const game = createCihlobijec('tunel');
    release(game);
    const before = game.remaining();

    // Míček těsně pod řadou cihel, letící nahoru rychlostí větší než BRICK_H.
    const brick = game.state.bricks[0]!;
    const brickY = BRICK_TOP + brick.row * BRICK_H;
    game.state.balls[0] = {
      x: brick.col * (FIELD_W / 10) + 24,
      y: brickY + BRICK_H + 30,
      vx: 0,
      vy: -60,
      stuck: false,
      piercing: false,
    };
    game.step(FIELD_W / 2, false, false);

    expect(game.remaining()).toBeLessThan(before);
    expect(game.state.balls[0]!.vy).toBeGreaterThan(0);
  });

  it('zásah cihly připíše body', () => {
    const game = createCihlobijec('body');
    release(game);
    const brick = game.state.bricks[0]!;
    const brickY = BRICK_TOP + brick.row * BRICK_H;
    game.state.balls[0] = {
      x: brick.col * (FIELD_W / 10) + 24,
      y: brickY + BRICK_H + 10,
      vx: 0, vy: -20, stuck: false, piercing: false,
    };
    const score = game.state.score;
    game.step(FIELD_W / 2, false, false);
    expect(game.state.score).toBeGreaterThan(score);
  });

  it('nerozbitná cihla se jen odrazí a nezmizí', () => {
    const game = createCihlobijec('nerozbitna', 2);
    release(game);
    // Na desce necháme jedinou cihlu, aby test měřil právě ji a míček
    // cestou nenarazil do ničeho jiného.
    // Vzdálená rozbitná cihla drží úroveň rozehranou — jinak by se po
    // kroku načetla další úroveň a nerozbitná cihla by zmizela s ní.
    game.state.bricks = [{
      col: 4, row: 0, hits: Number.POSITIVE_INFINITY, solid: true, powerup: null,
    }, {
      col: 0, row: 7, hits: 1, solid: false, powerup: null,
    }];

    const brickY = BRICK_TOP + 0 * BRICK_H;
    game.state.balls[0] = {
      x: 4 * (FIELD_W / 10) + 24,
      y: brickY + BRICK_H + 10,
      vx: 0, vy: -20, stuck: false, piercing: false,
    };
    game.step(FIELD_W / 2, false, false);

    expect(game.state.bricks.filter((b) => b.solid)).toHaveLength(1);
    expect(game.state.balls[0]!.vy).toBeGreaterThan(0);
  });

  it('míček, který začne uvnitř cihly, se vytlačí ven a nezasekne se', () => {
    const game = createCihlobijec('uvnitr');
    release(game);
    game.state.bricks = [{
      col: 4, row: 0, hits: 3, solid: true, powerup: null,
    }];
    // Míček přesně uprostřed cihly — situace, která může vzniknout po
    // chycení vylepšení nebo po restartu úrovně.
    game.state.balls[0] = {
      x: 4 * (FIELD_W / 10) + BRICK_W_TEST / 2,
      y: BRICK_TOP + BRICK_H / 2,
      vx: 1.5, vy: -4, stuck: false, piercing: false,
    };

    for (let i = 0; i < 30; i++) game.step(FIELD_W / 2, false, false);
    const ball = game.state.balls[0]!;
    const insideX = ball.x > 4 * (FIELD_W / 10) && ball.x < 5 * (FIELD_W / 10);
    const insideY = ball.y > BRICK_TOP && ball.y < BRICK_TOP + BRICK_H;
    expect(insideX && insideY).toBe(false);
  });
});

describe('Cihlobijec — životy a vylepšení', () => {
  it('ztráta míčku ubere život a vrátí míček na pádlo', () => {
    const game = createCihlobijec('zivot');
    release(game);
    game.state.balls[0] = { x: 240, y: FIELD_H + 20, vx: 0, vy: 6, stuck: false, piercing: false };
    game.step(FIELD_W / 2, false, false);
    expect(game.state.lives).toBe(2);
    expect(game.state.balls[0]!.stuck).toBe(true);
  });

  it('poslední ztracený míček znamená konec', () => {
    const game = createCihlobijec('konec');
    game.state.lives = 1;
    release(game);
    game.state.balls[0] = { x: 240, y: FIELD_H + 20, vx: 0, vy: 6, stuck: false, piercing: false };
    game.step(FIELD_W / 2, false, false);
    expect(game.state.over).toBe(true);
  });

  it('chycené vylepšení se projeví a po čase vyprší', () => {
    const game = createCihlobijec('vylepseni');
    release(game);
    const baseWidth = game.state.paddleW;
    game.state.powerups = [{ x: game.state.paddleX, y: PADDLE_Y - 6, kind: 'siroke-padlo' }];
    game.step(game.state.paddleX, false, false);
    expect(game.state.paddleW).toBeGreaterThan(baseWidth);

    game.state.effects['siroke-padlo'] = 1;
    game.step(game.state.paddleX, false, false);
    expect(game.state.paddleW).toBe(baseWidth);
  });

  it('vylepšení „víc míčků" přidá míčky', () => {
    const game = createCihlobijec('vic-micku');
    release(game);
    run(game, 2);
    game.state.powerups = [{ x: game.state.paddleX, y: PADDLE_Y - 6, kind: 'vic-micku' }];
    game.step(game.state.paddleX, false, false);
    expect(game.state.balls.length).toBeGreaterThan(1);
  });

  it('průrazný míček se od cihly neodrazí', () => {
    const game = createCihlobijec('prurazny');
    release(game);
    const brick = game.state.bricks.find((b) => !b.solid)!;
    const brickY = BRICK_TOP + brick.row * BRICK_H;
    game.state.balls[0] = {
      x: brick.col * (FIELD_W / 10) + 24,
      y: brickY + BRICK_H + 10,
      vx: 0, vy: -20, stuck: false, piercing: true,
    };
    game.step(FIELD_W / 2, false, false);
    expect(game.state.balls[0]!.vy).toBeLessThan(0);
  });

  it('pádlo nevyjede mimo hrací plochu', () => {
    const game = createCihlobijec('padlo-meze');
    run(game, 30, -500);
    expect(game.state.paddleX - game.state.paddleW / 2).toBeGreaterThanOrEqual(-0.01);
    run(game, 60, FIELD_W + 500);
    expect(game.state.paddleX + game.state.paddleW / 2).toBeLessThanOrEqual(FIELD_W + 0.01);
  });

  it('vyčištěná úroveň posune hru dál', () => {
    const game = createCihlobijec('dalsi-uroven');
    const level = game.state.level;
    for (const brick of game.state.bricks) {
      if (!brick.solid) brick.hits = 0;
    }
    game.step(FIELD_W / 2, false, false);
    expect(game.state.level === level + 1 || game.state.won).toBe(true);
  });

  it('laser střílí jen s aktivním vylepšením', () => {
    const game = createCihlobijec('laser');
    release(game);
    game.step(FIELD_W / 2, false, true);
    expect(game.state.lasers).toHaveLength(0);

    game.state.effects.laser = 600;
    game.step(FIELD_W / 2, false, true);
    expect(game.state.lasers).toHaveLength(1);
  });
});

describe('pádlo', () => {
  it('dojede k cíli do šesti kroků a trefí ho přesně', () => {
    const game = createCihlobijec('padlo');
    const target = FIELD_W - 60;
    let steps = 0;
    for (let i = 0; i < 20; i++) {
      game.step(target, false, false);
      steps++;
      if (Math.abs(game.state.paddleX - target) < 1) break;
    }
    expect(steps).toBeLessThanOrEqual(6);
    // Dřív pádlo k cíli jen asymptoticky dojíždělo a nikdy na něm nesedělo.
    game.step(target, false, false);
    expect(game.state.paddleX).toBe(target);
  });

  it('neteleportuje se přes celé pole v jednom kroku', () => {
    const game = createCihlobijec('padlo-strop');
    const start = game.state.paddleX;
    game.step(FIELD_W, false, false);
    expect(Math.abs(game.state.paddleX - start)).toBeLessThanOrEqual(PADDLE_MAX_SPEED + 0.001);
  });
});

describe('Cihlobijec — zpomalení', () => {
  const speed = (game: CihlobijecGame): number => {
    const ball = game.state.balls[0]!;
    return Math.hypot(ball.vx, ball.vy);
  };
  const lone = (): CihlobijecGame => {
    const game = createCihlobijec('zpomaleni');
    release(game);
    // Jediná vzdálená cihla: míček lítá volně a úroveň neskončí.
    game.state.bricks = [{ col: 0, row: 0, hits: 1, solid: false, powerup: null }];
    game.state.balls[0] = { x: 300, y: 300, vx: 3, vy: -4, stuck: false, piercing: false };
    return game;
  };
  const take = (game: CihlobijecGame): void => {
    game.state.powerups = [{ x: game.state.paddleX, y: PADDLE_Y - 6, kind: 'zpomaleni' }];
    game.step(game.state.paddleX, false, false);
  };

  it('po vypršení se rychlost vrátí', () => {
    const game = lone();
    take(game);
    expect(speed(game)).toBeCloseTo(5 * SLOW_FACTOR, 9);
    game.state.effects.zpomaleni = 1;
    game.step(240, false, false);
    expect(speed(game)).toBeCloseTo(5, 9);
  });

  it('dvě zpomalení po sobě se nenásobí', () => {
    const game = lone();
    take(game);
    take(game);
    expect(speed(game)).toBeCloseTo(5 * SLOW_FACTOR, 9);
    game.state.effects.zpomaleni = 1;
    game.step(240, false, false);
    expect(speed(game)).toBeCloseTo(5, 9);
  });
});

describe('Cihlobijec — fyzika odrazu', () => {
  const one = (ball: { x: number; y: number; vx: number; vy: number }): CihlobijecGame => {
    const game = createCihlobijec('roh', 2);
    release(game);
    game.state.bricks = [
      { col: 4, row: 2, hits: Number.POSITIVE_INFINITY, solid: true, powerup: null },
      { col: 0, row: 7, hits: 1, solid: false, powerup: null },
    ];
    game.state.balls[0] = { ...ball, stuck: false, piercing: false };
    return game;
  };
  const right = 5 * BRICK_W;
  const bottom = BRICK_TOP + 3 * BRICK_H;

  it('odraz od rohu míří pryč od rohu a zachová rychlost', () => {
    const game = one({ x: right + 12, y: bottom + 12, vx: -8, vy: -8 });
    run(game, 3);
    const ball = game.state.balls[0]!;
    expect(ball.vx).toBeGreaterThan(0);
    expect(ball.vy).toBeGreaterThan(0);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(Math.hypot(8, 8), 6);
  });

  it('míček, který roh těsně mine, se neodrazí', () => {
    // Střed projde 7 bodů od rohu, míček má poloměr 6.
    const off = 7 / Math.SQRT2;
    const game = one({ x: right + off - 10, y: bottom + off + 10, vx: 5, vy: -5 });
    run(game, 4);
    expect(game.state.balls[0]!.vx).toBeCloseTo(5, 9);
    expect(game.state.balls[0]!.vy).toBeCloseTo(-5, 9);
  });

  it('téměř vodorovný míček se srovná a neuvízne mezi stěnami', () => {
    const game = one({ x: 240, y: 400, vx: 6, vy: 0.01 });
    run(game, 80);
    const ball = game.state.balls[0]!;
    expect(Math.abs(ball.vy)).toBeGreaterThan(0.8);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(6, 3);
  });
});

describe('Cihlobijec — úrovně', () => {
  it('všechny úrovně jdou vyčistit', () => {
    for (let level = 0; level < CIHLOBIJEC_LEVEL_COUNT; level++) {
      const game = createCihlobijec('dohratelnost', level);
      let ticks = 0;
      while (game.state.level === level && !game.state.won && ticks < 60 * 60 * 12) {
        game.state.lives = 3;
        // Pádlo jde za nejnižším míčkem a mění místo dopadu.
        const ball = game.state.balls.reduce((a, b) => (b.y > a.y ? b : a));
        const aim = ball.x + Math.sin(ticks * 0.013) * game.state.paddleW * 0.42;
        game.step(aim, true, true);
        ticks++;
      }
      expect(game.state.level > level || game.state.won, `úroveň ${level + 1}`).toBe(true);
    }
  });
});
