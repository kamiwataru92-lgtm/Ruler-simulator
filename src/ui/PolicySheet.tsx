import { useLayoutEffect, useRef, useState } from 'react';
import { LIFESTYLES, lifestyleOf, stressOf } from '../engine/lifestyle';
import { currencyAt, formatMoney, treasuryText } from '../engine/money';
import { warChance, type PolicyCategory, type PolicyOption } from '../engine/policies';
import { reword } from '../engine/text';
import type { Dynasty, GameState, Lifestyle } from '../engine/types';

export const CATEGORY_LABELS: Record<PolicyCategory, string> = {
  war: '戦争',
  holdings: '属領',
  build: '建設',
  domestic: '内政',
  diplomacy: '外交',
  court: '宮廷',
};
const CATEGORY_ORDER: PolicyCategory[] = ['war', 'holdings', 'build', 'domestic', 'diplomacy', 'court'];

interface Props {
  state: GameState;
  dynasty: Dynasty;
  options: PolicyOption[];
  onApply: (policyId: string) => string; // 記録に残った「〈施策名〉：〈結果文〉」を返す
  onLifestyle: (l: Lifestyle) => void;
  onClose: () => void;
}

type Tab = 'policies' | 'lifestyle';

// 中身だけ。外枠（下に固定したシート、role="dialog"）は ReignScreen が付ける
export default function PolicySheet({ state: s, dynasty, options, onApply, onLifestyle, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('policies');
  const [result, setResult] = useState<string | null>(null);
  const currency = currencyAt(dynasty, s.year);
  const current = lifestyleOf(s);
  const winPct = Math.round(warChance(s) * 100);
  // 結果から「続ける」で戻ったとき、一覧のスクロール位置を元に戻す
  const rootRef = useRef<HTMLDivElement>(null);
  const savedScroll = useRef<number | null>(null);
  const scroller = () => rootRef.current?.closest<HTMLElement>('.sheet') ?? null;
  useLayoutEffect(() => {
    const el = scroller();
    if (result === null && el && savedScroll.current !== null) {
      el.scrollTop = savedScroll.current;
      savedScroll.current = null;
    }
  }, [result]);
  const apply = (id: string) => {
    savedScroll.current = scroller()?.scrollTop ?? null;
    setResult(onApply(id));
  };
  const stats: [string, number][] = [
    ['民心', s.params.popularity],
    ['軍事力', s.params.military],
    ['臣下の支持', s.params.court],
    ['健康', s.params.health],
    ['ストレス', stressOf(s)],
  ];

  return (
    <div className="policy-sheet" ref={rootRef}>
      <div className="policy-head">
        <p className="policy-treasury">
          <span className="policy-treasury-label">国庫</span>
          <span className="policy-treasury-money">{treasuryText(s, dynasty)}</span>
        </p>
        <button type="button" className="policy-close" onClick={onClose}>
          閉じる
        </button>
      </div>
      <ul className="policy-stats" aria-label="いまの国の状態">
        {stats.map(([label, value]) => (
          <li key={label}>
            <span className="policy-stat-label">{label}</span>
            <span className="policy-stat-value">{value}</span>
          </li>
        ))}
      </ul>
      <p className="policy-note">選んでいるあいだ、時間は止まっています。</p>
      <div className="policy-tabs" role="tablist" aria-label="施策の種類">
        {(
          [
            ['policies', '施策'],
            ['lifestyle', '暮らし方'],
          ] as const
        ).map(([id, label]) => (
          <button
            type="button"
            key={id}
            role="tab"
            id={`policy-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`policy-panel-${id}`}
            onClick={() => {
              setTab(id);
              setResult(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'policies' && (
        <div role="tabpanel" id="policy-panel-policies" aria-labelledby="policy-tab-policies">
          {result !== null ? (
            <section className="policy-result" role="region" aria-label="施策の結果">
              <p>{result}</p>
              <button type="button" className="primary" onClick={() => setResult(null)}>
                続ける
              </button>
            </section>
          ) : (
            CATEGORY_ORDER.map((cat) => {
              const items = options.filter((o) => o.policy.category === cat);
              if (items.length === 0) return null;
              return (
                <section key={cat} className="policy-group">
                  <h3>{CATEGORY_LABELS[cat]}</h3>
                  <ul>
                    {items.map(({ policy: p, usable, reason }) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          className="policy-item"
                          disabled={!usable}
                          onClick={() => apply(p.id)}
                        >
                          <span className="policy-main">
                            <span className="policy-label">{reword(dynasty, p.label)}</span>
                            <span className="policy-desc">{reword(dynasty, p.description)}</span>
                            {p.chance === 'military' && <span className="policy-chance">勝率 {winPct}%</span>}
                            {reason && <span className="policy-reason">{reason}</span>}
                          </span>
                          <span className="policy-cost">{p.cost === 0 ? "費用なし" : formatMoney(p.cost, currency)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      )}

      {tab === 'lifestyle' && (
        <div role="tabpanel" id="policy-panel-lifestyle" aria-labelledby="policy-tab-lifestyle">
          <p className="policy-stress">いまのストレス {stressOf(s)}（50 を超えると毎年健康が下がる）</p>
          <div className="lifestyles" role="radiogroup" aria-label="暮らし方">
            {LIFESTYLES.map((l) => (
              <button
                type="button"
                key={l.id}
                role="radio"
                aria-checked={current === l.id}
                className="policy-item"
                onClick={() => onLifestyle(l.id)}
              >
                <span className="policy-main">
                  <span className="policy-label">{l.label}</span>
                  <span className="policy-desc">{l.description}</span>
                </span>
                {current === l.id && <span className="policy-cost">いまの暮らし</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
