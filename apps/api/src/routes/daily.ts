/**
 * Denní výzvy.
 *
 * U slovních her vyhodnocuje tipy **server** — odpověď se nikdy nedostane
 * ke klientovi, ani nepřímo (zadání 3.3, 7.2). Server taky počítá pokusy
 * a zapisuje výsledek (D-027).
 */

import { createHash, randomInt, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { evaluateGuess, normalizeWord, MAX_GUESSES, WORD_LENGTH } from '@vevit-games/rules/petipismenka';
import { GAME_XP } from '@vevit-games/rules/xp';
import { scoringFor } from '@vevit-games/rules/skore';
import { ALLOWED, ANSWERS } from '@titles/petipismenka/src/data/words-cs.js';
import type { RunRecord, Store, UserRecord } from '../db/store.js';
import { isFinished, isWin, type DailyGuess, type DailyPlay, type DailyPlayer } from '../db/daily-guesses.js';
import { parseCookie, sign, userFromRequest, verifySignature } from '../auth/session.js';
import { config } from '../config.js';
import { grantRunXp, type XpAward } from './xp.js';

const SLUG = 'petipismenka';
const MODE = 'denni';

/** Delší přestávka mezi tipy se do času hraní počítá jen takhle dlouhá. */
const MAX_GAP_MS = 5 * 60_000;

/** Dnešní datum v Praze; denní výzvy se mění o půlnoci místního času. */
export function pragueDate(now: Date | number = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: config.timezone }).format(now);
}

interface GuessBody {
  guess?: string;
}

/**
 * Dnešní slovo; první tip dne ho vybere a uloží.
 *
 * Výběr je náhodný, ne ze seedu: seed (hra + datum) i slovník jsou veřejné,
 * takže by slovo šlo spočítat dopředu. Při souběhu platí první uložené.
 */
async function todaysWord(store: Store, date: string): Promise<string> {
  return (await store.dailyAnswer(SLUG, date))
    ?? store.ensureDailyAnswer(SLUG, date, ANSWERS[randomInt(ANSWERS.length)]!);
}

// --- Host ------------------------------------------------------------------
// Cookie nese jen náhodné id podepsané i s datem: nejde podvrhnout a druhý
// den už neplatí, takže hosta mezi dny nesledujeme.

const guestPayload = (date: string, id: string): string => `denni-host:${date}:${id}`;

function readGuest(cookie: string | undefined, date: string): string | null {
  const [id, signature] = (parseCookie(cookie, config.guestCookie) ?? '').split('.');
  if (!id || !signature) return null;
  return verifySignature(guestPayload(date, id), signature, config.sessionSecret) ? id : null;
}

function guestCookieHeader(date: string, id: string): string {
  const value = `${id}.${sign(guestPayload(date, id), config.sessionSecret)}`;
  return `${config.guestCookie}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${2 * 86_400}`;
}

/** Jeden běh na hráče a den: opakovaný zápis narazí na stejné id. */
function dailyRunId(userId: string, date: string): string {
  const h = createHash('sha256').update(`${SLUG}:${MODE}:${date}:${userId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Čas hraní podle serveru: rozestupy tipů a k prvnímu tipu nejkratší uznaná doba. */
function playedMs(guesses: readonly DailyGuess[]): number {
  const times = guesses.map((g) => g.at).sort((a, b) => a - b);
  let total = GAME_XP[SLUG]!.minSeconds * 1000;
  for (let i = 1; i < times.length; i++) total += Math.min(MAX_GAP_MS, times[i]! - times[i - 1]!);
  return Math.round(total);
}

export function registerDailyRoutes(app: FastifyInstance, store: Store, now: () => number = Date.now): void {
  app.get('/api/daily', async () => {
    const date = pragueDate(now());
    // Seedy denních výzev jsou veřejné; odpovědi nikdy.
    return {
      date,
      games: ['kostkopad', 'petipismenka', 'zdvojka'].map((slug) => ({
        slug,
        seed: `daily:${slug}:${date}`,
      })),
    };
  });

  const identify = async (
    request: FastifyRequest, reply: FastifyReply, date: string,
  ): Promise<{ user: UserRecord | null; player: DailyPlayer }> => {
    const user = await userFromRequest(store, request.headers.cookie);
    let guestId = readGuest(request.headers.cookie, date);
    if (!user && !guestId) {
      guestId = randomUUID();
      reply.header('set-cookie', guestCookieHeader(date, guestId));
    }
    return { user, player: { userId: user?.id ?? null, guestId } };
  };

  /**
   * Zapíše dohranou hru přihlášeného hráče: výhru do žebříčku, XP za výhru
   * i prohru. Každý krok jde bezpečně zopakovat, takže když server spadne
   * uprostřed, dokončí to další požadavek a nic se nezdvojí.
   */
  const settle = async (
    user: UserRecord, date: string, guesses: readonly DailyGuess[],
  ): Promise<{ rank?: number; xp?: XpAward }> => {
    const at = now();
    const won = guesses.some(isWin);
    // Prohra má skóre 0: přepočet žebříčků (migrace 0006) ji tak přeskočí.
    const score = won ? guesses.length : 0;
    const durationMs = playedMs(guesses);
    const run: RunRecord = {
      id: dailyRunId(user.id, date), userId: user.id, gameSlug: SLUG, mode: MODE,
      seed: `daily:${SLUG}:${date}:${user.id}`, score, durationMs, status: 'validated',
      createdAt: at - durationMs,
    };
    try {
      await store.createRun(run);
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error;
    }

    const out: { rank?: number; xp?: XpAward } = {};
    if (won) {
      const scoring = scoringFor(SLUG, MODE);
      await store.recordLeaderboardEntry(SLUG, MODE, user.id, user.nickname, score, scoring);
      const board = await store.leaderboard(SLUG, MODE, 'dnes', 100, scoring);
      out.rank = board.find((row) => row.userId === user.id)?.rank;
    }
    const xp = await grantRunXp(store, user, run, { score, durationMs }, at);
    if (xp.awarded > 0) out.xp = xp;
    return out;
  };

  /** Stav hry pro klienta. Odpověď dostane jen ten, kdo slovo uhodl. */
  const present = async (request: FastifyRequest, user: UserRecord | null, date: string, play: DailyPlay) => {
    const finished = isFinished(play.guesses, MAX_GUESSES);
    let outcome: { rank?: number; xp?: XpAward } = {};
    if (finished && user) {
      try {
        outcome = await settle(user, date, play.guesses);
      } catch (error) {
        // Tip už je uložený; zápis výsledku dokončí další načtení hry.
        request.log.error({ err: error }, 'denní slovo: výsledek se nepodařilo zapsat');
      }
    }
    const last = play.guesses.find(isWin);
    return {
      date,
      guesses: play.guesses.map(({ guess, results }) => ({ guess, results })),
      won: Boolean(last),
      finished,
      loggedIn: Boolean(user),
      ...(last ? { answer: last.guess } : {}),
      ...outcome,
    };
  };

  const MOVED = { error: 'Dnešní tipy už jsou na tvém účtu. Přihlas se a pokračuj.' };

  /** Rozehraná hra po načtení stránky. */
  app.get('/api/daily/petipismenka', async (request, reply) => {
    const date = pragueDate(now());
    const { user, player } = await identify(request, reply, date);
    const play = await store.dailyPlay(SLUG, date, player, MAX_GUESSES);
    reply.header('cache-control', 'no-store');
    if (play.status === 'prevedeno') return reply.code(409).send(MOVED);
    return reply.send(await present(request, user, date, play));
  });

  app.post('/api/daily/petipismenka/guess', async (request, reply) => {
    const raw = ((request.body ?? {}) as GuessBody).guess;
    const guess = normalizeWord(typeof raw === 'string' ? raw : '').normalize('NFC');
    if ([...guess].length !== WORD_LENGTH) {
      return reply.code(400).send({ error: `Tip musí mít ${WORD_LENGTH} znaků.` });
    }
    // Bez barev a bez ztráty pokusu, jinak by šlo písmena zkoušet na nesmyslech.
    if (!ALLOWED.has(guess)) return reply.code(400).send({ error: 'Tohle slovo neznáme.' });

    const at = now();
    const date = pragueDate(at);
    const { user, player } = await identify(request, reply, date);
    const results = evaluateGuess(guess, await todaysWord(store, date));
    const play = await store.dailyPlay(SLUG, date, player, MAX_GUESSES, { guess, results, at });

    if (play.status === 'prevedeno') return reply.code(409).send(MOVED);
    const state = await present(request, user, date, play);
    // Barvy nezapočítaného tipu se nesmí vrátit, jinak by šlo hádat dál.
    if (play.status === 'konec') return reply.code(409).send({ error: 'Dnešní hra už skončila.', ...state });
    return reply.send({ results, ...state });
  });
}
