import { describe, expect, it } from 'vitest';
import { createFlight, XMAX, YMAX } from '../index.js';

const input = (t: number) => ({ turn: Math.sin(t / 40), pitch: Math.cos(t / 55) * 0.25 });

describe('Vlaštovka — let', () => {
  it('stejný seed a vstupy dají stejný let', () => {
    const fly = (): string => {
      const f = createFlight('stejne');
      for (let t = 0; t < 1500 && !f.state.over; t++) f.step(input(t));
      return JSON.stringify([f.state.plane, f.score()]);
    };
    expect(fly()).toBe(fly());
  });

  it('klesání zrychluje a stoupání brzdí', () => {
    const speed = (pitch: number): number => {
      const f = createFlight('sklon');
      f.state.world.obstacles = [];
      for (let t = 0; t < 20; t++) f.step({ turn: 0, pitch });
      return f.state.plane.speed;
    };
    expect(speed(-0.5)).toBeGreaterThan(speed(0));
    expect(speed(0.42)).toBeLessThan(speed(0));
  });

  it('věž zachytí náraz při každé rychlosti', () => {
    for (let speed = 0.1; speed <= 0.75; speed += 0.05) {
      const f = createFlight('vez');
      f.state.plane.speed = speed;
      f.state.plane.y = 6;
      f.state.world.obstacles = [{ kind: 'vez', x: 0, y: 0, z: -5, h: YMAX, done: false, color: 0 }];
      for (let t = 0; t < 60 && !f.state.over; t++) f.step({ turn: 0, pitch: 0 });
      expect(f.state.over, `rychlost ${speed}`).toBe(true);
    }
  });

  it('vlaštovka neopustí koridor', () => {
    const f = createFlight('kraj');
    for (let t = 0; t < 400 && !f.state.over; t++) {
      f.state.world.obstacles = [];
      f.state.plane.y = 5;
      f.step({ turn: 1, pitch: 0 });
      expect(Math.abs(f.state.plane.x)).toBeLessThanOrEqual(XMAX);
    }
  });
});
