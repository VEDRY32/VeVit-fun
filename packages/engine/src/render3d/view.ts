/**
 * 3D herní plocha: WebGL plátno + průhledná 2D vrstva na HUD.
 *
 * Obě vrstvy drží stejné logické rozlišení a letterbox jako `createSurface`,
 * takže vstup (`toLogical`) i rozložení HUD fungují stejně jako u 2D her.
 */

import { createRenderer3D, type Renderer3D } from './renderer.js';

export interface View3DOptions {
  logicalWidth: number;
  logicalHeight: number;
  letterbox: string;
  /** Nižší rozlišení a bez vyhlazování (nastavení „nízká kvalita"). */
  lowQuality?: boolean;
  maxDpr?: number;
}

export interface View3D {
  readonly renderer: Renderer3D;
  /** 2D kontext pro HUD v logických souřadnicích. */
  readonly hud: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly aspect: number;
  toLogical(clientX: number, clientY: number): { x: number; y: number };
  /** Volat na začátku snímku před kreslením HUD — vyčistí 2D vrstvu. */
  beginHud(): void;
  readonly element: HTMLElement;
  destroy(): void;
}

export function createView3D(container: HTMLElement, options: View3DOptions): View3D {
  const { logicalWidth, logicalHeight, letterbox, lowQuality = false } = options;
  const maxDpr = lowQuality ? 1 : options.maxDpr ?? 2;

  const wrap = document.createElement('div');
  wrap.style.cssText = `position:relative;width:100%;height:100%;background:${letterbox};touch-action:none;`;
  container.appendChild(wrap);

  const gl = document.createElement('canvas');
  const hudCanvas = document.createElement('canvas');
  for (const c of [gl, hudCanvas]) {
    c.style.position = 'absolute';
    c.style.display = 'block';
    wrap.appendChild(c);
  }
  hudCanvas.style.pointerEvents = 'none';

  const renderer = createRenderer3D(gl, { antialias: !lowQuality });
  const hud = hudCanvas.getContext('2d')!;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let dpr = 1;

  const resize = (): void => {
    const rect = wrap.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    scale = Math.min(cssW / logicalWidth, cssH / logicalHeight);
    offsetX = (cssW - logicalWidth * scale) / 2;
    offsetY = (cssH - logicalHeight * scale) / 2;
    const w = logicalWidth * scale;
    const h = logicalHeight * scale;
    for (const c of [gl, hudCanvas]) {
      c.style.left = `${offsetX}px`;
      c.style.top = `${offsetY}px`;
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      c.width = Math.max(1, Math.floor(w * dpr));
      c.height = Math.max(1, Math.floor(h * dpr));
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(wrap);
  resize();

  return {
    renderer,
    hud,
    width: logicalWidth,
    height: logicalHeight,
    aspect: logicalWidth / logicalHeight,
    element: wrap,
    toLogical(clientX, clientY) {
      const rect = wrap.getBoundingClientRect();
      return { x: (clientX - rect.left - offsetX) / scale, y: (clientY - rect.top - offsetY) / scale };
    },
    beginHud() {
      hud.setTransform(1, 0, 0, 1, 0, 0);
      hud.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
      hud.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    },
    destroy() {
      observer.disconnect();
      renderer.destroy();
      wrap.remove();
    },
  };
}

/**
 * Sdílený skrytý WebGL kontext pro ukázky v dlaždicích katalogu.
 * Prohlížeč dovolí jen ~16 kontextů naráz; kdyby si každá 3D dlaždice
 * otevřela vlastní, starší by se začaly ztrácet. Ukázka se proto vykreslí
 * sem a zkopíruje se do 2D plátna dlaždice.
 */
let attractCanvas: HTMLCanvasElement | null = null;
let attractRenderer: Renderer3D | null = null;

export function withAttractRenderer(
  target: HTMLCanvasElement,
  draw: (renderer: Renderer3D, aspect: number) => void,
): void {
  const w = Math.max(1, target.width);
  const h = Math.max(1, target.height);
  if (!attractCanvas) {
    attractCanvas = document.createElement('canvas');
    try {
      attractRenderer = createRenderer3D(attractCanvas, { antialias: true });
    } catch {
      attractRenderer = null;
    }
  }
  const ctx2d = target.getContext('2d');
  if (!attractRenderer || !ctx2d) return;
  if (attractCanvas.width !== w || attractCanvas.height !== h) {
    attractCanvas.width = w;
    attractCanvas.height = h;
  }
  draw(attractRenderer, w / h);
  ctx2d.drawImage(attractCanvas, 0, 0, w, h);
}
