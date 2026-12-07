/**
 * Malý WebGL2 renderer pro 3D hry portálu (D-020).
 *
 * Umí jen to, co low-poly hry potřebují: sítě s plochým stínováním,
 * jedno směrové světlo + okolní světlo z polokoule, lineární mlhu
 * do barvy pozadí, průhlednost (stíny pod objekty) a instancing.
 * HUD se kreslí ve 2D vrstvě nad ním (`createView3D`).
 */

import { lookAt, mat4, multiply, perspective, rgb, type Mat4, type Vec3 } from './math3d.js';
import type { Geometry } from './geometry.js';

export interface Mesh {
  readonly vao: WebGLVertexArrayObject;
  readonly count: number;
  readonly hasColors: boolean;
  readonly buffers: WebGLBuffer[];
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
}

export interface Renderer3D {
  readonly gl: WebGL2RenderingContext;
  createMesh(geometry: Geometry): Mesh;
  deleteMesh(mesh: Mesh): void;
  /** Začátek snímku: vyčistí plochu a nastaví kameru. */
  begin(camera: Camera3D, aspect: number): void;
  draw(mesh: Mesh, model: Mat4, options?: DrawOptions): void;
  /** Stejná síť mnohokrát (`models` = n × 16 čísel). */
  drawInstanced(mesh: Mesh, models: Float32Array, options?: DrawOptions): void;
  setLight(direction: Vec3, intensity?: number): void;
  setFog(near: number, far: number): void;
  setBackground(hex: string): void;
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
out float vDepth;
void main() {
  mat4 model = uInstanced ? aInstance : uModel;
  vec4 world = model * vec4(aPos, 1.0);
  vNormal = mat3(model) * aNormal;
  vColor = aColor;
  gl_Position = uViewProj * world;
  vDepth = gl_Position.w;
}`;

const FS = `#version 300 es
precision mediump float;
in vec3 vNormal;
in vec3 vColor;
in float vDepth;
uniform vec3 uColor;
uniform float uAlpha;
uniform bool uEmissive;
uniform vec3 uLightDir;
uniform float uLight;
uniform vec3 uFogColor;
uniform vec2 uFog;
out vec4 outColor;
void main() {
  vec3 base = uColor * vColor;
  vec3 n = normalize(vNormal);
  vec3 lit = base;
  if (!uEmissive) {
    float diff = max(dot(n, -uLightDir), 0.0);
    // Okolní světlo z polokoule: shora světlejší, zespodu tmavší.
    float sky = 0.5 + 0.5 * n.y;
    float ambient = mix(0.28, 0.5, sky);
    lit = base * (ambient + diff * uLight * 0.75);
  }
  float fog = clamp((vDepth - uFog.x) / max(uFog.y - uFog.x, 0.001), 0.0, 1.0);
  outColor = vec4(mix(lit, uFogColor, fog), uAlpha);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader: ${gl.getShaderInfoLog(shader) ?? 'neznámá chyba'}`);
  }
  return shader;
}

export function createRenderer3D(canvas: HTMLCanvasElement, options: { antialias?: boolean } = {}): Renderer3D {
  const gl = canvas.getContext('webgl2', { antialias: options.antialias ?? true, alpha: false });
  if (!gl) throw new Error('Tahle hra potřebuje WebGL2, který prohlížeč nenabízí.');

  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program: ${gl.getProgramInfoLog(program) ?? ''}`);
  }
  gl.useProgram(program);
  const u = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  const loc = {
    viewProj: u('uViewProj'), model: u('uModel'), instanced: u('uInstanced'),
    color: u('uColor'), alpha: u('uAlpha'), emissive: u('uEmissive'),
    lightDir: u('uLightDir'), light: u('uLight'), fogColor: u('uFogColor'), fog: u('uFog'),
  };

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  let background: Vec3 = [0.03, 0.035, 0.047];
  let fogRange: [number, number] = [30, 80];
  let lightDir: Vec3 = [-0.4, -1, -0.3];
  let lightIntensity = 1;
  const viewProj = mat4();
  const view = mat4();
  const proj = mat4();
  const instanceBuffer = gl.createBuffer()!;

  const normalize = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

  const setColor = (options: DrawOptions): void => {
    const c = options.color == null ? [1, 1, 1] : typeof options.color === 'string' ? rgb(options.color) : options.color;
    gl.uniform3f(loc.color, c[0]!, c[1]!, c[2]!);
    const alpha = options.alpha ?? 1;
    gl.uniform1f(loc.alpha, alpha);
    gl.uniform1i(loc.emissive, options.emissive ? 1 : 0);
    if (alpha < 1) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
    } else {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
  };

  return {
    gl,
    get viewProj() {
      return viewProj;
    },

    createMesh(geometry) {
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
      return { vao, count: geometry.positions.length / 3, hasColors: !!geometry.colors, buffers };
    },

    deleteMesh(mesh) {
      gl.deleteVertexArray(mesh.vao);
      for (const b of mesh.buffers) gl.deleteBuffer(b);
    },

    begin(camera, aspect) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(background[0], background[1], background[2], 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      perspective(proj, ((camera.fov ?? 55) * Math.PI) / 180, aspect, camera.near ?? 0.1, camera.far ?? 200);
      lookAt(view, camera.eye, camera.target, camera.up ?? [0, 1, 0]);
      multiply(viewProj, proj, view);
      gl.useProgram(program);
      gl.uniformMatrix4fv(loc.viewProj, false, viewProj);
      const l = normalize(lightDir);
      gl.uniform3f(loc.lightDir, l[0], l[1], l[2]);
      gl.uniform1f(loc.light, lightIntensity);
      gl.uniform3f(loc.fogColor, background[0], background[1], background[2]);
      gl.uniform2f(loc.fog, fogRange[0], fogRange[1]);
    },

    draw(mesh, model, options = {}) {
      setColor(options);
      gl.uniform1i(loc.instanced, 0);
      gl.uniformMatrix4fv(loc.model, false, model);
      gl.bindVertexArray(mesh.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, 1);
      gl.bindVertexArray(null);
    },

    drawInstanced(mesh, models, options = {}) {
      const n = Math.floor(models.length / 16);
      if (n === 0) return;
      setColor(options);
      gl.uniform1i(loc.instanced, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, models, gl.DYNAMIC_DRAW);
      gl.bindVertexArray(mesh.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, n);
      gl.bindVertexArray(null);
    },

    setLight(direction, intensity = 1) {
      lightDir = direction;
      lightIntensity = intensity;
    },
    setFog(near, far) {
      fogRange = [near, far];
    },
    setBackground(hex) {
      background = rgb(hex);
    },

    destroy() {
      gl.deleteProgram(program);
      gl.deleteBuffer(instanceBuffer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
