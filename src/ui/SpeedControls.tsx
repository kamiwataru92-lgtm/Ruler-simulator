import { useState } from 'react';

export type Speed = 1 | 2 | 4 | 8 | 16;
export const SPEEDS: Speed[] = [1, 2, 4, 8, 16];

interface Props {
  playing: boolean;
  speed: Speed;
  busy: boolean; // 出来事・元号の入力待ち（次へ・おまかせは使えない）
  onTogglePlay: () => void;
  onSpeed: (speed: Speed) => void;
  onNext: () => void;
  onSkip10: () => void;
}

export default function SpeedControls({ playing, speed, busy, onTogglePlay, onSpeed, onNext, onSkip10 }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="controls">
      <button
        type="button"
        className="ctl ctl-play"
        aria-label={playing ? '一時停止' : '再生'}
        onClick={onTogglePlay}
      >
        <span className={playing ? 'icon-pause' : 'icon-play'} aria-hidden="true" />
      </button>
      <div className="speeds" role="group" aria-label="速度">
        {SPEEDS.map((v) => (
          <button
            type="button"
            key={v}
            className="ctl"
            aria-pressed={speed === v}
            onClick={() => onSpeed(v)}
          >
            {v}×
          </button>
        ))}
      </div>
      <button type="button" className="ctl ctl-next" onClick={onNext} disabled={busy}>
        次へ»
      </button>
      <div className="more">
        <button
          type="button"
          className="ctl"
          aria-label="その他の操作"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span aria-hidden="true">…</span>
        </button>
        {menuOpen && (
          <div className="more-menu">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMenuOpen(false);
                onSkip10();
              }}
            >
              10年おまかせ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
