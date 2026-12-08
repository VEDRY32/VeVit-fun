/**
 * Přihlášení.
 *
 * Produkce: `GET /api/auth/sso?ticket=…` vymění podepsaný ticket z vevit.cz
 * za session (viz `auth/sso.ts`). Vývoj: `POST /api/auth/dev` bez hesla,
 * v produkci vypnuté, jinak by si kdokoliv založil účet a sbíral XP.
 */

import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import type { Store } from '../db/store.js';
import { createSessionToken, hashToken, sessionCookieHeader } from '../auth/session.js';
import { validateNickname } from '../nickname.js';
import { createTicketLedger, verifyTicket } from '../auth/sso.js';

/** Přezdívka z vevit.cz, kterou náš filtr nepustí, se nahradí neutrální. */
function nicknameFromSite(raw: string, uid: string): string {
  const check = validateNickname(raw);
  return check.ok && check.value ? check.value : `Hráč ${uid.replace(/-/g, '').slice(0, 4)}`;
}

export function registerAuthRoutes(app: FastifyInstance, store: Store, now: () => number = Date.now): void {
  if (config.ssoSecret) {
    const firstUse = createTicketLedger();
    app.get<{ Querystring: { ticket?: string } }>('/api/auth/sso', async (request, reply) => {
      const result = verifyTicket(request.query.ticket ?? '', config.ssoSecret, now());
      if (!result.ok || !firstUse(result.claims.n, result.claims.exp, now())) {
        request.log.warn({ reason: result.ok ? 'znovu' : result.reason }, 'SSO ticket odmítnut');
        return reply.code(401).send({ error: 'Přihlášení se nepodařilo. Zkus to znovu z vevit.cz.' });
      }
      const { uid, nick } = result.claims;
      const id = `vevit:${uid}`;
      await store.upsertUser({ id, nickname: nicknameFromSite(nick, uid), role: 'player' });
      const token = createSessionToken();
      await store.createSession(hashToken(token), id, now() + config.sessionTtlDays * 86_400_000);
      reply.header('set-cookie', sessionCookieHeader(token));
      return reply.redirect(config.portalUrl, 302);
    });
  }

  if (config.isProduction) return;

  app.post<{ Body: { nickname?: string } }>('/api/auth/dev', async (request, reply) => {
    const check = validateNickname(request.body?.nickname ?? '');
    const nickname = check.value;
    if (!check.ok || !nickname) return reply.code(400).send({ error: check.reason });

    const id = `dev:${nickname.toLowerCase()}`;
    await store.upsertUser({ id, nickname, role: 'player' });
    const token = createSessionToken();
    await store.createSession(hashToken(token), id, Date.now() + config.sessionTtlDays * 86_400_000);

    reply.header('set-cookie', sessionCookieHeader(token));
    return reply.send({ id, nickname });
  });
}
