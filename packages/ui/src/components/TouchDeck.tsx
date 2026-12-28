import { useEffect, useRef, useState } from 'react';
import {
  padDirections,
  type Action, type Direction, type InputManager, type TouchButton, type TouchPad,
} from '@vevit-games/engine';

const ARROWS: Record<Direction, string> = { left: '◀', right: '▶', up: '▲', down: '▼' };

/** Krátké cuknutí telefonu při stisku; iPhone ho z webu neumí a nic se nestane. */
function buzz(enabled: boolean): void {
  if (enabled) navigator.vibrate?.(8);
}

interface PadProps {
  pad: TouchPad;
  input: InputManager;
  haptics: boolean;
}

/**
 * Směrový kříž jako jedna plocha.
 *
 * Samostatná tlačítka nutila hráče prst zvednout a trefit další. Tady palec
 * jen přejede a směr se změní pod ním; sleduje se, i když z kříže vyjede.
 */
function Pad({ pad, input, haptics }: PadProps): JSX.Element {
  const [active, setActive] = useState<readonly Direction[]>([]);
  const activeRef = useRef<readonly Direction[]>([]);
  const pointerRef = useRef<number | null>(null);

  const apply = (next: readonly Direction[]): void => {
    const before = activeRef.current;
    if (next.length === before.length && next.every((d) => before.includes(d))) return;
    for (const d of before) if (!next.includes(d)) input.setVirtual(pad.actions?.[d] ?? d, false);
    for (const d of next) if (!before.includes(d)) input.setVirtual(pad.actions?.[d] ?? d, true);
    if (next.some((d) => !before.includes(d))) buzz(haptics);
    activeRef.current = next;
    setActive(next);
  };
  const release = (): void => {
    pointerRef.current = null;
    apply([]);
  };

  const applyRef = useRef(release);
  applyRef.current = release;
  // Odchod ze hry nebo přepnutí aplikace s prstem na kříži: směr nesmí zůstat držený.
  useEffect(() => {
    const off = (): void => applyRef.current();
    window.addEventListener('blur', off);
    return () => {
      off();
      window.removeEventListener('blur', off);
    };
  }, [input]);

  const track = (e: React.PointerEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    apply(padDirections(
      e.clientX - rect.left - rect.width / 2,
      e.clientY - rect.top - rect.height / 2,
      { dirs: pad.dirs, diagonals: pad.diagonals, deadZone: Math.min(rect.width, rect.height) * 0.1 },
      activeRef.current,
    ));
  };

  const shape = pad.dirs.every((d) => d === 'left' || d === 'right')
    ? 'vodorovny'
    : pad.dirs.every((d) => d === 'up' || d === 'down') ? 'svisly' : 'plny';

  return (
    <div className="kriz-obal">
      {pad.label && <span className="kriz__popis">{pad.label}</span>}
      <div
        className={`kriz kriz--${shape}`}
        onPointerDown={(e) => {
          if (pointerRef.current !== null) return;
          e.preventDefault();
          pointerRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          track(e);
        }}
        onPointerMove={(e) => { if (pointerRef.current === e.pointerId) track(e); }}
        onPointerUp={(e) => { if (pointerRef.current === e.pointerId) release(); }}
        onPointerCancel={(e) => { if (pointerRef.current === e.pointerId) release(); }}
      >
        {pad.dirs.map((d) => (
          <span key={d} className={`kriz__smer kriz__smer--${d} ${active.includes(d) ? 'je-stisknuty' : ''}`}>
            {ARROWS[d]}
          </span>
        ))}
      </div>
    </div>
  );
}

interface ButtonProps {
  button: TouchButton;
  input: InputManager;
  haptics: boolean;
}

function DeckButton({ button, input, haptics }: ButtonProps): JSX.Element {
  const [down, setDown] = useState(false);
  const set = (value: boolean): void => {
    input.setVirtual(button.action, value);
    setDown(value);
  };
  useEffect(() => {
    const off = (): void => { input.setVirtual(button.action, false); setDown(false); };
    window.addEventListener('blur', off);
    return () => {
      input.setVirtual(button.action, false);
      window.removeEventListener('blur', off);
    };
  }, [input, button.action]);

  return (
    <button
      type="button"
      tabIndex={-1}
      className={`dotyk-tlacitko ${button.primary ? 'dotyk-tlacitko--hlavni' : ''} ${down ? 'je-stisknuty' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        // Zajetí drží stisk, i když palec během hry kousek sjede.
        e.currentTarget.setPointerCapture(e.pointerId);
        set(true);
        buzz(haptics);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
    >
      <span className="dotyk-tlacitko__ikona" aria-hidden="true">{button.icon}</span>
      <span className="dotyk-tlacitko__popis">{button.label}</span>
    </button>
  );
}

export interface TouchSideProps {
  side: 'levy' | 'pravy';
  spec: TouchPad | readonly TouchButton[] | undefined;
  input: InputManager;
  /** Vstup druhého hráče pro kříž s `player: 2`. */
  input2?: InputManager | null;
  haptics: boolean;
}

const isPad = (spec: TouchPad | readonly TouchButton[]): spec is TouchPad => 'dirs' in spec;

/** Jedna strana dotykového ovládání: kříž, nebo skupina tlačítek. */
export function TouchSide({ side, spec, input, input2, haptics }: TouchSideProps): JSX.Element | null {
  if (!spec) return null;
  return (
    <div className={`dotyk dotyk--${side}`} onContextMenu={(e) => e.preventDefault()}>
      {isPad(spec)
        ? <Pad pad={spec} input={spec.player === 2 && input2 ? input2 : input} haptics={haptics} />
        : spec.map((b) => <DeckButton key={b.action} button={b} input={input} haptics={haptics} />)}
    </div>
  );
}

/**
 * Posuvná plocha pod hrou. Dotyk se předá plátnu jako dotyk na jeho spodním
 * okraji, takže hra o ní nemusí vědět a prst nezakrývá, co se na ní děje.
 */
export function TouchSlider({ label, host }: { label: string; host: React.RefObject<HTMLElement> }): JSX.Element {
  const forward = (e: React.PointerEvent<HTMLDivElement>): void => {
    const canvas = host.current?.querySelector('canvas');
    if (!canvas) return;
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    // Portál si událost nesmí vzít podruhé, až k němu dobublá originál.
    e.stopPropagation();
    canvas.dispatchEvent(new PointerEvent(e.type, {
      bubbles: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      clientX: e.clientX,
      clientY: canvas.getBoundingClientRect().bottom - 4,
    }));
  };
  return (
    <div
      className="posuvnik"
      onPointerDown={forward}
      onPointerMove={forward}
      onPointerUp={forward}
      onPointerCancel={forward}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden="true">◀</span> {label} <span aria-hidden="true">▶</span>
    </div>
  );
}
