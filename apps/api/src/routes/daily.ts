/**
 * Denní výzvy.
 *
 * U slovních her vyhodnocuje tipy **server** — odpověď se nikdy nedostane
 * ke klientovi, ani nepřímo (zadání 3.3, 7.2).
 */

import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { evaluateGuess, MAX_GUESSES, WORD_LENGTH } from '@vevit-games/rules/petipismenka';
import { ANSWERS } from '@titles/petipismenka/src/data/words-cs.js';
import type { Store } from '../db/store.js';
import { config } from '../config.js';

/** Dnešní datum v Praze; denní výzvy se mění o půlnoci místního času. */
export function pragueDate(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: config.timezone }).format(now);
}

interface GuessBody {
  guess?: string;
  attempt?: number;
}

/**
 * Dnešní slovo; první tip dne ho vybere a uloží.
 *
 * Výběr je náhodný, ne ze seedu: seed (hra + datum) i slovník jsou veřejné,
 * takže by slovo šlo spočítat dopředu. Při souběhu platí první uložené.
 */
async function todaysWord(store: Store, date: string): Promise<string> {
  return (await store.dailyAnswer('petipismenka', date))
    ?? store.ensureDailyAnswer('petipismenka', date, ANSWERS[randomInt(ANSWERS.length)]!);
}

export function registerDailyRoutes(app: FastifyInstance, store: Store): void {
  app.get('/api/daily', async () => {
    const date = pragueDate();
    // Seedy denních výzev jsou veřejné; odpovědi nikdy.
    return {
      date,
      games: ['kostkopad', 'petipismenka', 'zdvojka'].map((slug) => ({
        slug,
        seed: `daily:${slug}:${date}`,
      })),
    };
  });

  app.post('/api/daily/petipismenka/guess', async (request, reply) => {
    const body = (request.body ?? {}) as GuessBody;
    const guess = (body.guess ?? '').trim().toLowerCase();

    if ([...guess].length !== WORD_LENGTH) {
      return reply.code(400).send({ error: `Tip musí mít ${WORD_LENGTH} znaků.` });
    }
    // Bez stropu by šlo posílat tipy donekonečna a odpověď uhádnout hrubou silou.
    if (typeof body.attempt !== 'number' || body.attempt < 0 || body.attempt >= MAX_GUESSES) {
      return reply.code(400).send({ error: 'Neplatné pořadí pokusu.' });
    }

    const date = pragueDate();
    const answer = await todaysWord(store, date);

    const results = evaluateGuess(guess, answer);
    const won = results.every((r) => r === 'correct');

    // Odpověď dostane jen ten, kdo ji uhodl. Pořadí pokusu hlásí klient, takže
    // „po posledním pokusu" by si ji šlo přečíst hned prvním tipem.
    return reply.send({
      results,
      won,
      answer: won ? answer : undefined,
    });
  });
}
