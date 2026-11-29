import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icons';

function formatRemaining(milliseconds: number) {
  const total = Math.ceil(milliseconds / 1000);
  const hours = Math.floor(total / 3600);
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  const minutes = twoDigits(Math.floor(total / 60) % 60);
  const seconds = twoDigits(total % 60);
  return hours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

type Clock = { remainingMs: number; deadline: number | null };

function CountdownPanel({ id, durationSeconds }: { id: string; durationSeconds: number }) {
  const durationMs = durationSeconds * 1000;
  const [clock, setClock] = useState<Clock>({ remainingMs: durationMs, deadline: null });
  const panel = useRef<HTMLElement>(null);
  const { deadline, remainingMs } = clock;
  const running = deadline !== null;
  const finished = remainingMs === 0;
  const ready = remainingMs === durationMs;

  useEffect(() => { panel.current?.scrollIntoView({ block: 'nearest' }); }, []);

  useEffect(() => {
    if (deadline === null) return;
    const refresh = () => {
      const left = Math.max(0, deadline - Date.now());
      setClock(current => current.deadline !== deadline ? current : {
        remainingMs: Math.min(current.remainingMs, left),
        deadline: left > 0 ? deadline : null,
      });
    };
    const interval = window.setInterval(refresh, 200);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deadline]);

  function toggle() {
    const now = Date.now();
    setClock(current => {
      if (current.deadline !== null) {
        return { remainingMs: Math.max(0, Math.min(current.remainingMs, current.deadline - now)), deadline: null };
      }
      const remainingMs = current.remainingMs || durationMs;
      return { remainingMs, deadline: now + remainingMs };
    });
  }

  return <section id={id} ref={panel} className="countdown-panel" aria-label="倒计时" data-finished={finished || undefined}>
    <div className="countdown-time" role="timer" aria-label="剩余时间">{formatRemaining(remainingMs)}</div>
    <progress max={durationMs} value={remainingMs} aria-label="剩余计时进度"/>
    <p className="countdown-status" role="status">{finished ? '时间到' : running ? '计时中' : ready ? '等待开始' : '已暂停'}</p>
    <div className="countdown-actions">
      <button className="gold-button" type="button" onClick={toggle}>{running ? '暂停' : finished ? '重新开始' : ready ? '开始' : '继续'}</button>
      <button className="outline" type="button" disabled={ready && !running} onClick={() => setClock({ remainingMs: durationMs, deadline: null })}>重置</button>
    </div>
  </section>;
}

export function ResultCountdown({ durationSeconds }: { durationSeconds: number }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div className="draw-countdown">
    <button className="outline countdown-toggle" type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
      <Icon value="ph:timer"/>{open ? '关闭计时器' : '打开计时器'}
    </button>
    {open && <CountdownPanel id={id} durationSeconds={durationSeconds}/>}
  </div>;
}
