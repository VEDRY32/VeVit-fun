// @vitest-environment happy-dom

/**
 * Dotyk: směrový kříž, švihy, víc prstů naráz a prst, který tlačítko o kousek
 * mine. Všechno jsou místa, kde se ovládání na telefonu dřív chovalo jinak
 * než klávesnice.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInput, type InputManager } from '../input/input.js';
import { createSwipe, padDirections, type Direction, type SwipeHandle } from '../input/touch.js';
import { clickedButton } from '../shell.js';

const ALL: Direction[] = ['left', 'right', 'up', 'down'];

function fire(target: EventTarget, type: string, x: number, y: number, pointerId = 1, pointerType = 'touch'): void {
  const event = new Event(type, { bubbles: true });
  Object.assign(event, { clientX: x, clientY: y, pointerId, pointerType, button: 0 });
  target.dispatchEvent(event);
}

function makeTarget(): HTMLElement {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  return el;
}

describe('padDirections', () => {
  const pad = { dirs: ALL, deadZone: 10 };

  it('určí směr podle úhlu a uprostřed nedrží nic', () => {
    expect(padDirections(40, 5, pad)).toEqual(['right']);
    expect(padDirections(-3, -40, pad)).toEqual(['up']);
    expect(padDirections(4, 4, pad)).toEqual([]);
  });

  it('bez diagonál drží vždy nejvýš jeden směr', () => {
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      expect(padDirections(Math.cos(a) * 40, Math.sin(a) * 40, pad)).toHaveLength(1);
    }
  });

  it('s diagonálami drží na šikmo dva směry', () => {
    const hits = padDirections(30, -30, { ...pad, diagonals: true });
    expect([...hits].sort()).toEqual(['right', 'up']);
  });

  it('na rozhraní směrů nekmitá: dosavadní směr vydrží o kus dál', () => {
    // 48° je už blíž dolů než doprava, ale prst držel doprava.
    const a = (48 * Math.PI) / 180;
    const x = Math.cos(a) * 40, y = Math.sin(a) * 40;
    expect(padDirections(x, y, pad)).toEqual(['down']);
    expect(padDirections(x, y, pad, ['right'])).toEqual(['right']);
  });

  it('u dvojice šipek nezáleží na výšce prstu', () => {
    const pair = { dirs: ['left', 'right'] as Direction[], deadZone: 10 };
    expect(padDirections(8, 60, pair)).toEqual(['right']);
    expect(padDirections(-20, -60, pair)).toEqual(['left']);
  });
});

describe('createSwipe', () => {
  let target: HTMLElement;
  let swipe: SwipeHandle;
  let got: string[];
  const start = (repeat: boolean): void => {
    swipe = createSwipe(target, (dir, from) => got.push(`${dir}@${from.clientX}`), { repeat });
  };
  beforeEach(() => { target = makeTarget(); got = []; });
  afterEach(() => swipe.destroy());

  it('hlásí švih už během tahu, ne až po zvednutí prstu', () => {
    start(false);
    fire(target, 'pointerdown', 50, 50);
    fire(target, 'pointermove', 80, 52);
    expect(got).toEqual(['right@50']);
    expect(swipe.swiped()).toBe(true);
  });

  it('bez opakování dá jeden tah jeden směr, s opakováním zatočí i podruhé', () => {
    start(false);
    fire(target, 'pointerdown', 50, 10);
    fire(target, 'pointermove', 80, 10);
    fire(target, 'pointermove', 80, 60);
    expect(got).toEqual(['right@50']);
    swipe.destroy();

    got = [];
    start(true);
    fire(target, 'pointerdown', 50, 10);
    fire(target, 'pointermove', 80, 10);
    fire(target, 'pointermove', 80, 60);
    expect(got).toEqual(['right@50', 'down@50']);
  });

  it('sleduje dva prsty zvlášť', () => {
    start(true);
    fire(target, 'pointerdown', 20, 50, 1);
    fire(target, 'pointerdown', 180, 50, 2);
    fire(target, 'pointermove', 20, 20, 1);
    fire(target, 'pointermove', 150, 50, 2);
    expect(got).toEqual(['up@20', 'left@180']);
  });

  it('ťuknutí švih není', () => {
    start(false);
    fire(target, 'pointerdown', 50, 50);
    fire(target, 'pointermove', 55, 53);
    fire(target, 'pointerup', 55, 53);
    expect(got).toEqual([]);
    expect(swipe.swiped()).toBe(false);
  });
});

describe('ukazatel a víc prstů', () => {
  let target: HTMLElement;
  let input: InputManager;
  beforeEach(() => {
    target = makeTarget();
    input = createInput({ target, logicalWidth: 200, logicalHeight: 100 });
  });
  afterEach(() => input.destroy());

  it('druhý prst neposune ani neukončí tah prvního', () => {
    fire(target, 'pointerdown', 30, 30, 1);
    fire(target, 'pointerdown', 170, 80, 2);
    fire(window, 'pointermove', 160, 80, 2);
    fire(window, 'pointerup', 160, 80, 2);
    input.sample();
    expect(input.pointer.down).toBe(true);
    expect(input.pointer.x).toBe(30);
  });

  it('zrušený dotek stisk ukončí a ukazatel nikam neskočí', () => {
    fire(target, 'pointerdown', 30, 30, 1);
    input.sample();
    fire(window, 'pointercancel', 0, 0, 1);
    input.sample();
    expect(input.pointer.down).toBe(false);
    expect(input.pointer.x).toBe(30);
  });
});

describe('clickedButton', () => {
  const buttons = [
    { id: 'a', label: 'A', x: 0, y: 0, w: 40, h: 20 },
    { id: 'b', label: 'B', x: 50, y: 0, w: 40, h: 20 },
  ];
  it('prst smí tlačítko o kousek minout a vyhrává bližší', () => {
    expect(clickedButton({ x: 47, y: 10, released: true, slop: 9 }, buttons)?.id).toBe('b');
    expect(clickedButton({ x: 20, y: 27, released: true, slop: 9 }, buttons)?.id).toBe('a');
    expect(clickedButton({ x: 20, y: 40, released: true, slop: 9 }, buttons)).toBeNull();
  });
  it('myš musí trefit přesně', () => {
    expect(clickedButton({ x: 47, y: 10, released: true, slop: 0 }, buttons)).toBeNull();
    expect(clickedButton({ x: 47, y: 10, released: true }, buttons)).toBeNull();
  });
});
