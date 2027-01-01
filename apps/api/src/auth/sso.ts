/**
 * Přihlášení přes vevit.cz (D-002, D-004).
 *
 * Cookie `__Host-vvsession` se mezi doménami nepřenese, proto vevit.cz vydá
 * krátký podepsaný ticket a games.vevit.cz ho vymění za vlastní session.
 *
 * Tvar ticketu: `base64url(JSON).podpis`, podpis je HMAC-SHA256 se sdíleným
 * tajemstvím `GAMES_SSO_SECRET`. Platí 60 s a jde použít jednou.
 *
 * Ticket nese `s` (state), který hry před přesměrováním uložily do cookie
 * prohlížeče. Přijme se jen z toho prohlížeče, který přihlášení zahájil —
 * útočník tak hráči nepodstrčí ticket vlastního účtu (login CSRF) a ukradený
 * ticket bez cookie nic nedá, ani kdyby ho druhý proces ještě nezná.
 */

import { sign, verifySignature } from './session.js';

export const SSO_TTL_MS = 60_000;

export interface SsoClaims {
  /** Neměnné ID účtu na vevit.cz. */
  uid: string;
  nick: string;
  /** Konec platnosti, ms od epochy. */
  exp: number;
  /** Jednorázové číslo ticketu. */
  n: string;
  /** State z cookie prohlížeče, který přihlášení zahájil. */
  s: string;
}

export function createTicket(claims: SsoClaims, secret: string): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export type TicketResult =
  | { ok: true; claims: SsoClaims }
  | { ok: false; reason: 'tvar' | 'podpis' | 'vyprsel' };

export function verifyTicket(ticket: string, secret: string, now: number): TicketResult {
  if (!secret) return { ok: false, reason: 'podpis' };
  const dot = ticket.indexOf('.');
  if (dot < 1 || ticket.length > 2048) return { ok: false, reason: 'tvar' };
  const body = ticket.slice(0, dot);
  if (!verifySignature(body, ticket.slice(dot + 1), secret)) return { ok: false, reason: 'podpis' };

  let claims: SsoClaims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SsoClaims;
  } catch {
    return { ok: false, reason: 'tvar' };
  }
  if (
    typeof claims.uid !== 'string' || !/^[0-9a-zA-Z-]{8,64}$/.test(claims.uid)
    || typeof claims.nick !== 'string' || typeof claims.n !== 'string' || typeof claims.s !== 'string'
    || typeof claims.exp !== 'number'
  ) {
    return { ok: false, reason: 'tvar' };
  }
  // Ticket z budoucnosti delší než TTL je podezřelý stejně jako prošlý.
  if (claims.exp < now || claims.exp > now + SSO_TTL_MS) return { ok: false, reason: 'vyprsel' };
  return { ok: true, claims };
}

/** Pamatuje si použité tickety do jejich vypršení, aby šly použít jen jednou. */
export function createTicketLedger(): (nonce: string, exp: number, now: number) => boolean {
  const used = new Map<string, number>();
  return (nonce, exp, now) => {
    for (const [key, until] of used) if (until < now) used.delete(key);
    if (used.has(nonce)) return false;
    used.set(nonce, exp);
    return true;
  };
}

export const STATE_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
