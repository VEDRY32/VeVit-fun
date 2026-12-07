/**
 * Žolíky — vykládání postupek a skupin proti počítači.
 *
 * Dva francouzské balíčky a čtyři žolíci. Na tahu si hráč lízne (z
 * balíčku, nebo vrchní kartu z odhazovací hromádky), může vykládat a
 * přikládat, a nakonec jednu kartu odhodí. Poprvé se musí vyložit aspoň
 * 42 bodů najednou. Vyhrává, kdo se první zbaví všech karet.
 *
 * Zjednodušení proti hospodským pravidlům: žolíka z vyložené kombinace
 * nejde vyměnit a vrchní karta z odhazovací hromádky se smí vzít vždy.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const ZOLIKY_RULES_VERSION = 1;
export const OPENING = 42;
export const HAND_SIZE = 12;

/** rank 1–13 (1 = eso), suit 0–3; žolík má rank 0. */
export interface Card { id: number; suit: number; rank: number }
export const isJoker = (c: Card): boolean => c.rank === 0;

export function fullDeck(): Card[] {
  const out: Card[] = [];
  let id = 0;
  for (let d = 0; d < 2; d++) for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) out.push({ id: id++, suit, rank });
  for (let j = 0; j < 4; j++) out.push({ id: id++, suit: j % 2 ? 1 : 0, rank: 0 });
  return out;
}

const rankPoints = (rank: number): number => (rank === 1 || rank === 14 ? 10 : rank >= 10 ? 10 : rank);

export interface MeldInfo { kind: 'skupina' | 'postupka'; points: number; /** Pořadí pro zobrazení (žolíci na svých místech). */ order: Card[] }

/** Platná kombinace? Vrací body a pořadí karet, nebo null. */
export function analyzeMeld(cards: Card[]): MeldInfo | null {
  if (cards.length < 3) return null;
  const jokers = cards.filter(isJoker);
  const naturals = cards.filter((c) => !isJoker(c));
  if (naturals.length < 2) return null;
  // Skupina: stejná hodnota, různé barvy, nejvýš 4 karty.
  if (cards.length <= 4 && naturals.every((c) => c.rank === naturals[0]!.rank) && new Set(naturals.map((c) => c.suit)).size === naturals.length) {
    return { kind: 'skupina', points: rankPoints(naturals[0]!.rank) * cards.length, order: [...naturals, ...jokers] };
  }
  // Postupka: stejná barva, různé hodnoty, mezery doplní žolíci. Eso dole i nahoře.
  if (!naturals.every((c) => c.suit === naturals[0]!.suit)) return null;
  for (const aceHigh of [false, true]) {
    const ranks = naturals.map((c) => (c.rank === 1 && aceHigh ? 14 : c.rank)).sort((a, b) => a - b);
    if (new Set(ranks).size !== ranks.length) continue;
    const lo = ranks[0]!, hi = ranks[ranks.length - 1]!;
    const gaps = hi - lo + 1 - ranks.length;
    if (gaps > jokers.length) continue;
    let extra = jokers.length - gaps;
    // Zbylé žolíky přidej nahoru, a když nahoře není místo, dolů.
    let top = hi, bottom = lo;
    while (extra > 0 && top < 14) { top++; extra--; }
    while (extra > 0 && bottom > 1) { bottom--; extra--; }
    if (extra > 0) continue;
    const sorted = [...naturals].sort((a, b) => (a.rank === 1 && aceHigh ? 14 : a.rank) - (b.rank === 1 && aceHigh ? 14 : b.rank));
    const order: Card[] = [];
    let j = 0, n = 0, points = 0;
    for (let r = bottom; r <= top; r++) {
      const nat = sorted[n];
      if (nat && (nat.rank === 1 && aceHigh ? 14 : nat.rank) === r) { order.push(nat); n++; }
      else order.push(jokers[j++]!);
      points += rankPoints(r);
    }
    return { kind: 'postupka', points, order };
  }
  return null;
}

export const handPoints = (hand: Card[]): number => hand.reduce((n, c) => n + (isJoker(c) ? 20 : rankPoints(c.rank)), 0);

/** Nejlepší sada nepřekrývajících se kombinací z ruky (pro počítač a nápovědu). */
export function bestMelds(hand: Card[], limit = 4000): Card[][] {
  const candidates: { cards: Card[]; points: number }[] = [];
  const n = hand.length;
  const idx = hand.map((_, i) => i);
  const consider = (combo: number[]): void => {
    const cards = combo.map((i) => hand[i]!);
    const info = analyzeMeld(cards);
    if (info) candidates.push({ cards, points: info.points });
  };
  // Podmnožiny velikosti 3–5 (víc karet už počítač rozloží na víc kombinací).
  const rec = (start: number, combo: number[]): void => {
    if (candidates.length > limit) return;
    if (combo.length >= 3) consider(combo);
    if (combo.length === 5) return;
    for (let i = start; i < n; i++) rec(i + 1, [...combo, idx[i]!]);
  };
  rec(0, []);
  candidates.sort((a, b) => b.points - a.points);
  let best: Card[][] = [];
  let bestPoints = 0;
  const pick = (k: number, used: Set<number>, chosen: Card[][], points: number, depth: number): void => {
    if (points > bestPoints) { bestPoints = points; best = chosen; }
    if (depth > 6) return;
    for (let i = k; i < Math.min(candidates.length, k + 60); i++) {
      const cand = candidates[i]!;
      if (cand.cards.some((c) => used.has(c.id))) continue;
      const nu = new Set(used);
      cand.cards.forEach((c) => nu.add(c.id));
      pick(i + 1, nu, [...chosen, cand.cards], points + cand.points, depth + 1);
    }
  };
  pick(0, new Set(), [], 0, 0);
  return best;
}

export interface ZolikyState {
  hands: Card[][];
  stock: Card[];
  discard: Card[];
  melds: Card[][];
  opened: boolean[];
  current: number;
  phase: 'liznout' | 'hrat';
  winner: number;
  turns: number;
}

export interface ZolikyGame {
  readonly state: ZolikyState;
  drawStock(): boolean;
  drawDiscard(): boolean;
  /** Vyložení jedné či více kombinací najednou (kvůli 42 bodům při otevření). */
  meld(groups: number[][]): string | null;
  layOff(cardId: number, meldIndex: number): boolean;
  discard(cardId: number): boolean;
  /** Celý tah počítače. */
  aiTurn(): void;
}

export function createZoliky(seed: string): ZolikyGame {
  const rng: Rng = createRng(`zoliky:${seed}`);
  const deck = rng.shuffle(fullDeck());
  const hands = [deck.splice(0, HAND_SIZE), deck.splice(0, HAND_SIZE)];
  const state: ZolikyState = { hands, stock: deck, discard: [deck.pop()!], melds: [], opened: [false, false], current: 0, phase: 'liznout', winner: -1, turns: 0 };

  const hand = (): Card[] => state.hands[state.current]!;
  const take = (ids: number[]): Card[] => ids.map((id) => hand().find((c) => c.id === id)!).filter(Boolean);
  const removeIds = (ids: number[]): void => { state.hands[state.current] = hand().filter((c) => !ids.includes(c.id)); };
  const refill = (): void => {
    if (state.stock.length > 0) return;
    const top = state.discard.pop()!;
    state.stock = rng.shuffle(state.discard);
    state.discard = [top];
  };
  const checkWin = (): void => { if (hand().length === 0) state.winner = state.current; };

  const game: ZolikyGame = {
    state,
    drawStock() {
      if (state.phase !== 'liznout' || state.winner >= 0) return false;
      refill();
      hand().push(state.stock.pop()!);
      state.phase = 'hrat';
      return true;
    },
    drawDiscard() {
      if (state.phase !== 'liznout' || state.discard.length === 0 || state.winner >= 0) return false;
      hand().push(state.discard.pop()!);
      state.phase = 'hrat';
      return true;
    },
    meld(groups) {
      if (state.phase !== 'hrat') return 'Nejdřív si lízni.';
      const all = groups.flat();
      if (new Set(all).size !== all.length) return 'Karta je ve dvou kombinacích.';
      // Po vyložení musí zbýt karta na odhození.
      if (all.length >= hand().length) return 'Jednu kartu si nech na odhození.';
      let points = 0;
      const infos: MeldInfo[] = [];
      for (const g of groups) {
        const info = analyzeMeld(take(g));
        if (!info) return 'Tohle není platná skupina ani postupka.';
        infos.push(info);
        points += info.points;
      }
      if (!state.opened[state.current] && points < OPENING) return `Poprvé musíš vyložit aspoň ${OPENING} bodů (máš ${points}).`;
      infos.forEach((info) => state.melds.push(info.order));
      removeIds(all);
      state.opened[state.current] = true;
      return null;
    },
    layOff(cardId, meldIndex) {
      if (state.phase !== 'hrat' || !state.opened[state.current]) return false;
      if (hand().length <= 1) return false;
      const card = hand().find((c) => c.id === cardId);
      const meld = state.melds[meldIndex];
      if (!card || !meld) return false;
      const info = analyzeMeld([...meld, card]);
      if (!info) return false;
      state.melds[meldIndex] = info.order;
      removeIds([cardId]);
      return true;
    },
    discard(cardId) {
      if (state.phase !== 'hrat') return false;
      const card = hand().find((c) => c.id === cardId);
      if (!card) return false;
      removeIds([cardId]);
      state.discard.push(card);
      checkWin();
      if (state.winner < 0) {
        state.current = 1 - state.current;
        state.phase = 'liznout';
        state.turns++;
      }
      return true;
    },
    aiTurn() {
      if (state.winner >= 0) return;
      // Vrchní kartu z odhozu vezme, jen když s ní hned něco složí.
      const top = state.discard[state.discard.length - 1];
      const withTop = top ? bestMelds([...hand(), top]) : [];
      const usesTop = top && withTop.some((g) => g.some((c) => c.id === top.id));
      if (usesTop) game.drawDiscard(); else game.drawStock();
      const melds = bestMelds(hand());
      const pts = melds.reduce((n, g) => n + (analyzeMeld(g)?.points ?? 0), 0);
      const used = melds.flat().length;
      if (melds.length && used < hand().length && (state.opened[state.current] || pts >= OPENING)) game.meld(melds.map((g) => g.map((c) => c.id)));
      if (state.opened[state.current]) {
        let changed = true;
        while (changed && hand().length > 1) {
          changed = false;
          for (const c of [...hand()]) {
            const k = state.melds.findIndex((m) => analyzeMeld([...m, c]) != null);
            if (k >= 0 && hand().length > 1) { game.layOff(c.id, k); changed = true; break; }
          }
        }
      }
      // Odhodí kartu, která nejméně pomáhá: ne žolíka, ne kartu se sousedy.
      const usefulness = (c: Card): number => {
        if (isJoker(c)) return 1000;
        let u = 0;
        for (const o of hand()) {
          if (o === c || isJoker(o)) continue;
          if (o.rank === c.rank && o.suit !== c.suit) u += 6;
          if (o.suit === c.suit && Math.abs(o.rank - c.rank) <= 2) u += 5;
        }
        return u - rankPoints(c.rank) * 0.3;
      };
      const worst = [...hand()].sort((a, b) => usefulness(a) - usefulness(b))[0]!;
      game.discard(worst.id);
    },
  };
  return game;
}
