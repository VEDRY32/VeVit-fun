/** Konkrétní úlohy workeru. */

import type { Job } from './schedule.js';

export interface WorkerDeps {
  /** Volání API se service oprávněním. */
  api(path: string, body?: unknown): Promise<unknown>;
  logger?: Pick<Console, 'log' | 'error'>;
}

/** Přepočet žebříčků — materializovaný pohled se neobnoví sám. */
export function leaderboardJob(deps: WorkerDeps): Job {
  return {
    name: 'prepocet-zebricku',
    at: { hour: 3, minute: 0 },
    async run() {
      await deps.api('/api/admin/leaderboards/rebuild');
    },
  };
}

/** Záloha databáze. Podrobnosti v ops/RUNBOOK.md §7. */
export function backupJob(deps: WorkerDeps): Job {
  return {
    name: 'zaloha',
    at: { hour: 3, minute: 15 },
    async run() {
      await deps.api('/api/admin/backup');
    },
  };
}

/** Úklid: prošlá sezení a hodnocené běhy, které nikdo nedohrál. */
export function cleanupJob(deps: WorkerDeps): Job {
  return {
    name: 'uklid',
    at: { hour: 4, minute: 0 },
    async run() {
      await deps.api('/api/admin/cleanup');
    },
  };
}

export function allJobs(deps: WorkerDeps): Job[] {
  return [
    leaderboardJob(deps),
    backupJob(deps),
    cleanupJob(deps),
  ];
}
