/**
 * Malý WebGL2 renderer pro 3D hry portálu (D-020).
 *
 * Základ jsou sítě s plochým stínováním, jedno směrové světlo + okolní světlo
 * z polokoule, lineární mlha do barvy pozadí, průhlednost a instancing.
 *
 * Kdo použije `renderScene`, dostane navíc vržené stíny (hloubková mapa ze
 * světla), zrcadlení vodorovné roviny, lesk a odraz oblohy. Hry, které volají
 * jen `begin` + `draw`, vypadají jako dřív a nic navíc neplatí.
 *
 * HUD se kreslí ve 2D vrstvě nad ním (`createView3D`).
 */

import { createPlanes, frustumPlanes, geometryBounds, isOutside, type Bounds } from './cull.js';
import { createMaterial, createQueue, type Material } from './queue.js';
import type { InstanceList } from './instances.js';
import { invert, lookAt, mat4, multiply, orthographic, perspective, rgb, type Mat4, type Vec3 } from './math3d.js';
import type { Geometry } from './geometry.js';

/** Zdroje GPU se po ztrátě kontextu vytvoří znovu, proto nejsou `readonly`. */
export interface Mesh {
  vao: WebGLVertexArrayObject;
  readonly count: number;
  readonly hasColors: boolean;
  /** Obalový kvádr pro ořez podle záběru. */
  readonly bounds: Bounds;
  buffers: WebGLBuffer[];
}

export interface Camera3D {
  eye: Vec3;
  target: Vec3;
  up?: Vec3;
  /** Zorný úhel ve stupních. */
  fov?: number;
  near?: number;
  far?: number;
}

export interface DrawOptions {
  color?: string | Vec3;
  /** 0..1; průhledné objekty kreslete až po neprůhledných. */
  alpha?: number;
  /** Svítí sám (bez stínování) — kurzory, efekty, cíle. */
  emissive?: boolean;
  /** Sčítá se s tím, co je pod ním (záře). Bere se jako průhledný a nevrhá stín. */
  additive?: boolean;
  /** Síla odlesku světla 0..1. */
  gloss?: number;
  /** Ostrost odlesku; 8 je mat, 120 leštěný kov. */
  shininess?: number;
  /** Jak moc se v povrchu odráží obloha, 0..1; na hraně obrysu víc (Fresnel). */
  reflect?: number;
  /** Jak moc povrch zrcadlí scénu, 0..1; jen v rovině `mirrorY` a v `renderScene`. */
  mirror?: number;
  /** `false` = nevrhá stín. */
  castShadow?: boolean;
  /**
   * Leží těsně na síti poslané před ní (obruba na dlaždici, značka na zdi).
   * `renderScene` je pak kreslí za sebou a ve styčné ploše vyhraje ta spodní, jako po `begin`.
   */
  after?: boolean;
  /** Povrch kreslený přímo ve shaderu; dřevo, kov a šum drží na předmětu, ostatní leží ve světě. */
  pattern?: Pattern;
}

export type Pattern = 'cihly' | 'dlazba' | 'trava' | 'asfalt' | 'drevo' | 'kov' | 'sum';
const PATTERNS: Record<Pattern, number> = { cihly: 1, dlazba: 2, trava: 3, asfalt: 4, drevo: 5, kov: 6, sum: 7 };

/** Bodové světlo (louč, lampa, výstřel). */
export interface PointLight { position: Vec3; color: string | Vec3; radius: number }
const MAX_POINTS = 8;

export interface SceneOptions {
  /** Vržené stíny v kouli kolem `center`; menší `radius` = ostřejší stín. */
  shadows?: { center: Vec3; radius: number; size?: number };
  /** Výška vodorovné roviny, ve které se scéna zrcadlí. */
  mirrorY?: number;
}

export interface Sky { zenith: string; horizon: string; ground: string }

export interface Renderer3D {
  readonly gl: WebGL2RenderingContext;
  createMesh(geometry: Geometry): Mesh;
  deleteMesh(mesh: Mesh): void;
  /** Začátek snímku: vyčistí plochu a nastaví kameru. */
  begin(camera: Camera3D, aspect: number): void;
  /**
   * Snímek se stíny a zrcadlením. `scene` se zavolá víckrát (stíny, odraz,
   * obraz), takže smí jen kreslit a nesmí měnit stav hry. Neprůhledné objekty
   * se stejnou sítí a materiálem se spojí a kreslí odpředu; průhledné drží
   * pořadí, v jakém je hra pošle. Bez `options` vyjde totéž co `begin` + `draw`.
   */
  renderScene(camera: Camera3D, aspect: number, options: SceneOptions, scene: () => void): void;
  draw(mesh: Mesh, model: Mat4, options?: DrawOptions): void;
  /** Stejná síť mnohokrát (`models` = n × 16 čísel nebo seznam instancí). */
  drawInstanced(mesh: Mesh, models: Float32Array | InstanceList, options?: DrawOptions): void;
  setLight(direction: Vec3, intensity?: number): void;
  /** Bodová světla pro další snímek, nejvýš osm; další se zahodí. */
  setPoints(lights: readonly PointLight[]): void;
  setFog(near: number, far: number): void;
  setBackground(hex: string): void;
  /** Přechod oblohy; `null` = jednobarevné pozadí. */
  setSky(sky: Sky | null): void;
  /** Aktuální view × projection (pro promítání HUD popisků a výběr myší). */
  readonly viewProj: Mat4;
  destroy(): void;
}

const VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in mat4 aInstance;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform bool uInstanced;
out vec3 vNormal;
out vec3 vColor;
out vec3 vWorld;
out vec3 vLocal;
out float vDepth;
void main() {
  mat4 model = uInstanced ? aInstance : uModel;
  vec4 world = model * vec4(aPos, 1.0);
  // Matice kofaktorů: normála je správně i při nestejném měřítku os.
  vec3 a = model[0].xyz, b = model[1].xyz, c = model[2].xyz;
  vNormal = mat3(cross(b, c), cross(c, a), cross(a, b)) * aNormal;
  vColor = aColor;
  vWorld = world.xyz;
  vLocal = aPos * vec3(length(a), length(b), length(c));
  gl_Position = uViewProj * world;
  vDepth = gl_Position.w;
}`;

const SKY_GLSL = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
vec3 sky(vec3 d) {
  vec3 up = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, d.y));
  return mix(up, uGround, smoothstep(0.0, 0.35, -d.y));
}`;

const FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vNormal;
in vec3 vColor;
in vec3 vWorld;
in vec3 vLocal;
in float vDepth;
uniform vec3 uColor;
uniform float uAlpha;
uniform bool uEmissive;
uniform vec3 uLightDir;
uniform float uLight;
uniform vec3 uFogColor;
uniform vec2 uFog;
uniform vec3 uEye;
uniform vec4 uMaterial; // odlesk, ostrost, odraz oblohy, zrcadlení
uniform mat4 uShadowProj;
uniform float uShadowTexel; // 0 = stíny vypnuté
uniform sampler2DShadow uShadowMap;
uniform sampler2D uMirror;
uniform vec2 uScreen;
uniform vec2 uClip; // znaménko strany a výška roviny; 0 = neořezává
uniform int uPattern;
uniform int uPoints;
uniform vec4 uPointPos[${MAX_POINTS}]; // poloha a dosah
uniform vec3 uPointColor[${MAX_POINTS}];
out vec4 outColor;
${SKY_GLSL}
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Násobek barvy podle povrchu; v dálce plynule přejde v průměr, ať vzor nezrní. */
float surface(vec3 n) {
  if (uPattern == 0) return 1.0;
  vec3 a = abs(n);
  vec3 p = uPattern > 4 ? vLocal : vWorld;
  vec2 q = a.y > 0.6 ? p.xz : (a.x > a.z ? p.zy : p.xy);
  float blur = fwidth(q.x) + fwidth(q.y);
  float v = 1.0;
  float scale = 12.0;
  if (uPattern <= 2) {
    vec2 s = q * (uPattern == 1 ? vec2(2.0, 4.0) : vec2(2.0));
    if (uPattern == 1) s.x += 0.5 * mod(floor(s.y), 2.0);
    vec2 f = fract(s);
    vec2 e = min(f, 1.0 - f) / (uPattern == 1 ? vec2(1.0, 0.6) : vec2(1.0));
    float stone = smoothstep(0.02, 0.09, min(e.x, e.y));
    v = mix(0.42, 0.78 + 0.34 * hash(floor(s)) + 0.1 * smoothstep(0.7, 0.95, f.y), stone) * (0.84 + 0.32 * noise(q * 13.0));
    scale = 5.0;
  } else if (uPattern == 3) {
    v = 0.74 + 0.3 * noise(q * 0.9) + 0.26 * noise(q * 7.0);
    scale = 4.0;
  } else if (uPattern == 4) {
    v = 0.84 + 0.2 * noise(q * 18.0) + 0.14 * noise(q * 0.8);
  } else if (uPattern == 5) {
    v = 0.76 + 0.3 * noise(vec2(q.x * 1.6, q.y * 11.0)) + 0.16 * noise(vec2(q.x * 5.0, q.y * 40.0));
    scale = 8.0;
  } else if (uPattern == 6) {
    v = 0.88 + 0.22 * noise(vec2(q.x * 3.0, q.y * 60.0));
    scale = 16.0;
  } else {
    v = 0.82 + 0.34 * noise(q * 6.0);
    scale = 4.0;
  }
  return mix(v, 0.97, clamp(blur * scale - 0.35, 0.0, 1.0));
}
float shadowAt(vec3 n, float facing) {
  if (uShadowTexel == 0.0) return 1.0;
  vec4 p = uShadowProj * vec4(vWorld + n * 0.02, 1.0);
  vec3 q = p.xyz / p.w * 0.5 + 0.5;
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return 1.0;
  q.z -= 0.0008 + 0.0022 * (1.0 - facing);
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    sum += texture(uShadowMap, vec3(q.xy + vec2(x, y) * uShadowTexel * 1.3, q.z));
  }
  // Na okraji mapy stín plynule zmizí, ať není vidět její hrana.
  vec2 edge = smoothstep(0.42, 0.5, abs(q.xy - 0.5));
  return mix(sum / 9.0, 1.0, max(edge.x, edge.y));
}
void main() {
  if (uClip.x * (vWorld.y - uClip.y) < 0.0) discard;
  vec3 n = normalize(vNormal);
  vec3 base = uColor * vColor * surface(n);
  vec3 lit = base;
  if (!uEmissive) {
    float diff = max(dot(n, -uLightDir), 0.0);
    // Okolní světlo z polokoule: shora světlejší, zespodu tmavší.
    float skyLight = 0.5 + 0.5 * n.y;
    float ambient = mix(0.28, 0.5, skyLight);
    float shadow = diff > 0.0 ? shadowAt(n, diff) : 1.0;
    lit = base * (ambient * min(1.0, uLight + 0.1) + diff * uLight * 0.75 * shadow);
    for (int i = 0; i < uPoints; i++) {
      vec3 to = uPointPos[i].xyz - vWorld;
      float d = length(to);
      float fall = max(0.0, 1.0 - d / uPointPos[i].w);
      if (fall == 0.0) continue; // mimo dosah by se přičetla nula
      vec3 l = to / max(d, 0.001);
      lit += base * uPointColor[i] * fall * fall * (0.2 + 0.8 * max(dot(n, l), 0.0));
      if (uMaterial.x > 0.0) lit += uPointColor[i] * uMaterial.x * fall * pow(max(dot(n, normalize(l + normalize(uEye - vWorld))), 0.0), uMaterial.y);
    }
    if (uMaterial.x + uMaterial.z + uMaterial.w > 0.0) {
      vec3 v = normalize(uEye - vWorld);
      if (uMaterial.z + uMaterial.w > 0.0) {
        float edge = pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 around = sky(reflect(-v, n));
        float amount = uMaterial.z > 0.0 ? uMaterial.z + (1.0 - uMaterial.z) * edge * 0.6 : 0.0;
        if (uMaterial.w > 0.0 && n.y > 0.9) {
          vec2 uv = gl_FragCoord.xy / uScreen;
          // Čtyři vzorky kolem: leštěný kámen, ne dokonalé zrcadlo.
          vec2 o = vec2(1.5) / uScreen;
          vec4 m = 0.25 * (texture(uMirror, uv + o) + texture(uMirror, uv - o)
            + texture(uMirror, uv + vec2(o.x, -o.y)) + texture(uMirror, uv + vec2(-o.x, o.y)));
          around = mix(around, m.rgb / max(m.a, 0.001), m.a);
          amount = max(amount, mix(amount, uMaterial.w + (1.0 - uMaterial.w) * edge, m.a));
        }
        lit = mix(lit, around, clamp(amount, 0.0, 1.0));
      }
      vec3 h = normalize(v - uLightDir);
      lit += vec3(uMaterial.x * pow(max(dot(n, h), 0.0), uMaterial.y) * shadow * step(0.0001, diff));
    }
  }
  float fog = clamp((vDepth - uFog.x) / max(uFog.y - uFog.x, 0.001), 0.0, 1.0);
  outColor = vec4(mix(lit, uFogColor, fog), uAlpha);
}`;

const DEPTH_FS = `#version 300 es
precision mediump float;
void main() {}`;

const SKY_VS = `#version 300 es
uniform mat4 uInverse;
out vec3 vDir;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vec4 near = uInverse * vec4(p, -1.0, 1.0);
  vec4 far = uInverse * vec4(p, 1.0, 1.0);
  // Násobení w zachová přímou interpolaci směru přes trojúhelník.
  vDir = far.xyz / far.w - near.xyz / near.w;
  gl_Position = vec4(p, 1.0, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec3 vDir;
out vec4 outColor;
${SKY_GLSL}
void main() { outColor = vec4(sky(normalize(vDir)), 1.0); }`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader: ${gl.getShaderInfoLog(shader) ?? 'neznámá chyba'}`);
  }
  return shader;
}

interface Program {
  handle: WebGLProgram;
  u(name: string): WebGLUniformLocation | null;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const handle = gl.createProgram()!;
  const shaders = [compile(gl, gl.VERTEX_SHADER, vs), compile(gl, gl.FRAGMENT_SHADER, fs)];
  for (const shader of shaders) gl.attachShader(handle, shader);
  gl.linkProgram(handle);
  // Po slinkování už shadery nejsou potřeba; zmizí spolu s programem.
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    throw new Error(`Program: ${gl.getProgramInfoLog(handle) ?? ''}`);
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    handle,
    u(name) {
      let found = cache.get(name);
      if (found === undefined) { found = gl.getUniformLocation(handle, name); cache.set(name, found); }
      return found;
    },
  };
}

interface Target { fbo: WebGLFramebuffer; texture: WebGLTexture; depth: WebGLRenderbuffer | null; w: number; h: number }

const PLAIN: DrawOptions = {};

/** Co se právě kreslí: běžný obraz, hloubka ze světla, nebo zrcadlený obraz. */
type Pass = 'obraz' | 'stin' | 'zrcadlo';

export function createRenderer3D(canvas: HTMLCanvasElement, options: { antialias?: boolean } = {}): Renderer3D {
  const context = canvas.getContext('webgl2', { antialias: options.antialias ?? true, alpha: false });
  if (!context) throw new Error('Tahle hra potřebuje WebGL2, který prohlížeč nenabízí.');
  const gl = context;

  let main!: Program;
  let depthOnly!: Program;
  let skyProgram!: Program;
  let instanceBuffer!: WebGLBuffer;
  let emptyVao!: WebGLVertexArrayObject;
  let blankShadow!: WebGLTexture;
  let blankMirror!: WebGLTexture;
  let shadowTarget: Target | null = null;
  let mirrorTarget: Target | null = null;
  /** Geometrie zůstává v paměti kvůli obnově po ztrátě kontextu. */
  const meshes = new Map<Mesh, Geometry>();

  let background: Vec3 = [0.03, 0.035, 0.047];
  let sky: { zenith: Vec3; horizon: Vec3; ground: Vec3 } | null = null;
  let fogRange: [number, number] = [30, 80];
  let lightDir: Vec3 = [-0.4, -1, -0.3];
  let lightIntensity = 1;
  let pointCount = 0;
  const pointPos = new Float32Array(MAX_POINTS * 4);
  const pointColor = new Float32Array(MAX_POINTS * 3);
  let pass: Pass = 'obraz';
  /** Uvnitř `renderScene` se kreslení řadí a spojuje, po `begin` jde rovnou. */
  let queued = false;
  const planes = createPlanes();
  let planeCount = 6;
  const material = createMaterial();
  const colors = new Map<string, Vec3>();
  let program!: Program;
  const viewProj = mat4();
  const view = mat4();
  const proj = mat4();
  const passProj = mat4();
  const shadowProj = mat4();
  const scratch = mat4();
  const flip = mat4();
  flip[5] = -1;

  const normalize = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

  const texture = (w: number, h: number, depth: boolean): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (depth) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  const dropTarget = (t: Target | null): void => {
    if (!t) return;
    gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.texture);
    if (t.depth) gl.deleteRenderbuffer(t.depth);
  };

  const makeTarget = (w: number, h: number, depthMap: boolean): Target => {
    const tex = texture(w, h, depthMap);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    let depth: WebGLRenderbuffer | null = null;
    if (depthMap) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    } else {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      depth = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, texture: tex, depth, w, h };
  };

  const upload = (geometry: Geometry): { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[] } => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buffers: WebGLBuffer[] = [];
    const attr = (index: number, data: Float32Array): void => {
      const buffer = gl.createBuffer()!;
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 0, 0);
    };
    attr(0, geometry.positions);
    attr(1, geometry.normals);
    if (geometry.colors) attr(2, geometry.colors);
    else {
      gl.disableVertexAttribArray(2);
      gl.vertexAttrib3f(2, 1, 1, 1);
    }
    // Instanční matice: 4 atributy po vec4.
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(3 + i);
      gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(3 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, buffers };
  };

  /** Vytvoří všechno na GPU; volá se na začátku a po obnově kontextu. */
  const build = (): void => {
    main = link(gl, VS, FS);
    depthOnly = link(gl, VS, DEPTH_FS);
    skyProgram = link(gl, SKY_VS, SKY_FS);
    program = main;
    instanceBuffer = gl.createBuffer()!;
    emptyVao = gl.createVertexArray()!;
    blankShadow = texture(1, 1, true);
    blankMirror = texture(1, 1, false);
    shadowTarget = null;
    mirrorTarget = null;
    gl.useProgram(main.handle);
    gl.uniform1i(main.u('uShadowMap'), 0);
    gl.uniform1i(main.u('uMirror'), 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (const [mesh, geometry] of meshes) Object.assign(mesh, upload(geometry));
  };
  build();

  const onLost = (e: Event): void => e.preventDefault();
  const onRestored = (): void => build();
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const colorOf = (color: string): Vec3 => {
    let found = colors.get(color);
    if (!found) { if (colors.size > 500) colors.clear(); found = rgb(color); colors.set(color, found); }
    return found;
  };

  const readMaterial = (o: DrawOptions): void => {
    const c = o.color == null ? null : typeof o.color === 'string' ? colorOf(o.color) : o.color;
    material.r = c ? c[0] : 1; material.g = c ? c[1] : 1; material.b = c ? c[2] : 1;
    material.alpha = o.alpha ?? 1;
    material.emissive = !!o.emissive;
    material.additive = !!o.additive;
    material.gloss = o.gloss ?? 0;
    material.shininess = o.shininess ?? 40;
    material.reflect = o.reflect ?? 0;
    material.mirror = pass === 'obraz' && mirrorOn ? o.mirror ?? 0 : 0;
    material.pattern = o.pattern ? PATTERNS[o.pattern] : 0;
  };

  const setMaterial = (m: Material): void => {
    gl.uniform3f(main.u('uColor'), m.r, m.g, m.b);
    gl.uniform1f(main.u('uAlpha'), m.alpha);
    gl.uniform1i(main.u('uEmissive'), m.emissive ? 1 : 0);
    gl.uniform1i(main.u('uPattern'), m.pattern);
    gl.uniform4f(main.u('uMaterial'), m.gloss, m.shininess, m.reflect, m.mirror);
    if (m.alpha < 1 || m.additive) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, m.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    } else {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
  };

  /** Patří objekt do právě kresleného průchodu? */
  const visible = (o: DrawOptions): boolean => {
    if (pass === 'stin') return o.castShadow !== false && !o.emissive && !o.additive && (o.alpha ?? 1) >= 1;
    if (pass === 'zrcadlo') return !o.mirror;
    return true;
  };

  let mirrorOn = false;

  const setCamera = (camera: Camera3D, aspect: number): void => {
    perspective(proj, ((camera.fov ?? 55) * Math.PI) / 180, aspect, camera.near ?? 0.1, camera.far ?? 200);
    lookAt(view, camera.eye, camera.target, camera.up ?? [0, 1, 0]);
    multiply(viewProj, proj, view);
  };

  const skyUniforms = (p: Program): void => {
    const s = sky ?? { zenith: background, horizon: background, ground: background };
    gl.uniform3f(p.u('uZenith'), ...s.zenith);
    gl.uniform3f(p.u('uHorizon'), ...s.horizon);
    gl.uniform3f(p.u('uGround'), ...s.ground);
  };

  /** Nastaví hlavní program pro kreslení z dané kamery. */
  const startPass = (matrix: Mat4, eye: Vec3, w: number, h: number, clearAlpha: number): void => {
    gl.viewport(0, 0, w, h);
    gl.clearColor(background[0], background[1], background[2], clearAlpha);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (sky && pass === 'obraz' && invert(scratch, matrix)) {
      gl.useProgram(skyProgram.handle);
      skyUniforms(skyProgram);
      gl.uniformMatrix4fv(skyProgram.u('uInverse'), false, scratch);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST);
    }
    program = main;
    gl.useProgram(main.handle);
    gl.uniformMatrix4fv(main.u('uViewProj'), false, matrix);
    const l = normalize(lightDir);
    gl.uniform3f(main.u('uLightDir'), l[0], l[1], l[2]);
    gl.uniform1f(main.u('uLight'), lightIntensity);
    gl.uniform1i(main.u('uPoints'), pointCount);
    if (pointCount) {
      gl.uniform4fv(main.u('uPointPos'), pointPos, 0, pointCount * 4);
      gl.uniform3fv(main.u('uPointColor'), pointColor, 0, pointCount * 3);
    }
    gl.uniform3f(main.u('uFogColor'), background[0], background[1], background[2]);
    gl.uniform2f(main.u('uFog'), fogRange[0], fogRange[1]);
    gl.uniform3f(main.u('uEye'), eye[0], eye[1], eye[2]);
    gl.uniform2f(main.u('uScreen'), w, h);
    gl.uniform2f(main.u('uClip'), 0, 0);
    skyUniforms(main);
  };

  const bindMaps = (shadow: Target | null, mirror: Target | null): void => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mirror?.texture ?? blankMirror);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow?.texture ?? blankShadow);
    gl.uniform1f(main.u('uShadowTexel'), shadow ? 1 / shadow.w : 0);
    if (shadow) gl.uniformMatrix4fv(main.u('uShadowProj'), false, shadowProj);
  };

  /** Pohled světla na kouli kolem středu, přichycený na texely mapy, ať se stín nechvěje. */
  const aimShadow = (center: Vec3, radius: number, size: number): void => {
    const l = normalize(lightDir);
    const up: Vec3 = Math.abs(l[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    lookAt(scratch, [-l[0], -l[1], -l[2]], [0, 0, 0], up);
    const texel = (2 * radius) / size;
    const at = (row: number): number => scratch[row]! * center[0] + scratch[4 + row]! * center[1] + scratch[8 + row]! * center[2];
    const x = Math.round(at(0) / texel) * texel;
    const y = Math.round(at(1) / texel) * texel;
    const z = at(2);
    orthographic(passProj, x - radius, x + radius, y - radius, y + radius, -(z + radius * 2) - 1, -(z - radius * 2) + 1);
    multiply(shadowProj, passProj, scratch);
  };

  const queue = createQueue<Mesh>((mesh, m, models, count) => {
    if (pass !== 'stin') setMaterial(m);
    gl.uniform1i(program.u('uInstanced'), count > 1 ? 1 : 0);
    if (count > 1) {
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, models, gl.DYNAMIC_DRAW, 0, count * 16);
    } else gl.uniformMatrix4fv(program.u('uModel'), false, models, 0, 16);
    gl.bindVertexArray(mesh.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, count);
    gl.bindVertexArray(null);
  });

  /** Začne průchod s ořezem podle jeho vlastní matice. */
  const startQueue = (matrix: Mat4): void => {
    frustumPlanes(planes, matrix);
    planeCount = 6;
    queue.start(queued && pass !== 'stin' ? matrix : null, pass !== 'stin');
  };

  const emit = (mesh: Mesh, models: Float32Array, count: number, o: DrawOptions): void => {
    if (!visible(o)) return;
    readMaterial(o);
    for (let i = 0; i < count; i++) if (!isOutside(planes, planeCount, mesh.bounds, models, i * 16)) queue.add(mesh, material, models, i * 16, o.after);
    if (!queued) queue.flush();
  };

  const runScene = (scene: () => void): void => { scene(); queue.flush(); };

  return {
    gl,
    get viewProj() {
      return viewProj;
    },

    createMesh(geometry) {
      const mesh: Mesh = { ...upload(geometry), count: geometry.positions.length / 3, hasColors: !!geometry.colors, bounds: geometryBounds(geometry.positions) };
      meshes.set(mesh, geometry);
      return mesh;
    },

    deleteMesh(mesh) {
      meshes.delete(mesh);
      gl.deleteVertexArray(mesh.vao);
      for (const b of mesh.buffers) gl.deleteBuffer(b);
    },

    begin(camera, aspect) {
      pass = 'obraz';
      mirrorOn = false;
      queued = false;
      setCamera(camera, aspect);
      startPass(viewProj, camera.eye, canvas.width, canvas.height, 1);
      bindMaps(null, null);
      startQueue(viewProj);
    },

    renderScene(camera, aspect, { shadows, mirrorY }, scene) {
      if (gl.isContextLost()) return;
      queued = true;
      setCamera(camera, aspect);

      if (shadows) {
        const size = shadows.size ?? 1024;
        if (!shadowTarget || shadowTarget.w !== size) {
          dropTarget(shadowTarget);
          shadowTarget = makeTarget(size, size, true);
        }
        aimShadow(shadows.center, shadows.radius, size);
        pass = 'stin';
        program = depthOnly;
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget.fbo);
        gl.viewport(0, 0, size, size);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(depthOnly.handle);
        gl.uniformMatrix4fv(depthOnly.u('uViewProj'), false, shadowProj);
        startQueue(shadowProj);
        runScene(scene);
      }
      const shadow = shadows ? shadowTarget : null;

      if (mirrorY != null) {
        const w = Math.max(1, canvas.width >> 1);
        const h = Math.max(1, canvas.height >> 1);
        if (!mirrorTarget || mirrorTarget.w !== w || mirrorTarget.h !== h) {
          dropTarget(mirrorTarget);
          mirrorTarget = makeTarget(w, h, false);
        }
        pass = 'zrcadlo';
        // Zrcadlení podle roviny y = mirrorY; tím se obrátí pořadí vrcholů.
        flip[13] = 2 * mirrorY;
        multiply(passProj, viewProj, flip);
        gl.bindFramebuffer(gl.FRAMEBUFFER, mirrorTarget.fbo);
        startPass(passProj, [camera.eye[0], 2 * mirrorY - camera.eye[1], camera.eye[2]], w, h, 0);
        bindMaps(shadow, null);
        gl.uniform2f(main.u('uClip'), 1, mirrorY);
        gl.cullFace(gl.FRONT);
        startQueue(passProj);
        // Co je celé pod hladinou, shader stejně zahodí.
        planes[24] = 0; planes[25] = 1; planes[26] = 0; planes[27] = -mirrorY;
        planeCount = 7;
        runScene(scene);
        gl.cullFace(gl.BACK);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      pass = 'obraz';
      mirrorOn = mirrorY != null;
      startPass(viewProj, camera.eye, canvas.width, canvas.height, 1);
      bindMaps(shadow, mirrorOn ? mirrorTarget : null);
      startQueue(viewProj);
      runScene(scene);
      queued = false;
    },

    draw(mesh, model, o = PLAIN) {
      emit(mesh, model, 1, o);
    },

    drawInstanced(mesh, models, o = PLAIN) {
      if (models instanceof Float32Array) emit(mesh, models, Math.floor(models.length / 16), o);
      else emit(mesh, models.data, models.count, o);
    },

    setLight(direction, intensity = 1) {
      lightDir = direction;
      lightIntensity = intensity;
    },
    setPoints(lights) {
      pointCount = Math.min(MAX_POINTS, lights.length);
      for (let i = 0; i < pointCount; i++) {
        const { position, color, radius } = lights[i]!, c = typeof color === 'string' ? colorOf(color) : color;
        pointPos.set(position, i * 4);
        pointPos[i * 4 + 3] = radius;
        pointColor.set(c, i * 3);
      }
    },
    setFog(near, far) {
      fogRange = [near, far];
    },
    setBackground(hex) {
      background = rgb(hex);
      sky = null;
    },
    setSky(next) {
      sky = next && { zenith: rgb(next.zenith), horizon: rgb(next.horizon), ground: rgb(next.ground) };
    },

    destroy() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      dropTarget(shadowTarget);
      dropTarget(mirrorTarget);
      for (const mesh of meshes.keys()) {
        gl.deleteVertexArray(mesh.vao);
        for (const b of mesh.buffers) gl.deleteBuffer(b);
      }
      meshes.clear();
      for (const p of [main, depthOnly, skyProgram]) gl.deleteProgram(p.handle);
      for (const t of [blankShadow, blankMirror]) gl.deleteTexture(t);
      gl.deleteVertexArray(emptyVao);
      gl.deleteBuffer(instanceBuffer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
