import { useEffect, useRef, useState } from 'react';

export type Speed = 1 | 2 | 4 | 8 | 16;
export const SPEEDS: Speed[] = [1, 2, 4, 8, 16];

interface Props {
  playing: boolean;
  speed: Speed;
  busy: boolean; // 出来事・元号の入力待ち、または施策のシートを開いている（次へ・おまかせは使えない）
  policiesDisabled: boolean; // 出来事・元号のシートが出ている、または治世が終わった
  locked?: boolean; // 施策のシートを開いている（時計は止まったまま。再生・速度も押せない）
  onPolicies: () => void;
  onTogglePlay: () => void;
  onSpeed: (speed: Speed) => void;
  onNext: () => void;
  onSkip10: () => void;
}

export default function SpeedControls({
  playing,
  speed,
  busy,
  policiesDisabled,
  locked = false,
  onPolicies,
  onTogglePlay,
  onSpeed,
  onNext,
  onSkip10,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  // 出来事・元号のシートが出たらメニューは閉じる（描画中に state を直す React の定石）
  const [prevBusy, setPrevBusy] = useState(busy);
  if (busy !== prevBusy) {
    setPrevBusy(busy);
    if (busy) setMenuOpen(false);
  }

  // 開いている間は、外側を押すか Escape で閉じる
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="controls">
      <div className="controls-row controls-time">
        <button
          type="button"
          className="ctl ctl-play"
          aria-label={playing ? '一時停止' : '再生'}
          disabled={locked}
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
              disabled={locked}
              onClick={() => onSpeed(v)}
            >
              {v}×
            </button>
          ))}
        </div>
      </div>
      <div className="controls-row controls-actions">
        <button type="button" className="ctl ctl-next" onClick={onNext} disabled={busy}>
          次へ»
        </button>
        <button type="button" className="ctl ctl-policies" onClick={onPolicies} disabled={policiesDisabled}>
          施策
        </button>
        <div className="more" ref={moreRef}>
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
    </div>
  );
}
