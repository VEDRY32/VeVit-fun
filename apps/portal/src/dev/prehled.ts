/**
 * Vývojový přehled 3D vykreslování: draw calls, trojúhelníky, paměť a čas.
 *
 * Napojí se zvenku na WebGL2 kontext a na `requestAnimationFrame`, takže
 * renderer ani hry o něm nevědí. Zapíná ho `?prehled` v adrese, a to jen ve
 * vývoji a v měřicím sestavení (`--mode mereni`); v ostrém balíku kód není.
 * `?prehled=ticho` měří bez panelu na obrazovce, používá ho `scripts/mereni-3d.mjs`.
 */

const OKNO = 120;
const DRUHY = ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'VertexArray', 'Program', 'Shader'] as const;
type Druh = (typeof DRUHY)[number];
type Pruchod = 'obraz' | 'stin' | 'mezikrok';

interface Pocty { kresleni: number; instance: number; trojuhelniky: number }
/** Co by ušetřil ořez a nižší detail; počítá se jen na vyžádání. */
interface Rozbor {
  instance: number; videt: number; trojuhelniky: number; trojuhelnikyVidet: number;
  /** Trojúhelníky viditelných instancí, které mají na obrazovce pod 12 a pod 40 px. */
  pod12: number; pod40: number;
}
interface Sit { stred: [number, number, number]; polomer: number }
interface Kontext {
  gl: WebGL2RenderingContext;
  zije: Record<Druh, Set<object>>;
  bajty: Map<object, number>;
  snimek: Record<Pruchod, Pocty>;
  nahrano: number;
  casovac: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  dotaz: WebGLQuery | null;
  cekaji: { dotaz: WebGLQuery; pruchod: Pruchod; snimek: number }[];
  pruchod(): Pruchod;
  rozbor: Record<Pruchod, Rozbor> | null;
}

interface Zaznam { interval: number; cpu: number; nahrano: number; pruchody: Record<Pruchod, Pocty>; gpu: Record<Pruchod, number> | null; cislo: number }

const PRUCHODY: Pruchod[] = ['stin', 'mezikrok', 'obraz'];
const prazdne = <T>(f: () => T): Record<Pruchod, T> => ({ obraz: f(), stin: f(), mezikrok: f() });
const nula = (): Pocty => ({ kresleni: 0, instance: 0, trojuhelniky: 0 });
const nulaRozbor = (): Rozbor => ({ instance: 0, videt: 0, trojuhelniky: 0, trojuhelnikyVidet: 0, pod12: 0, pod40: 0 });
const median = (a: number[]): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; };
const kvantil = (a: number[], q: number): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]!; };

const kontexty = new Set<Kontext>();
const zaznamy: Zaznam[] = [];
let cislo = 0;
let kreslil: Kontext | null = null;
let chciRozbor = false;
let posledniRozbor: Record<Pruchod, Rozbor> | null = null;

/** Bajty na pixel podle vnitřního formátu. */
function bajtyNaPixel(gl: WebGL2RenderingContext, format: number): number {
  switch (format) {
    case gl.R8: return 1;
    case gl.DEPTH_COMPONENT16: case gl.RG8: return 2;
    case gl.RGBA16F: case gl.DEPTH32F_STENCIL8: return 8;
    case gl.RGBA32F: return 16;
    default: return 4;
  }
}

function sleduj(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): void {
  const g = gl as unknown as Record<string, (...a: never[]) => unknown>;
  const zije = Object.fromEntries(DRUHY.map((d) => [d, new Set<object>()])) as Record<Druh, Set<object>>;
  const bajty = new Map<object, number>();
  let fbo: object | null = null;
  let textura: object | null = null;
  let render: object | null = null;
  let vao: object | null = null;
  let buffer: object | null = null;
  const jenHloubka = new WeakSet<object>();
  const maBarvu = new WeakSet<object>();
  // Podklady pro rozbor: jména uniformů, poslední matice a obalové koule sítí.
  const jmena = new WeakMap<object, string>();
  const data = new WeakMap<object, Float32Array>();
  const site = new WeakMap<object, Sit>();
  let viewProj: Float32Array | null = null;
  let model: Float32Array | null = null;
  let instance: Float32Array | null = null;
  let jeInstance = false;

  const k: Kontext = {
    gl, zije, bajty, snimek: prazdne(nula), nahrano: 0, dotaz: null, cekaji: [], rozbor: null,
    casovac: gl.getExtension('EXT_disjoint_timer_query_webgl2') as Kontext['casovac'],
    pruchod: () => (!fbo ? 'obraz' : jenHloubka.has(fbo) && !maBarvu.has(fbo) ? 'stin' : 'mezikrok'),
  };
  kontexty.add(k);

  /** Zavolá `pred` a pak původní metodu. */
  const pred = (jmeno: string, fn: (a: never[]) => void): void => {
    const puvodni = g[jmeno]!.bind(gl);
    g[jmeno] = (...a: never[]) => { fn(a); return puvodni(...a); };
  };

  for (const d of DRUHY) {
    const vytvor = g[`create${d}`]!.bind(gl), smaz = g[`delete${d}`]!.bind(gl);
    g[`create${d}`] = (...a: never[]) => { const o = vytvor(...a) as object | null; if (o) zije[d].add(o); return o; };
    g[`delete${d}`] = (...a: never[]) => { const o = a[0] as object | null; if (o) { zije[d].delete(o); bajty.delete(o); } return smaz(...a); };
  }

  pred('bindFramebuffer', (a) => { const cil = a[1] as object | null; if (cil !== fbo && k.dotaz) { ukonciDotaz(k); fbo = cil; zacniDotaz(k); } else fbo = cil; });
  pred('bindTexture', (a) => { textura = a[1] as object | null; });
  pred('bindRenderbuffer', (a) => { render = a[1] as object | null; });
  pred('bindVertexArray', (a) => { vao = a[0] as object | null; });
  pred('bindBuffer', (a) => { if (a[0] === gl.ARRAY_BUFFER) buffer = a[1] as object | null; });
  pred('framebufferTexture2D', (a) => { if (fbo) (a[1] === gl.DEPTH_ATTACHMENT ? jenHloubka : maBarvu).add(fbo); });
  pred('framebufferRenderbuffer', (a) => { if (fbo && a[1] !== gl.DEPTH_ATTACHMENT && a[1] !== gl.DEPTH_STENCIL_ATTACHMENT) maBarvu.add(fbo); });

  const pamet = (o: object | null, b: number): void => { if (o) bajty.set(o, b); };
  const mip = (urovne: number, w: number, h: number, hloubka: number, bpp: number): number => { let s = 0; for (let i = 0; i < urovne; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * hloubka * bpp; return s; };
  pred('texImage2D', (a) => { const [, uroven, format, w, h] = a as unknown as number[]; if (typeof h === 'number' && uroven === 0) pamet(textura, w! * h * bajtyNaPixel(gl, format!)); });
  pred('texStorage2D', (a) => { const [cil, n, format, w, h] = a as unknown as number[]; pamet(textura, mip(n!, w!, h!, cil === gl.TEXTURE_CUBE_MAP ? 6 : 1, bajtyNaPixel(gl, format!))); });
  pred('texStorage3D', (a) => { const [, n, format, w, h, d] = a as unknown as number[]; pamet(textura, mip(n!, w!, h!, d!, bajtyNaPixel(gl, format!))); });
  pred('renderbufferStorage', (a) => { const [, format, w, h] = a as unknown as number[]; pamet(render, w! * h! * bajtyNaPixel(gl, format!)); });
  pred('renderbufferStorageMultisample', (a) => { const [, n, format, w, h] = a as unknown as number[]; pamet(render, n! * w! * h! * bajtyNaPixel(gl, format!)); });
  pred('bufferData', (a) => {
    const od = (a[3] as unknown as number | undefined) ?? 0, kolik = a[4] as unknown as number | undefined;
    const zdroj = kolik ? (a[1] as unknown as Float32Array).subarray(od, od + kolik) : a[1] as unknown, b = typeof zdroj === 'number' ? zdroj : (zdroj as ArrayBufferView).byteLength;
    pamet(buffer, b);
    k.nahrano += b;
    if (!(zdroj instanceof Float32Array) || !buffer) return;
    if (a[2] === gl.STATIC_DRAW) data.set(buffer, zdroj); else instance = zdroj;
  });
  pred('bufferSubData', (a) => { const zdroj = a[2] as unknown as ArrayBufferView; k.nahrano += zdroj.byteLength; if (zdroj instanceof Float32Array) instance = zdroj; });
  pred('vertexAttribPointer', (a) => {
    const p = a[0] === 0 && buffer && vao ? data.get(buffer) : undefined;
    if (!p || !vao) return;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i++) { const o = i % 3; min[o] = Math.min(min[o]!, p[i]!); max[o] = Math.max(max[o]!, p[i]!); }
    const stred: Sit['stred'] = [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, (min[2]! + max[2]!) / 2];
    let polomer = 0;
    for (let i = 0; i < p.length; i += 3) polomer = Math.max(polomer, Math.hypot(p[i]! - stred[0], p[i + 1]! - stred[1], p[i + 2]! - stred[2]));
    site.set(vao, { stred, polomer });
  });

  const misto = gl.getUniformLocation.bind(gl);
  gl.getUniformLocation = (program, jmeno) => { const l = misto(program, jmeno); if (l) jmena.set(l, jmeno); return l; };
  pred('uniformMatrix4fv', (a) => {
    if (!chciRozbor || !a[0]) return;
    const jmeno = jmena.get(a[0]), m = a[2] as unknown as Float32Array;
    if (jmeno === 'uViewProj') viewProj = new Float32Array(m); else if (jmeno === 'uModel') model = new Float32Array(m);
  });
  pred('uniform1i', (a) => { if (a[0] && jmena.get(a[0]) === 'uInstanced') jeInstance = Boolean(a[1]); });

  const rozeber = (troj: number, pocet: number): void => {
    const sit = vao && site.get(vao), m = jeInstance ? instance : model;
    if (!k.rozbor || !sit || !viewProj || !m) return;
    const r = k.rozbor[k.pruchod()], v = viewProj, vyska = fbo ? 0 : gl.drawingBufferHeight;
    // Roviny záběru jsou součty a rozdíly řádků matice; délka normály je měřítko.
    const radek = (i: number): number[] => [v[i]!, v[4 + i]!, v[8 + i]!, v[12 + i]!], w = radek(3);
    const roviny = [0, 1, 2].flatMap((i) => [1, -1].map((z) => { const q = w.map((x, j) => x + z * radek(i)[j]!), l = Math.hypot(q[0]!, q[1]!, q[2]!) || 1; return q.map((x) => x / l); }));
    const meritko = Math.hypot(v[1]!, v[5]!, v[9]!);
    for (let i = 0; i < pocet; i++) {
      const o = i * 16, [x, y, z] = sit.stred;
      const c = [0, 1, 2].map((j) => m[o + j]! * x + m[o + 4 + j]! * y + m[o + 8 + j]! * z + m[o + 12 + j]!);
      const polomer = sit.polomer * Math.max(Math.hypot(m[o]!, m[o + 1]!, m[o + 2]!), Math.hypot(m[o + 4]!, m[o + 5]!, m[o + 6]!), Math.hypot(m[o + 8]!, m[o + 9]!, m[o + 10]!));
      r.instance++; r.trojuhelniky += troj;
      if (roviny.some((q) => q[0]! * c[0]! + q[1]! * c[1]! + q[2]! * c[2]! + q[3]! < -polomer)) continue;
      r.videt++; r.trojuhelnikyVidet += troj;
      const hloubka = Math.max(0.001, w[0]! * c[0]! + w[1]! * c[1]! + w[2]! * c[2]! + w[3]!), px = (polomer * meritko * vyska) / hloubka;
      if (vyska && px < 12) r.pod12 += troj; else if (vyska && px < 40) r.pod40 += troj;
    }
  };
  const kresli = (vrcholy: number, pocet: number): void => {
    const s = k.snimek[k.pruchod()], troj = vrcholy / 3;
    s.kresleni++; s.instance += pocet; s.trojuhelniky += troj * pocet;
    kreslil = k;
    if (chciRozbor) { k.rozbor ??= prazdne(nulaRozbor); rozeber(troj, pocet); }
  };
  pred('drawArrays', (a) => kresli(a[2] as unknown as number, 1));
  pred('drawElements', (a) => kresli(a[1] as unknown as number, 1));
  pred('drawArraysInstanced', (a) => kresli(a[2] as unknown as number, a[3] as unknown as number));
  pred('drawElementsInstanced', (a) => kresli(a[1] as unknown as number, a[4] as unknown as number));

  canvas.addEventListener('webglcontextlost', () => {
    // Zdroje zaniknou s kontextem; co renderer nesmazal sám, zůstane v `zbylo`.
    zbylo.push(Object.fromEntries(DRUHY.map((d) => [d, zije[d].size])) as Record<Druh, number>);
    for (const d of DRUHY) zije[d].clear();
    bajty.clear();
    k.dotaz = null; k.cekaji = [];
    kontexty.delete(k);
    if (kreslil === k) kreslil = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    // Rozšíření platí jen pro původní kontext, po obnově se musí vyžádat znovu.
    k.casovac = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Kontext['casovac'];
    kontexty.add(k);
  });
}

/** Kolik zdrojů zůstalo nesmazaných při každém zániku kontextu. */
const zbylo: Record<Druh, number>[] = [];

function zacniDotaz(k: Kontext): void {
  if (!k.casovac || k.gl.isContextLost()) return;
  k.dotaz = k.gl.createQuery();
  if (k.dotaz) k.gl.beginQuery(k.casovac.TIME_ELAPSED_EXT, k.dotaz);
}
function ukonciDotaz(k: Kontext): void {
  if (!k.dotaz || !k.casovac) return;
  k.gl.endQuery(k.casovac.TIME_ELAPSED_EXT);
  k.cekaji.push({ dotaz: k.dotaz, pruchod: k.pruchod(), snimek: cislo });
  k.dotaz = null;
}
/** Výsledky z GPU chodí o pár snímků později. */
function seberDotazy(k: Kontext): void {
  const { gl, casovac } = k;
  if (!casovac) return;
  const rozbite = gl.getParameter(casovac.GPU_DISJOINT_EXT) as boolean;
  while (k.cekaji.length && (gl.getQueryParameter(k.cekaji[0]!.dotaz, gl.QUERY_RESULT_AVAILABLE) as boolean)) {
    const { dotaz, pruchod, snimek } = k.cekaji.shift()!;
    const z = zaznamy.find((q) => q.cislo === snimek);
    if (z && !rozbite) (z.gpu ??= prazdne(() => 0))[pruchod] += (gl.getQueryParameter(dotaz, gl.QUERY_RESULT) as number) / 1e6;
    gl.deleteQuery(dotaz);
  }
}

function sledujSnimky(): void {
  const puvodni = window.requestAnimationFrame.bind(window);
  let minule = 0;
  window.requestAnimationFrame = (volani) => puvodni((ted) => {
    const aktivni = kreslil;
    kreslil = null;
    for (const k of kontexty) { k.snimek = prazdne(nula); k.nahrano = 0; }
    const rozborTed = chciRozbor;
    if (aktivni && kontexty.has(aktivni) && !rozborTed) { seberDotazy(aktivni); zacniDotaz(aktivni); }
    const t0 = performance.now();
    volani(ted);
    const cpu = performance.now() - t0;
    if (aktivni) ukonciDotaz(aktivni);
    const k = kreslil as Kontext | null;
    if (!k) { kreslil = aktivni; cislo++; return; }
    if (rozborTed && k.rozbor) { posledniRozbor = k.rozbor; k.rozbor = null; chciRozbor = false; minule = 0; cislo++; return; }
    if (minule) { zaznamy.push({ interval: ted - minule, cpu, nahrano: k.nahrano, pruchody: k.snimek, gpu: null, cislo }); if (zaznamy.length > OKNO * 4) zaznamy.shift(); }
    minule = ted;
    cislo++;
  });
}

export interface Souhrn {
  snimku: number;
  interval: number; prumer: number; interval95: number; cpu: number; cpu95: number;
  gpu: number | null; gpuPruchody: Record<Pruchod, number> | null;
  kresleni: number; trojuhelniky: number; instance: number; pruchody: Record<Pruchod, Pocty>;
  nahranoKB: number; texturyMB: number; bufferyMB: number; platno: string; platnoMB: number;
  zdroje: Record<Druh, number>; kontextu: number;
}

function souhrn(okno = OKNO): Souhrn {
  const z = zaznamy.slice(-okno), g = z.filter((q) => q.gpu).map((q) => q.gpu!);
  const cisla = (f: (q: Zaznam) => number): number[] => z.map(f);
  const soucet = (q: Zaznam, c: keyof Pocty): number => PRUCHODY.reduce((s, p) => s + q.pruchody[p][c], 0);
  const k = kreslil ?? [...kontexty].at(-1) ?? null;
  const mb = (d: readonly Druh[]): number => (k ? d.flatMap((x) => [...k.zije[x]]).reduce((s, o) => s + (k.bajty.get(o) ?? 0), 0) / 1048576 : 0);
  const w = k?.gl.drawingBufferWidth ?? 0, h = k?.gl.drawingBufferHeight ?? 0;
  const vzorku = k && !k.gl.isContextLost() ? Math.max(1, k.gl.getParameter(k.gl.SAMPLES) as number) : 1;
  return {
    snimku: z.length,
    interval: median(cisla((q) => q.interval)), prumer: z.reduce((a, q) => a + q.interval, 0) / Math.max(1, z.length), interval95: kvantil(cisla((q) => q.interval), 0.95),
    cpu: median(cisla((q) => q.cpu)), cpu95: kvantil(cisla((q) => q.cpu), 0.95),
    gpu: g.length ? median(g.map((q) => q.obraz + q.stin + q.mezikrok)) : null,
    gpuPruchody: g.length ? { obraz: median(g.map((q) => q.obraz)), stin: median(g.map((q) => q.stin)), mezikrok: median(g.map((q) => q.mezikrok)) } : null,
    kresleni: median(cisla((q) => soucet(q, 'kresleni'))), trojuhelniky: median(cisla((q) => soucet(q, 'trojuhelniky'))), instance: median(cisla((q) => soucet(q, 'instance'))),
    pruchody: Object.fromEntries(PRUCHODY.map((p) => [p, { kresleni: median(cisla((q) => q.pruchody[p].kresleni)), instance: median(cisla((q) => q.pruchody[p].instance)), trojuhelniky: median(cisla((q) => q.pruchody[p].trojuhelniky)) }])) as Record<Pruchod, Pocty>,
    nahranoKB: median(cisla((q) => q.nahrano)) / 1024, texturyMB: mb(['Texture', 'Renderbuffer']), bufferyMB: mb(['Buffer']),
    // Odhad: barva a hloubka po vzorcích a výsledný obraz.
    platno: `${w}×${h} ×${vzorku}`, platnoMB: (w * h * (vzorku * 8 + 4)) / 1048576,
    zdroje: Object.fromEntries(DRUHY.map((d) => [d, k ? k.zije[d].size : 0])) as Record<Druh, number>, kontextu: kontexty.size,
  };
}

function panel(): void {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#F8FAFC;background:rgba(2,6,23,.82);border-radius:6px;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  setInterval(() => {
    el.hidden = !kontexty.size;
    const s = souhrn(), c = (n: number, d = 1): string => n.toFixed(d).replace('.', ',');
    el.textContent = [
      `snímek ${c(s.interval)} ms (95 %: ${c(s.interval95)})`,
      `CPU ${c(s.cpu, 2)} ms · GPU ${s.gpu == null ? 'neměří se' : `${c(s.gpu, 2)} ms`}`,
      `draw calls ${s.kresleni} · trojúhelníky ${Math.round(s.trojuhelniky / 1000)} tis.`,
      ...PRUCHODY.filter((p) => s.pruchody[p].kresleni).map((p) => `  ${p} ${s.pruchody[p].kresleni} · ${Math.round(s.pruchody[p].trojuhelniky / 1000)} tis.${s.gpuPruchody ? ` · ${c(s.gpuPruchody[p], 2)} ms` : ''}`),
      `textury a cíle ${c(s.texturyMB)} MB · buffery ${c(s.bufferyMB, 2)} MB`,
      `nahráno ${Math.round(s.nahranoKB)} kB/snímek · plátno ${s.platno}`,
    ].join('\n');
  }, 500);
}

export function zapniPrehled(ticho: boolean): void {
  const puvodni = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, typ: string, volby?: unknown) => RenderingContext | null;
  const zname = new WeakSet<object>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, typ: string, volby?: unknown) {
    const gl = puvodni.call(this, typ, volby);
    if (typ === 'webgl2' && gl && !zname.has(gl)) { zname.add(gl); sleduj(gl as WebGL2RenderingContext, this); }
    return gl;
  } as typeof HTMLCanvasElement.prototype.getContext;
  sledujSnimky();
  if (!ticho) panel();
  Object.assign(window, {
    prehled3d: {
      souhrn,
      vynuluj: () => { zaznamy.length = 0; },
      rozeber: () => { posledniRozbor = null; chciRozbor = true; },
      rozbor: () => posledniRozbor,
      zbylo: () => zbylo,
      kontextu: () => kontexty.size,
    },
  });
}
