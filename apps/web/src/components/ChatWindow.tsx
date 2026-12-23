import { type ReactNode, type PointerEvent as ReactPointerEvent, useEffect } from 'react';
import { tr } from '../lang';
import { type ChatRect, useUi } from '../store';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

const MIN_W = 300;
const MIN_H = 320;
const EDGE = 8; // the window never leaves the screen by less than this

// Where the window first opens: the bottom-right corner, where its launcher sits.
function initial(): ChatRect {
  const w = Math.min(352, window.innerWidth - 2 * EDGE);
  const h = Math.min(560, window.innerHeight - 2 * EDGE);
  const inset = window.innerWidth < 640 ? 16 : 24;
  return { x: window.innerWidth - w - inset, y: window.innerHeight - h - inset, w, h };
}

// Keep the whole window on screen, at least its minimum size where the screen allows it.
function fit(r: ChatRect): ChatRect {
  const maxW = window.innerWidth - 2 * EDGE;
  const maxH = window.innerHeight - 2 * EDGE;
  const w = Math.min(Math.max(r.w, Math.min(MIN_W, maxW)), maxW);
  const h = Math.min(Math.max(r.h, Math.min(MIN_H, maxH)), maxH);
  return {
    w,
    h,
    x: Math.min(Math.max(r.x, EDGE), window.innerWidth - w - EDGE),
    y: Math.min(Math.max(r.y, EDGE), window.innerHeight - h - EDGE),
  };
}

// 'move' drags the window; any other value names the edges being resized, as compass points.
type Grip = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

function resized(start: ChatRect, grip: Grip, dx: number, dy: number): ChatRect {
  if (grip === 'move') return { ...start, x: start.x + dx, y: start.y + dy };
  let { x, y, w, h } = start;
  const between = (v: number, max: number, min: number) => Math.max(min, Math.min(v, max));
  // The dragged edge stops at the screen's margin, and the opposite edge stays where it was.
  if (grip.includes('e')) w = between(start.w + dx, window.innerWidth - EDGE - start.x, MIN_W);
  if (grip.includes('w')) {
    w = between(start.w - dx, start.x + start.w - EDGE, MIN_W);
    x = start.x + start.w - w;
  }
  if (grip.includes('s')) h = between(start.h + dy, window.innerHeight - EDGE - start.y, MIN_H);
  if (grip.includes('n')) {
    h = between(start.h - dy, start.y + start.h - EDGE, MIN_H);
    y = start.y + start.h - h;
  }
  return { x, y, w, h };
}

const HANDLES: [Grip, string][] = [
  ['n', 'inset-x-5 top-0 h-2 cursor-ns-resize'],
  ['s', 'inset-x-5 bottom-0 h-2 cursor-ns-resize'],
  ['w', 'inset-y-5 left-0 w-2 cursor-ew-resize'],
  ['e', 'inset-y-5 right-0 w-2 cursor-ew-resize'],
  ['nw', 'top-0 left-0 size-5 cursor-nwse-resize'],
  ['se', 'right-0 bottom-0 size-5 cursor-nwse-resize'],
  ['ne', 'top-0 right-0 size-5 cursor-nesw-resize'],
  ['sw', 'bottom-0 left-0 size-5 cursor-nesw-resize'],
];

/** A window that floats over the page: drag its title bar to move it, drag an edge or corner to resize it.
 *  Its place and size are kept while the RM moves between cases; a double click on the title bar resets them. */
export function ChatWindow({
  title,
  label,
  onClose,
  children,
}: {
  title: ReactNode;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const stored = useUi((s) => s.chatRect);
  const setRect = useUi((s) => s.setChatRect);
  const rect = fit(stored ?? initial());

  // A smaller browser window pulls the chat back on screen.
  useEffect(() => {
    const onResize = () => {
      const r = useUi.getState().chatRect;
      if (r) setRect(fit(r));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setRect]);

  const start = (grip: Grip) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    if (grip === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const from = rect;
    const [px, py] = [e.clientX, e.clientY];
    const body = document.body.style;
    const cursor = getComputedStyle(e.currentTarget).cursor;
    [body.userSelect, body.cursor] = ['none', grip === 'move' ? 'grabbing' : cursor];
    const move = (m: PointerEvent) => setRect(fit(resized(from, grip, m.clientX - px, m.clientY - py)));
    const stop = () => {
      [body.userSelect, body.cursor] = ['', ''];
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <Card
      as="aside"
      padding="none"
      radius="panel"
      aria-label={label}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
      className="fixed z-[35] flex flex-col overflow-hidden shadow-float"
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: moving the window is a pointer convenience; it works where it opens */}
      <div
        onPointerDown={start('move')}
        onDoubleClick={() => setRect(null)}
        title={tr('Kéo để di chuyển · bấm đúp để về chỗ cũ', 'Drag to move · double-click to reset')}
        className="flex shrink-0 cursor-grab touch-none select-none items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-tile"
      >
        <h2 className="flex items-center gap-2 text-title">{title}</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          title={tr('Thu nhỏ', 'Minimise')}
          aria-label={tr(`Thu nhỏ ${label}`, `Minimise ${label}`)}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor">
            <path d="M4 6.5 8 10.5l4-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {HANDLES.map(([grip, place]) => (
        <div
          key={grip}
          aria-hidden="true"
          onPointerDown={start(grip)}
          className={`absolute z-10 touch-none ${place}`}
        />
      ))}
    </Card>
  );
}
