/**
 * Prší — česká karetní hra s mariášovými kartami (32 karet).
 *
 * Přikládá se karta stejné barvy nebo hodnoty. Sedma: další bere dvě
 * (sedmy se dají vršit). Eso: další stojí, pokud nepřebije esem. Svršek
 * jde na cokoliv a mění barvu. Kdo se první zbaví karet, vyhrál.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const PRSI_RULES_VERSION = 1;

export interface Card { suit: number; rank: number }
export type Difficulty = 'lehka' | 'stredni' | 'tezka';

export type Action =
  | { type: 'play'; index: number; suit?: number }
  | { type: 'draw' }
  | { type: 'stand' };

export interface PrsiState {
  players: number;
  hands: Card[][];
  drawPile: Card[];
  discard: Card[];
  current: number;
  /** Barva, kterou vyžaduje svršek (jinak barva vrchní karty). */
  suit: number;
  /** Kolik karet bere další hráč kvůli sedmám. */
  penalty: number;
  /** Platí eso — další hráč stojí, pokud nepřebije. */
  ace: boolean;
  winner: number;
  turns: number;
  /** Poslední tah pro výpis („Soupeř 1 bere 2"). */
  log: string[];
}

export const SPODEK = 11, SVRSEK = 12, KRAL = 13, ESO = 14;

export function fullDeck(): Card[] {
  const out: Card[] = [];
  for (let suit = 0; suit < 4; suit++) for (let rank = 7; rank <= 14; rank++) out.push({ suit, rank });
  return out;
}

export function canPlay(state: PrsiState, card: Card): boolean {
  const top = state.discard[state.discard.length - 1]!;
  if (state.penalty > 0) return card.rank === 7;
  if (state.ace) return card.rank === ESO;
  if (card.rank === SVRSEK) return true;
  return card.suit === state.suit || card.rank === top.rank;
}

export function legalActions(state: PrsiState): Action[] {
  const hand = state.hands[state.current]!;
  const out: Action[] = [];
  hand.forEach((card, index) => {
    if (!canPlay(state, card)) return;
    if (card.rank === SVRSEK && state.penalty === 0 && !state.ace) for (let s = 0; s < 4; s++) out.push({ type: 'play', index, suit: s });
    else out.push({ type: 'play', index });
  });
  out.push(state.ace ? { type: 'stand' } : { type: 'draw' });
  return out;
}

export interface PrsiGame {
  readonly state: PrsiState;
  apply(action: Action): boolean;
  /** Tah počítače za aktuálního hráče. */
  aiAction(difficulty: Difficulty): Action;
}

const NAMES = ['Ty', 'Soupeř 1', 'Soupeř 2', 'Soupeř 3'];

export function createPrsi(seed: string, players: number): PrsiGame {
  const rng: Rng = createRng(`prsi:${seed}`);
  const deck = rng.shuffle(fullDeck());
  const hands = Array.from({ length: players }, () => deck.splice(0, 4));
  const first = deck.shift()!;
  const state: PrsiState = {
    players, hands, drawPile: deck, discard: [first], current: 0, suit: first.suit,
    penalty: first.rank === 7 ? 2 : 0, ace: first.rank === ESO, winner: -1, turns: 0, log: [],
  };

  const draw = (n: number): Card[] => {
    const got: Card[] = [];
    for (let k = 0; k < n; k++) {
      if (state.drawPile.length === 0) {
        const top = state.discard.pop()!;
        state.drawPile = rng.shuffle(state.discard);
        state.discard = [top];
        if (state.drawPile.length === 0) break;
      }
      got.push(state.drawPile.pop()!);
    }
    return got;
  };

  const next = (): void => {
    state.current = (state.current + 1) % players;
    state.turns++;
  };

  const say = (text: string): void => {
    state.log.push(text);
    if (state.log.length > 4) state.log.shift();
  };

  const game: PrsiGame = {
    state,
    apply(action) {
      if (state.winner >= 0) return false;
      const who = state.current;
      const hand = state.hands[who]!;
      if (action.type === 'stand') {
        if (!state.ace) return false;
        state.ace = false;
        say(`${NAMES[who]} stojí`);
        next();
        return true;
      }
      if (action.type === 'draw') {
        if (state.ace) return false;
        const n = state.penalty > 0 ? state.penalty : 1;
        hand.push(...draw(n));
        say(`${NAMES[who]} ${n === 1 ? 'líže' : `bere ${n}`}`);
        state.penalty = 0;
        next();
        return true;
      }
      const card = hand[action.index];
      if (!card || !canPlay(state, card)) return false;
      hand.splice(action.index, 1);
      state.discard.push(card);
      state.suit = card.rank === SVRSEK && action.suit != null && state.penalty === 0 ? action.suit : card.suit;
      if (card.rank === 7) state.penalty += 2;
      state.ace = card.rank === ESO;
      say(`${NAMES[who]} hraje`);
      if (hand.length === 0) {
        state.winner = who;
        return true;
      }
      next();
      return true;
    },
    aiAction(difficulty) {
      const legal = legalActions(state);
      const plays = legal.filter((a): a is Extract<Action, { type: 'play' }> => a.type === 'play');
      const pass = legal.find((a) => a.type !== 'play')!;
      if (plays.length === 0) return pass;
      if (difficulty === 'lehka') return rng.pick(plays);
      const hand = state.hands[state.current]!;
      const nextHand = state.hands[(state.current + 1) % players]!.length;
      const suitCounts = [0, 0, 0, 0];
      hand.forEach((c) => { if (c.rank !== SVRSEK) suitCounts[c.suit]!++; });
      const bestSuit = suitCounts.indexOf(Math.max(...suitCounts));
      const score = (a: Extract<Action, { type: 'play' }>): number => {
        const c = hand[a.index]!;
        let s = 0;
        if (c.rank === SVRSEK) {
          // Svršek je žolík — těžký soupeř ho šetří na konec.
          s -= difficulty === 'tezka' ? 30 : 10;
          if (a.suit !== bestSuit) s -= 50;
          if (hand.length <= 2) s += 40;
        }
        if (c.rank === 7) s += nextHand <= 2 ? 25 : 5;
        if (c.rank === ESO) s += nextHand <= 2 ? 20 : 4;
        // Zbavit se barvy, které mám nejméně.
        s += (4 - suitCounts[c.suit]!) * 2;
        if (difficulty === 'tezka' && hand.length > 3 && c.rank === 7 && nextHand > 3) s -= 8;
        return s + rng.next();
      };
      return plays.reduce((best, a) => (score(a) > score(best) ? a : best));
    },
  };
  return game;
}
