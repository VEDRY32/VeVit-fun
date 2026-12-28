import { afterEach, describe, expect, it, vi } from 'vitest';
import { createKvizClient } from '../klient.js';

interface R { index: number }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('klient kvízů při výpadku', () => {
  const client = createKvizClient<R, { points: number }>('pocet');

  it('rozliší výpadek od odmítnutého tipu', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply(502, {})).mockResolvedValueOnce(reply(400, { error: 'Špatný tip.' })));
    expect(await client.answer('id', 1)).toMatchObject({ ok: false, net: true });
    expect(await client.answer('id', 1)).toMatchObject({ ok: false, net: true });
    expect(await client.answer('id', 1)).toEqual({ ok: false, error: 'Špatný tip.', net: false });
  });

  it('pošle tip znovu, když na server vůbec nedorazil', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(200, { score: 5, done: false, round: { index: 2 } }))
      .mockResolvedValueOnce(reply(200, { reveal: { points: 80 }, score: 85, done: false, round: { index: 3 } }));
    vi.stubGlobal('fetch', fetch);
    const r = await client.retry('id', 12, (round) => round.index === 2);
    expect(r).toMatchObject({ ok: true, data: { score: 85, reveal: { points: 80 } } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('nepošle tip podruhé, když se ztratila jen odpověď', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(200, { score: 85, done: false, round: { index: 3 } }));
    vi.stubGlobal('fetch', fetch);
    const r = await client.retry('id', 12, (round) => round.index === 2);
    expect(r).toMatchObject({ ok: true, data: { reveal: null, score: 85, round: { index: 3 } } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
