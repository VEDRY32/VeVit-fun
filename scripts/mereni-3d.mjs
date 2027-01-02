#!/usr/bin/env node
/**
 * Měření a snímky 3D her (docs/GRAFIKA-3D.md).
 *
 *   pnpm mereni:build                        sestavení s vývojovým přehledem
 *   node scripts/mereni-3d.mjs cas           čas snímku, draw calls, paměť
 *   node scripts/mereni-3d.mjs snimky        opakovatelné snímky do screenshots/3d
 *   node scripts/mereni-3d.mjs zdroje        desetkrát otevřít a zavřít, ztráta kontextu
 *   PROTI=složka node scripts/mereni-3d.mjs shoda   porovná obraz se starším sestavením po pixelech
 *
 * ONLY=minigolf,okruh omezí hry, NIZKA=1 zapne nízkou kvalitu, OUT=složka,
 * OKNA=pocitac,pocitac2x,telefon omezí rozlišení, DIST=složka vezme jiné sestavení. Čas se měří po jedné hře bez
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

async function spust(slozka = process.env.DIST, port = PORT) {
  const server = spawn('node_modules/.bin/vite', ['preview', '--outDir', slozka ? resolve(slozka) : 'dist-nahled', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: 'apps/portal', stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://127.0.0.1:${port}`).then((r) => r.ok, () => false)) return server;
    await new Promise((r) => setTimeout(r, 200));
  }
  server.kill();
  throw new Error('Server s měřicím sestavením neběží. Nejdřív `pnpm mereni:build`.');
}

/** Stránka s pevným seedem, bez service workeru a se zvolenou úrovní. */
async function novyKontext(browser, okno, { seed, uroven, low = nizka } = {}) {
  const context = await browser.newContext({ ...OKNA[okno], serviceWorkers: 'block' });
  await context.route('**/api/**', (route) => route.request().url().endsWith('/runs/start')
    ? route.fulfill({ json: { runId: 'mereni', seed: seed ?? HRY[route.request().postDataJSON().gameSlug]?.seed ?? 'mereni-3d' } })
    : route.fulfill({ status: 503, json: {} }));
  await context.addInitScript(({ urovne, nizka: low }) => {
    for (const [slug, last] of urovne) localStorage.setItem(`vevit.games.${slug}.levels`, JSON.stringify({ v: 1, savedAt: 0, data: { unlocked: 99, stars: {}, last } }));
    localStorage.setItem('vevit.games.settings', JSON.stringify({ muted: true, lowQuality: low }));
  }, { urovne: Object.entries(HRY).filter(([, h]) => h.uroven).map(([s, h]) => [s, uroven ?? h.uroven]), nizka: low });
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
  window.posunSnimky = (n, kroku = 1) => { for (; n > 0; n--) { ted += (1000 / 60) * kroku; const ted1 = fronta; fronta = new Map(); for (const f of ted1.values()) f(ted); } };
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

/** Stejný běh ve starém a novém sestavení; WebGL plátno se čte hned po vykreslení, bez HUD. */
const SHODA = {
  podzemi: [{}, { seed: 'mereni-412' }, { seed: 'mereni-57' }],
  tocenka: [{}, { seed: 'b' }],
  'tri-pohledy': [{}, { uroven: 2 }, { uroven: 20 }],
  naklon: [{}, { uroven: 3 }, { uroven: 11 }],
  minigolf: [{}, { uroven: 1 }, { uroven: 4 }, { uroven: 8 }],
  vlastovka: [{}, { seed: 'mereni-24' }, { seed: 'mereni-38' }],
  okruh: [{}, { seed: 'b' }, { seed: 'c', krok: 40 }],
  kulickodraha: [{}, { seed: 'mereni-89' }],
};
const TAHY = { podzemi: ['ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'ArrowLeft'], vlastovka: [null], kulickodraha: [null], okruh: ['ArrowLeft', null, 'ArrowRight', null] };
async function shoda(browser) {
  const staryPort = PORT + 50, stary = await spust(process.env.PROTI, staryPort);
  const prace = hry.flatMap((slug) => [...SHODA[slug].map((v) => [slug, 'pocitac', v]), [slug, 'telefon', {}], [slug, 'pocitac', { low: true }]]);
  const radky = [], OBRAZU = 10;
  const beh = async (base, [slug, okno, v]) => {
    const context = await novyKontext(browser, okno, v), page = await otevri(context, slug, okno), hra = HRY[slug], obrazy = [];
    await page.addInitScript(vlastniHodiny);
    await page.goto(`${base}/cs/${slug}?prehled=ticho`);
    await platno(page);
    // Kreslí se jen každý třetí krok logiky. Vrací otisk; celý obrázek zůstane ve stránce, dokud není potřeba.
    const krok = (n) => page.evaluate((k) => {
      window.posunSnimky(k, 3);
      const c = document.querySelector('.hra__host canvas'), gl = c.getContext('webgl2'), b = new Uint32Array(c.width * c.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(b.buffer));
      let h = 0; for (let i = 0; i < b.length; i++) h = (Math.imul(h, 31) + b[i]) | 0;
      (window.obrazy ??= []).push({ w: c.width, h: c.height, b }); return h;
    }, n);
    if (hra.drz) await page.keyboard.down(hra.drz);
    const tahy = TAHY[slug] ?? ['Space', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'];
    for (let i = 0; i < OBRAZU; i++) {
      const klavesa = tahy[i % tahy.length];
      if (klavesa) await page.keyboard.down(klavesa);
      await krok(5);
      if (klavesa) await page.keyboard.up(klavesa);
      obrazy.push(await krok(i ? v.krok ?? 8 : Math.max(8, Math.round(hra.uvod * 0.02) - 5)));
    }
    return { context, page, obrazy };
  };
  try {
    await Promise.all([0, 1, 2].map(async () => {
      for (let p = prace.shift(); p; p = prace.shift()) {
        const jmeno = `${p[0]}-${p[1]}-${Object.values(p[2]).join('') || 'zaklad'}`;
        const [a, b] = await Promise.all([beh(`http://127.0.0.1:${staryPort}`, p), beh(BASE, p)]);
        const jine = a.obrazy.flatMap((h, i) => (h === b.obrazy[i] ? [] : [i])), q = { jinych: 0, nad8: 0, nejvic: 0 };
        for (const i of jine) {
          // Snímky jsou dva na krok (stisk a puštění), porovnává se ten druhý.
          const png = (beh_) => beh_.page.evaluate((k) => { const { w, h, b: d } = window.obrazy[k], c = document.createElement('canvas'); c.width = w; c.height = h; const o = new ImageData(w, h), zdroj = new Uint32Array(o.data.buffer); for (let y = 0; y < h; y++) zdroj.set(d.subarray((h - 1 - y) * w, (h - y) * w), y * w); c.getContext('2d').putImageData(o, 0, 0); return c.toDataURL(); }, i * 2 + 1);
          const [x, y] = await Promise.all([png(a), png(b)]);
          const rozdil = await b.page.evaluate(async (urls) => {
            const [p1, p2] = await Promise.all(urls.map(async (url) => { const o = new Image(); o.src = url; await o.decode(); const c = new OffscreenCanvas(o.width, o.height).getContext('2d'); c.drawImage(o, 0, 0); return c.getImageData(0, 0, o.width, o.height); }));
            const v = { jinych: 0, nad8: 0, nejvic: 0 }, mapa = new ImageData(p1.width, p1.height);
            for (let k = 0; k < p1.data.length; k += 4) {
              const d = Math.max(Math.abs(p1.data[k] - p2.data[k]), Math.abs(p1.data[k + 1] - p2.data[k + 1]), Math.abs(p1.data[k + 2] - p2.data[k + 2]));
              if (d) { v.jinych++; if (d > 8) v.nad8++; v.nejvic = Math.max(v.nejvic, d); }
              mapa.data[k] = Math.min(255, d * 8); mapa.data[k + 1] = mapa.data[k + 2] = d ? 0 : p1.data[k + 1] / 4; mapa.data[k + 3] = 255;
            }
            const c = document.createElement('canvas'); c.width = p1.width; c.height = p1.height; c.getContext('2d').putImageData(mapa, 0, 0);
            return { ...v, mapa: c.toDataURL() };
          }, [x, y]);
          if (rozdil.jinych > q.jinych) for (const [co, url] of [['pred', x], ['po', y], ['rozdil', rozdil.mapa]]) writeFileSync(join(OUT, `${jmeno}-${co}.png`), Buffer.from(url.split(',')[1], 'base64'));
          for (const klic of ['jinych', 'nad8', 'nejvic']) q[klic] = Math.max(q[klic], rozdil[klic]);
        }
        radky.push(`| ${jmeno} | ${OBRAZU - jine.length}/${OBRAZU} (${new Set(a.obrazy).size} různých) | ${q.jinych} | ${q.nad8} | ${q.nejvic} |`);
        await a.context.close(); await b.context.close();
      }
    }));
  } finally { stary.kill(); }
  console.log(['| běh | shodných snímků | nejvíc jiných bodů | z toho o víc než 8/255 | největší rozdíl |', '|---|---|---|---|---|', ...radky.sort()].join('\n'));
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
  await { cas, snimky, zdroje, shoda }[rezim](browser);
  for (const ch of new Set(chyby)) console.log('! ' + ch);
} finally {
  await browser.close();
  server.kill();
}
