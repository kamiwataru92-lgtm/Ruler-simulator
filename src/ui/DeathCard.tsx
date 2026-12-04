import { useEffect, useRef } from 'react';

export const DEATH_CARD_MS = 4000;

interface Props {
  headline: { title: string; sub: string };
  onContinue: () => void;
}

// 崩御の知らせ。タップするか4秒たつと結果画面へ進む
export default function DeathCard({ headline, onContinue }: Props) {
  const ref = useRef(onContinue);
  ref.current = onContinue;
  useEffect(() => {
    const t = setTimeout(() => ref.current(), DEATH_CARD_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="screen death-card" onClick={onContinue}>
      <h1 className="death-title">{headline.title}</h1>
      <p className="death-sub">{headline.sub}</p>
      <div className="actions">
        <button type="button">続ける</button>
      </div>
    </main>
  );
}
