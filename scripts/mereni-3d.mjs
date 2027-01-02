#!/usr/bin/env node
/**
 * Měření a snímky 3D her (docs/GRAFIKA-3D.md).
 *
 *   pnpm mereni:build                        sestavení s vývojovým přehledem
 *   node scripts/mereni-3d.mjs cas           čas snímku, draw calls, paměť
 *   node scripts/mereni-3d.mjs snimky        opakovatelné snímky do screenshots/3d
 *   node scripts/mereni-3d.mjs zdroje        desetkrát otevřít a zavřít, ztráta kontextu
 *
 * ONLY=minigolf,okruh omezí hry, NIZKA=1 zapne nízkou kvalitu, OUT=složka,
 * OKNA=pocitac,pocitac2x,telefon omezí rozlišení. Čas se měří po jedné hře bez
 * stropu snímkové frekvence, jinak by grafika podtaktovala a čísla by lhala.
 */

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = Number(process.env.PORT ?? 4199);
const BASE = `http://127.0.0.1:${PORT}`;
const rezim = process.argv[2] ?? 'cas';
const OUT = resolve(process.env.OUT ?? 'screenshots/3d');
const nizka = process.env.NIZKA === '1';

/**
 * `uvod` v ms do chvíle, kdy je ve hře co měřit; `hraj` běží každých 400 ms.
 * `seed` je vybraný tak, aby hra bez ovládání vydržela celé měření a bylo
 * v ní co vidět (Podzemí kouká do dlouhé chodby, Okruh stojí krátce po startu).
 */
const HRY = {
  podzemi: { uvod: 1600, seed: 'mereni-159' },
  tocenka: { uvod: 800, drz: 'ArrowRight' },
  'tri-pohledy': { uvod: 2400, uroven: 10, hraj: ['Space', 'ArrowRight', 'Space', 'ArrowDown'] },
  naklon: { uvod: 800, uroven: 7 },
  minigolf: { uvod: 800, uroven: 7 },
  vlastovka: { uvod: 1600, seed: 'mereni-17' },
  okruh: { uvod: 3600, drz: 'ArrowUp' },
  kulickodraha: { uvod: 1600, seed: 'mereni-289' },
};
const OKNA = {
  pocitac: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
  pocitac2x: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 },
  telefon: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const vyber = (vse, env) => Object.keys(vse).filter((k) => !env || env.split(',').includes(k));
const hry = vyber(HRY, process.env.ONLY), okna = vyber(OKNA, process.env.OKNA);

async function spust() {
  const server = spawn('node_modules/.bin/vite', ['preview', '--outDir', 'dist-nahled', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: 'apps/portal', stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) return server;
    await new Promise((r) => setTimeout(r, 200));
  }
  server.kill();
  throw new Error('Server s měřicím sestavením neběží. Nejdřív `pnpm mereni:build`.');
}

/** Stránka s pevným seedem, bez service workeru a se zvolenou úrovní. */
async function novyKontext(browser, okno) {
  const context = await browser.newContext({ ...OKNA[okno], serviceWorkers: 'block' });
  await context.route('**/api/**', (route) => route.request().url().endsWith('/runs/start')
    ? route.fulfill({ json: { runId: 'mereni', seed: HRY[route.request().postDataJSON().gameSlug]?.seed ?? 'mereni-3d' } })
    : route.fulfill({ status: 503, json: {} }));
  await context.addInitScript(({ urovne, nizka: low }) => {
    for (const [slug, last] of urovne) localStorage.setItem(`vevit.games.${slug}.levels`, JSON.stringify({ v: 1, savedAt: 0, data: { unlocked: 99, stars: {}, last } }));
    localStorage.setItem('vevit.games.settings', JSON.stringify({ muted: true, lowQuality: low }));
  }, { urovne: Object.entries(HRY).filter(([, h]) => h.uroven).map(([s, h]) => [s, h.uroven]), nizka });
  return context;
}

const chyby = [];
async function otevri(context, slug, okno) {
  const page = await context.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Failed to load resource|Service Worker registration blocked|GPU stall due to ReadPixels/.test(m.text())) chyby.push(`${okno} ${slug}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => chyby.push(`${okno} ${slug}: ${e.message}`));
  return page;
}
const platno = (page) => page.waitForSelector('.hra__host canvas', { timeout: 15_000 });

async function hraj(page, hra, ms, cekej) {
  if (hra.drz) await page.keyboard.down(hra.drz);
  for (let t = 0, i = 0; t < ms; t += 400, i++) {
    const klavesa = hra.hraj?.[i % hra.hraj.length];
    if (klavesa) { await page.keyboard.down(klavesa); await cekej(60); await page.keyboard.up(klavesa); }
    await cekej(Math.min(400, ms - t) - (klavesa ? 60 : 0));
  }
}

const stavCpu = () => cpus().reduce(([b, t], { times: c }) => { const vse = c.user + c.nice + c.sys + c.irq + c.idle; return [b + vse - c.idle, t + vse]; }, [0, 0]);
const vytizeni = (a, b) => (b[0] - a[0]) / Math.max(1, b[1] - a[1]);
/** Počká, až na stroji nic jiného moc neběží; nejvýš 6 s. */
async function klid() {
  for (let i = 0; i < 12; i++) {
    const a = stavCpu();
    await new Promise((r) => setTimeout(r, 500));
    const v = vytizeni(a, stavCpu());
    if (v < 0.3 || i === 11) return v;
  }
}

async function cas(browser) {
  const vysledky = [];
  for (const okno of okna) {
    const context = await novyKontext(browser, okno);
    for (const slug of hry) {
      const pred = await klid(), page = await otevri(context, slug, okno), hra = HRY[slug];
      const nacteno = Date.now();
      await page.goto(`${BASE}/cs/${slug}?prehled=ticho`);
      await platno(page);
      const start = Date.now() - nacteno;
      const cekej = (ms) => page.waitForTimeout(ms);
      await hraj(page, hra, hra.uvod, cekej);
      await page.evaluate(() => window.prehled3d.vynuluj());
      await hraj(page, { hraj: hra.hraj }, 2000, cekej);
      await cekej(700); // výsledky z grafiky chodí se zpožděním
      const s = await page.evaluate(() => window.prehled3d.souhrn(480));
      const konec = await page.locator('[role="dialog"]').count();
      await page.evaluate(() => window.prehled3d.rozeber());
      await cekej(150);
      const rozbor = await page.evaluate(() => window.prehled3d.rozbor());
      vysledky.push({ okno, slug, ciziZatez: pred, start, konec, ...s, rozbor });
      await page.close();
    }
    await context.close();
  }
  const c = (n, d = 1) => (n == null ? '–' : n.toFixed(d).replace('.', ','));
  const radky = vysledky.map((v) => `| ${v.okno} | ${v.slug}${v.konec ? ' (!)' : ''} | ${v.platno} | ${c(v.prumer)} / ${c(v.interval95)} | ${c(v.cpu, 2)} | ${c(v.gpu, 2)} | ${v.kresleni} | ${c(v.trojuhelniky / 1000, 0)} | ${c(v.texturyMB)} | ${c(v.platnoMB)} | ${c(v.nahranoKB, 0)} | ${Math.round(v.ciziZatez * 100)} % |`);
  console.log(['| okno | hra | plátno × vzorky | snímek ms prům./95 % | CPU ms | GPU ms | draw calls | troj. tis. | textury+cíle MB | plátno MB (odhad) | nahráno kB/snímek | cizí zátěž CPU |', '|---|---|---|---|---|---|---|---|---|---|---|---|', ...radky].join('\n'));
  writeFileSync(join(OUT, `mereni${nizka ? '-nizka' : ''}.json`), JSON.stringify(vysledky, null, 1));
}

/** Čas snímků posouvá jen skript, vždy o celý krok 60 Hz, takže stejný kód dá stejný obrázek. */
function vlastniHodiny() {
  let ted = 1000, dalsi = 1, fronta = new Map();
  performance.now = () => ted;
  window.requestAnimationFrame = (f) => { fronta.set(dalsi, f); return dalsi++; };
  window.cancelAnimationFrame = (id) => { fronta.delete(id); };
  window.posunSnimky = (n) => { for (; n > 0; n--) { ted += 1000 / 60; const ted1 = fronta; fronta = new Map(); for (const f of ted1.values()) f(ted); } };
}
async function snimky(browser) {
  const fronta = okna.flatMap((okno) => hry.map((slug) => [okno, slug]));
  await Promise.all([0, 1, 2].map(async () => {
    for (let prace = fronta.shift(); prace; prace = fronta.shift()) {
      const [okno, slug] = prace, hra = HRY[slug];
      const context = await novyKontext(browser, okno), page = await otevri(context, slug, okno);
      await page.addInitScript(vlastniHodiny);
      await page.goto(`${BASE}/cs/${slug}?prehled=ticho`);
      await platno(page);
      await hraj(page, hra, Math.max(2400, hra.uvod), (ms) => page.evaluate((n) => window.posunSnimky(n), Math.round((ms * 60) / 1000)));
      await page.waitForTimeout(300); // poslední obraz se na plochu dostane až po chvíli
      await page.screenshot({ path: join(OUT, `${okno}-${slug}${nizka ? '-nizka' : ''}.png`) });
      await context.close();
    }
  }));
  console.log(`Snímky jsou v ${OUT}.`);
}

/** Přechody uvnitř portálu, ať se případný únik opravdu nasčítá. */
async function zdroje(browser) {
  const fronta = [...hry];
  const radky = [];
  await Promise.all([0, 1, 2].map(async () => {
    for (let slug = fronta.shift(); slug; slug = fronta.shift()) {
      const context = await novyKontext(browser, 'pocitac'), page = await otevri(context, slug, 'zdroje');
      const jdi = (cesta) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, cesta);
      await page.goto(`${BASE}/cs/nastaveni?prehled=ticho`);
      const pocty = [], kontexty = [];
      for (let i = 0; i < 10; i++) {
        await jdi(`/cs/${slug}`);
        await platno(page);
        await page.waitForTimeout(350);
        const s = await page.evaluate(() => window.prehled3d.souhrn(10));
        pocty.push(Object.values(s.zdroje).reduce((a, b) => a + b, 0));
        await jdi('/cs/nastaveni');
        await page.waitForSelector('.hra__host', { state: 'detached' });
        await page.waitForTimeout(150);
        kontexty.push(await page.evaluate(() => window.prehled3d.kontextu()));
      }
      // Ztráta kontextu za běhu: po obnově se musí zase kreslit, bez chyb GL.
      await jdi(`/cs/${slug}`);
      await platno(page);
      await page.waitForTimeout(500);
      const obnova = await page.evaluate(async () => {
        const canvas = document.querySelector('.hra__host canvas'), gl = canvas.getContext('webgl2'), ztrata = gl.getExtension('WEBGL_lose_context');
        const cekej = (ms) => new Promise((r) => setTimeout(r, ms));
        const pred = window.prehled3d.souhrn(10);
        ztrata.loseContext(); await cekej(300);
        ztrata.restoreContext(); await cekej(400);
        window.prehled3d.vynuluj(); while (gl.getError()); await cekej(400);
        const po = window.prehled3d.souhrn(10), soucet = (s) => Object.values(s.zdroje).reduce((a, b) => a + b, 0);
        return { kresleniPred: pred.kresleni, kresleniPo: po.kresleni, zdrojePred: soucet(pred), zdrojePo: soucet(po), chybaGl: gl.getError() };
      });
      const zbylo = await page.evaluate(() => window.prehled3d.zbylo()[0]);
      radky.push({ slug, zdrojePriOtevreni: pocty.join(' '), kontextuPoZavreni: kontexty.join(' '), ...obnova, zbyloPriZavreni: JSON.stringify(zbylo) });
      await context.close();
    }
  }));
  for (const r of radky) console.log(JSON.stringify(r));
}

mkdirSync(OUT, { recursive: true });
const server = await spust();
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist', ...(rezim === 'cas' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])],
});
try {
  const p = await browser.newPage();
  console.log('Grafika:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }));
  await p.close();
  await { cas, snimky, zdroje }[rezim](browser);
  for (const ch of new Set(chyby)) console.log('! ' + ch);
} finally {
  await browser.close();
  server.kill();
}
