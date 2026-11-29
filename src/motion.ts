import { useEffect, useRef, useState, type RefObject } from 'react';

export const DICE_ROLL_MS = 520;
export const DICE_PAUSE_MS = 600;
export const BOARD_STEP_MS = 288;
export const BOARD_SCROLL_MS = 800;
export const BONUS_PAUSE_MS = 550;
export const CELL_PAUSE_MS = 420;

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => setReduced(query.matches);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  return reduced;
}

// Resolve cancelled waits as well, so no unfinished animation task survives unmount.
export function useAnimationWait() {
  const timers = useRef(new Map<number, () => void>());
  useEffect(() => () => {
    timers.current.forEach((cancel, id) => { window.clearTimeout(id); cancel(); });
    timers.current.clear();
  }, []);
  return (ms: number): Promise<boolean> => new Promise(resolve => {
    const id = window.setTimeout(() => { timers.current.delete(id); resolve(true); }, ms);
    timers.current.set(id, () => resolve(false));
  });
}


export function useGentleBoardFollow(containerRef: RefObject<HTMLDivElement | null>, position: number) {
  const reduced = useReducedMotion();
  const frame = useRef<number | null>(null);
  const target = useRef<number | null>(null);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);
  useEffect(() => {
    const container = containerRef.current;
    const cell = container?.querySelector('[aria-current="step"]');
    if (!container || !cell) return;
    const bounds = container.getBoundingClientRect(), tile = cell.getBoundingClientRect();
    const top = bounds.top + 24, bottom = bounds.bottom - 48;
    const delta = tile.bottom > bottom ? tile.bottom - bottom : tile.top < top ? tile.top - top : 0;
    const goal = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, container.scrollTop + delta));
    if (Math.abs(goal - container.scrollTop) < 1 || (frame.current !== null && target.current !== null && Math.abs(target.current - goal) < 2)) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    target.current = goal;
    if (reduced) { container.scrollTop = goal; frame.current = null; return; }
    const from = container.scrollTop, started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / BOARD_SCROLL_MS);
      const eased = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      container.scrollTop = from + (goal - from) * eased;
      frame.current = t < 1 ? requestAnimationFrame(tick) : null;
    };
    frame.current = requestAnimationFrame(tick);
  }, [containerRef, position, reduced]);
  return () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    target.current = null;
  };
}


export async function animateWalk(
  path: number[],
  wait: (ms:number)=>Promise<boolean>,
  onMove: (position:number)=>void,
  onRest: (position:number)=>void,
  reduced=false,
  restAfterLast=true,
): Promise<boolean> {
  for(const [index,position] of path.entries()) {
    onMove(position);
    if(!await wait(reduced?0:BOARD_STEP_MS))return false;
    onRest(position);
    if((restAfterLast||index<path.length-1)&&!await wait(reduced?0:CELL_PAUSE_MS))return false;
  }
  return true;
}
