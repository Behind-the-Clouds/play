import { useEffect, useRef } from 'react';

export function useHearts(enabled: boolean, reduced: boolean) {
  const layer = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const container = layer.current;
    const pending = timers.current;
    return () => {
      pending.forEach(timer => window.clearTimeout(timer));
      pending.clear();
      container?.replaceChildren();
    };
  }, [enabled, reduced]);

  function burst(x: number, y: number, count: number) {
    const container = layer.current;
    if (!enabled || reduced || !container) return;
    for (let index = 0; index < count; index++) {
      const heart = document.createElement('span');
      heart.className = 'floating-heart';
      heart.textContent = '♥';
      heart.style.left = `${x}px`;
      heart.style.top = `${y}px`;
      heart.style.fontSize = `${11 + Math.random() * 19}px`;
      heart.style.color = ['#ff3f65', '#ff739e', '#f980ff', '#ffafce'][index % 4];
      heart.style.setProperty('--drift', `${(Math.random() - .5) * 124}px`);
      heart.style.setProperty('--rise', `${-44 - Math.random() * 74}px`);
      heart.style.setProperty('--tilt', `${(Math.random() - .5) * 65}deg`);
      heart.style.animationDelay = `${index * 27}ms`;
      container.append(heart);
      const timer = window.setTimeout(() => {
        heart.remove();
        timers.current.delete(timer);
      }, 1200 + index * 27);
      timers.current.add(timer);
    }
  }

  function burstAt(element: Element | null, count: number) {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, count);
  }

  return { layer, burst, burstAt };
}
