/**
 * Vstup pro Cloudflare Workers (nastavení je ve `wrangler.jsonc`).
 *
 * Portál servíruje Cloudflare jako statické soubory, sem chodí jen `/api/*`.
 *
 * Server se staví při startu Workeru, ne až s požadavkem: Fastify si při
 * registraci cest generuje kód a to Workers dovolují jen tady. Chybějící
 * tajemství start API zastaví, ale portál musí běžet dál, proto to `try`.
 */

import { handleAsNodeRequest } from 'cloudflare:node';
import { withRequestPool, requestPool } from './db/request-pool.js';

interface Env {
  /** Spojení do Postgresu. Přímo to nejde: certifikátu Supabase Workers nevěří. */
  HYPERDRIVE?: { connectionString: string };
}

interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

/** Jen klíč, podle kterého runtime najde server; nic na něm neposlouchá. */
const PORT = 8080;
const POOL_MAX = 2;

/** Varování a chyby jako JSON. Běžné požadavky zapisuje Cloudflare sám. */
function log(level: 'warn' | 'error', data: unknown, message?: string): void {
  if (typeof data === 'string') return console[level](JSON.stringify({ level, message: data }));
  const { err, reason } = (data instanceof Error ? { err: data } : data ?? {}) as { err?: Error; reason?: string };
  // Celý požadavek do logu nepatří: v adrese může být ticket z přihlášení.
  console[level](JSON.stringify({ level, message: message ?? err?.message, reason, stack: err?.stack }));
}

async function start(): Promise<void> {
  const [{ buildServer }, { config }, { createPostgresStore }] = await Promise.all([
    import('./server.js'),
    import('./config.js'),
    import('./db/postgres.js'),
  ]);
  const store = createPostgresStore({ connectionString: '', schema: config.schema, pool: requestPool });
  const app = buildServer(store, { workers: true });
  // Bez pino má Fastify prázdný logger, společný i pro `request.log`.
  Object.assign(app.log, {
    warn: (data: unknown, message?: string) => log('warn', data, message),
    error: (data: unknown, message?: string) => log('error', data, message),
    fatal: (data: unknown, message?: string) => log('error', data, message),
  });
  await app.ready();
  app.server.listen(PORT);
}

let startError: unknown;
try {
  await start();
} catch (error) {
  startError = error;
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    if (startError || !env.HYPERDRIVE) {
      log('error', startError ?? new Error('Ve wrangler.jsonc chybí hyperdrive.'));
      return Response.json({ error: 'API není nastavené.' }, { status: 503 });
    }

    // Fastify bere IP z `x-forwarded-for`, a to si klient může vymyslet.
    // `cf-connecting-ip` nastavuje Cloudflare.
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') ?? '127.0.0.1');

    const response = await withRequestPool(
      { connectionString: env.HYPERDRIVE.connectionString, max: POOL_MAX },
      (promise) => ctx.waitUntil(promise),
      () => handleAsNodeRequest(PORT, new Request(request, { headers })),
    );
    const result = new Response(response.body, response);
    result.headers.set('cache-control', 'no-store');
    result.headers.set('x-content-type-options', 'nosniff');
    return result;
  },
};
