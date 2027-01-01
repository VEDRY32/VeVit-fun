/**
 * Spojení do databáze pro Cloudflare Workers.
 *
 * Workers zakazují použít síťové spojení otevřené v jiném požadavku, takže
 * jeden sdílený `pg.Pool` by padal. Každý požadavek proto dostane vlastní
 * malý pool, který se po odeslání odpovědi zavře. `Store` se přitom staví jen
 * jednou a pool aktuálního požadavku si najde přes `AsyncLocalStorage`.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';

interface Scope {
  pool: pg.Pool;
  /** Dotazy, na které API nečeká (`void pool.query(…)`); musí doběhnout před zavřením. */
  pending: Set<Promise<unknown>>;
}

const scopes = new AsyncLocalStorage<Scope>();

function current(): Scope {
  const scope = scopes.getStore();
  if (!scope) throw new Error('Dotaz do databáze mimo požadavek.');
  return scope;
}

/** Vypadá jako `pg.Pool`, ale vždy sáhne po poolu právě běžícího požadavku. */
export const requestPool = {
  query(...args: unknown[]) {
    const { pool, pending } = current();
    const result = (pool.query as (...a: unknown[]) => Promise<unknown>)(...args);
    const done = result.then(() => {}, () => {}).finally(() => pending.delete(done));
    pending.add(done);
    return result;
  },
  connect: () => current().pool.connect(),
  end: async () => {},
} as unknown as pg.Pool;

export async function withRequestPool<T>(
  options: { connectionString: string; max: number },
  waitUntil: (promise: Promise<unknown>) => void,
  fn: () => Promise<T>,
): Promise<T> {
  // Spojení se naváže až s prvním dotazem, takže požadavky bez databáze nic nestojí.
  const scope: Scope = { pool: new pg.Pool(options), pending: new Set() };
  let closing = false;
  scope.pool.on('error', (error) => {
    // Při zavírání hlásí Workers uzavřený socket pokaždé, to není chyba.
    if (!closing) console.error('Spojení s databází spadlo:', error.message);
  });
  try {
    return await scopes.run(scope, fn);
  } finally {
    waitUntil((async () => {
      while (scope.pending.size > 0) await Promise.all(scope.pending);
      closing = true;
      await scope.pool.end();
    })());
  }
}
