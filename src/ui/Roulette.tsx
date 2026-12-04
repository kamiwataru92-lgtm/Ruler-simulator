import { useEffect, useRef, useState } from 'react';
import type { GameData } from '../engine/data';
import type { Dynasty, Period } from '../engine/types';

export const ROULETTE_START_MS = 60; // 最初の切り替え間隔
export const ROULETTE_MS = 3000; // 結果に止まるまで
export const ROULETTE_HOLD_MS = 800; // 止まってから即位画面へ
const SLOWDOWN = 1.12; // 切り替え間隔が毎回この倍率で伸びる

export interface Candidate {
  name: string;
  period: string; // 王朝名と時代名が同じなら空
  weight: number;
}

export function candidateOf(d: Dynasty, p: Period): Candidate {
  return { name: d.name, period: p.label === d.name ? '' : p.label, weight: p.rulerCount };
}

export function rouletteCandidates(data: GameData): Candidate[] {
  return data.dynasties.flatMap((d) => d.periods.map((p) => candidateOf(d, p)));
}

function pick(candidates: Candidate[]): Candidate {
  let r = Math.random() * candidates.reduce((a, c) => a + c.weight, 0);
  for (const c of candidates) {
    r -= c.weight;
    if (r < 0) return c;
  }
  return candidates[candidates.length - 1];
}

// 切り替えの時刻（ミリ秒）。間隔は ROULETTE_START_MS から指数的に伸びる
function tickTimes(): number[] {
  const times: number[] = [];
  let t = 0;
  for (let step = ROULETTE_START_MS; t + step < ROULETTE_MS; step *= SLOWDOWN) {
    t += step;
    times.push(t);
  }
  return times;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface Props {
  candidates: Candidate[];
  final: Candidate; // newGame の結果。最後に必ずここで止まる
  onDone: () => void;
}

export default function Roulette({ candidates, final, onDone }: Props) {
  const [reduced] = useState(prefersReducedMotion);
  const [shown, setShown] = useState<Candidate>(() => (reduced ? final : pick(candidates)));
  const [stopped, setStopped] = useState(reduced);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const timers = timersRef.current;
    const finish = (delay: number) => timers.push(setTimeout(() => doneRef.current(), delay));
    if (reduced) {
      finish(ROULETTE_HOLD_MS);
    } else {
      for (const t of tickTimes()) timers.push(setTimeout(() => setShown(pick(candidates)), t));
      timers.push(
        setTimeout(() => {
          setShown(final);
          setStopped(true);
        }, ROULETTE_MS),
      );
      finish(ROULETTE_MS + ROULETTE_HOLD_MS);
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 開始時に一度だけ予約する
  }, []);

  const skip = () => {
    timersRef.current.forEach(clearTimeout);
    setShown(final);
    setStopped(true);
    doneRef.current();
  };

  return (
    <main className="screen roulette-screen">
      <p className="kicker">即位の巡り合わせ</p>
      <p className={`roulette-name${stopped ? ' stopped' : ''}`} aria-live="off">
        {shown.name}
      </p>
      <p className="roulette-period">{shown.period || ' '}</p>
      {!stopped && (
        <div className="actions">
          <button type="button" onClick={skip}>
            スキップ
          </button>
        </div>
      )}
    </main>
  );
}
