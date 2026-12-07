/**
 * Oko bere — sbírej karty k 21, ale nepřetáhni. Proti bankéři.
 *
 * Mariášové karty: 7–10 za svou hodnotu, spodek a svršek 1, král 2,
 * eso 11. Dvě esa hned z rozdání jsou „oko" a berou. Bankéř líže, dokud
 * nemá aspoň 17; při shodě bere bankéř.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const OKO_BERE_RULES_VERSION = 1;

export interface Card { suit: number; rank: number }
export type Phase = 'sazka' | 'hrac' | 'banker' | 'vysledek' | 'konec';
export type Outcome = 'oko' | 'vyhra' | 'prohra' | 'pretah' | 'bankerPretah' | null;

export const ROUNDS = 10;
export const START_CHIPS = 100;

export const cardValue = (c: Card): number => (c.rank <= 10 ? c.rank : c.rank === 11 || c.rank === 12 ? 1 : c.rank === 13 ? 2 : 11);
export const handValue = (h: Card[]): number => h.reduce((n, c) => n + cardValue(c), 0);
export const isOko = (h: Card[]): boolean => h.length === 2 && h.every((c) => c.rank === 14);

export interface OkoState {
  chips: number;
  round: number;
  bet: number;
  player: Card[];
  bank: Card[];
  deck: Card[];
  phase: Phase;
  outcome: Outcome;
}

export interface OkoGame {
  readonly state: OkoState;
  placeBet(amount: number): boolean;
  hit(): boolean;
  stand(): boolean;
  /** Jeden tah bankéře; vrací true, když bankéř skončil. */
  bankStep(): boolean;
  nextRound(): boolean;
}

export function createOkoBere(seed: string): OkoGame {
  const rng: Rng = createRng(`oko:${seed}`);
  const newDeck = (): Card[] => {
    const d: Card[] = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 7; rank <= 14; rank++) d.push({ suit, rank });
    return rng.shuffle(d);
  };
  const state: OkoState = { chips: START_CHIPS, round: 1, bet: 0, player: [], bank: [], deck: newDeck(), phase: 'sazka', outcome: null };

  const settle = (outcome: Outcome): void => {
    state.outcome = outcome;
    if (outcome === 'oko') state.chips += state.bet * 2;
    else if (outcome === 'vyhra' || outcome === 'bankerPretah') state.chips += state.bet;
    else state.chips -= state.bet;
    state.phase = state.chips <= 0 || state.round >= ROUNDS ? 'konec' : 'vysledek';
  };

  return {
    state,
    placeBet(amount) {
      if (state.phase !== 'sazka' || amount <= 0 || amount > state.chips) return false;
      state.bet = amount;
      state.deck = newDeck();
      state.player = [state.deck.pop()!, state.deck.pop()!];
      state.bank = [];
      state.phase = 'hrac';
      if (isOko(state.player)) settle('oko');
      return true;
    },
    hit() {
      if (state.phase !== 'hrac') return false;
      state.player.push(state.deck.pop()!);
      if (handValue(state.player) > 21) settle('pretah');
      return true;
    },
    stand() {
      if (state.phase !== 'hrac') return false;
      state.phase = 'banker';
      return true;
    },
    bankStep() {
      if (state.phase !== 'banker') return true;
      const mine = handValue(state.player);
      const bank = handValue(state.bank);
      if (isOko(state.bank)) { settle('prohra'); return true; }
      if (bank > 21) { settle('bankerPretah'); return true; }
      // Bankéř líže do 17, a dál jen když hráč vede.
      if (bank < 17 || (bank < mine && bank < 21)) {
        state.bank.push(state.deck.pop()!);
        return false;
      }
      settle(mine > bank ? 'vyhra' : 'prohra');
      return true;
    },
    nextRound() {
      if (state.phase !== 'vysledek') return false;
      state.round++;
      state.phase = 'sazka';
      state.player = [];
      state.bank = [];
      state.outcome = null;
      return true;
    },
  };
}
