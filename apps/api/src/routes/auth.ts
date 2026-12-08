/**
 * Přihlášení.
 *
 * Produkční přihlášení (`AUTH_PROVIDER=vevit-sso`) čeká na smlouvu s SSO
 * vevit.cz, kterou v repu nemáme. Do té doby je tu jen vývojové přihlášení:
 * vypnuté v produkci, jinak by si kdokoliv mohl založit účet a sbírat XP.
 */

import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import type { Store } from '../db/store.js';
import { createSessionToken, hashToken, sessionCookieHeader } from '../auth/session.js';
import { validateNickname } from '../nickname.js';

export function registerAuthRoutes(app: FastifyInstance, store: Store): void {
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
