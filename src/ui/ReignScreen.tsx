import { useLayoutEffect, useRef, useState } from 'react';
import { countryInfo, rulerInfo } from '../engine/info';
import type { LandAction } from '../engine/land';
import { addressLine } from '../engine/place';
import { reignLength } from '../engine/stats';
import { reword } from '../engine/text';
import type { PolicyOption } from '../engine/policies';
import type { Dynasty, GameEvent, GameState, Lifestyle, Period, WorldRule } from '../engine/types';
import type { WorldAction } from '../engine/world';
import EraInput from './EraInput';
import EventCard from './EventCard';
import InfoPanel from './InfoPanel';
import LandMap from './LandMap';
import LogView from './LogView';
import ParamBar from './ParamBar';
import MapSheet, { type LandView, type MapTab } from './MapSheet';
import PolicySheet from './PolicySheet';
import Scene from './Scene';
import SpeedControls, { type Speed } from './SpeedControls';
import { signed } from './WorldPanel';
import type { WorldView } from './world-view';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  period: Period; // 今の年の時代
  event: GameEvent | undefined;
  playing: boolean;
  speed: Speed;
  onTogglePlay: () => void;
  onSpeed: (speed: Speed) => void;
  onNext: () => void;
  onSkip10: () => void;
  onChoose: (choiceId: string) => void;
  onConfirmEra: (name: string) => void;
  policyOptions: PolicyOption[] | null; // null なら施策のシートは閉じている
  onOpenPolicies: () => void;
  onClosePolicies: () => void;
  onApplyPolicy: (policyId: string) => string;
  onLifestyle: (l: Lifestyle) => void;
  land?: LandView; // 領土データのない王朝では undefined
  mapOpen: boolean;
  onOpenMap: () => void;
  onCloseMap: () => void;
  onLandAction: (provinceId: string, action: LandAction) => string;
  world?: WorldView; // 海の向こうへ出られない君主と、地図を開いていない間は undefined
  onOpenWorld: () => string;
  onWorldAction: (regionId: string, action: WorldAction) => string;
  onWorldRule: (rule: WorldRule) => void;
}

// ページ全体が普通にスクロールする。ヘッダーと操作は sticky で上に、
// 出来事・元号の入力は下に固定したシートに出すので、遊ぶのにスクロールは要らない
export default function ReignScreen({
  state: s,
  dynasty,
  period,
  event,
  playing,
  speed,
  onTogglePlay,
  onSpeed,
  onNext,
  onSkip10,
  onChoose,
  onConfirmEra,
  policyOptions,
  onOpenPolicies,
  onClosePolicies,
  onApplyPolicy,
  onLifestyle,
  land,
  mapOpen,
  onOpenMap,
  onCloseMap,
  onLandAction,
  world,
  onOpenWorld,
  onWorldAction,
  onWorldRule,
}: Props) {
  const [mapTab, setMapTab] = useState<MapTab>('land'); // 大きい地図で最後に見ていたほう
  const abroad = land?.abroad;
  const bases = abroad ? abroad.colonies + abroad.posts : 0;
  const troubles = abroad ? abroad.revolts + abroad.sieges : 0;
  // 出来事・元号のシートが優先。施策のシートはそれらと同時には開かない
  const blockingKind = s.eraPrompt ? 'era' : event ? `event:${event.id}` : null;
  const policiesOpen = blockingKind === null && policyOptions !== null;
  const sheetKind = blockingKind ?? (policiesOpen ? 'policies' : null);
  const sheetOpen = sheetKind !== null;
  const reignBar = Math.min(1, reignLength(s) / (2 * period.avgReign));

  // シートが出ている間は、ページの最下部がシートに隠れないだけの余白を足す
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetHeight, setSheetHeight] = useState(0);
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSheetHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheetKind]);

  return (
    <div className="screen reign-screen">
      <div className="reign-top">
        <header className="reign-header">
          <p className="age-big">{s.age}歳</p>
          <p className="reign-when">
            {s.eraName && `${s.eraName}　`}西暦{s.year}年・{s.regnalName}・{reword(dynasty, '在位')}
            {s.reignYear}年目
            {s.flags.includes('regent') && <span className="badge">摂政あり</span>}
          </p>
          <div className="reign-bar" aria-hidden="true">
            <span style={{ width: `${reignBar * 100}%` }} />
          </div>
        </header>
        <SpeedControls
          playing={playing}
          speed={speed}
          busy={sheetOpen}
          policiesDisabled={blockingKind !== null || policiesOpen || s.ending !== undefined}
          locked={policiesOpen || mapOpen}
          onPolicies={onOpenPolicies}
          onTogglePlay={onTogglePlay}
          onSpeed={onSpeed}
          onNext={onNext}
          onSkip10={onSkip10}
        />
      </div>
      <Scene
        dynasty={dynasty}
        year={s.year}
        age={s.age}
        map={
          land && (
            <button
              type="button"
              className="mini-map"
              aria-label={`地図を開く（${land.rank}${bases > 0 ? `・海外${bases}` : ''}${troubles > 0 ? `・海外の反乱・攻撃${troubles}` : ''}）`}
              disabled={sheetOpen || s.ending !== undefined}
              onClick={onOpenMap}
            >
              <LandMap map={land.map} land={land.land} capital={land.capital} campaign={s.campaign?.target} changed={s.landChanged} year={s.year} />
              {troubles > 0 && (
                <span className="mini-map-alert" aria-hidden="true">
                  {land.abroad.revolts > 0 ? '海外で反乱' : '海外に敵襲'}
                </span>
              )}
              <span className="mini-map-rank" aria-hidden="true">
                {land.rank}
                {bases > 0 && `・海外${bases}`} ⤢
              </span>
            </button>
          )
        }
      />
      <p className="address">{addressLine(dynasty, s.year)}</p>
      <div className="info-panels">
        <InfoPanel title={reword(dynasty, '君主')} rows={rulerInfo(s, dynasty, period)} />
        <InfoPanel title="国" rows={countryInfo(s, dynasty, period, abroad && bases > 0 ? `植民地${abroad.colonies}・商館${abroad.posts}（年${signed(abroad.income)}）` : undefined)} />
      </div>
      <ParamBar state={s} dynasty={dynasty} />
      <section className="log-section">
        <h2 className="log-heading">治世の記録</h2>
        <div className="log-box" role="region" aria-label="治世の記録（スクロールできます）" tabIndex={0}>
          <LogView state={s} dynasty={dynasty} />
        </div>
      </section>
      {mapOpen && land && !sheetOpen && (
        <MapSheet
          state={s}
          dynasty={dynasty}
          view={land}
          world={world}
          tab={mapTab}
          onTab={setMapTab}
          onAction={onLandAction}
          onOpenWorld={onOpenWorld}
          onWorldAction={onWorldAction}
          onWorldRule={onWorldRule}
          onClose={onCloseMap}
        />
      )}
      {sheetOpen && (
        <>
          <div className="sheet-spacer" style={{ height: sheetHeight }} />
          {s.eraPrompt ? (
            <div className="sheet era-card" role="dialog" aria-label="元号を定める" ref={sheetRef}>
              <p className="event-text">
                {s.eraPrompt.reason === 'kaigen' && s.eraName
                  ? `改元の詔を出すことになった。「${s.eraName}」はもう縁起が悪いらしい。新しい元号を定めよ。`
                  : '元号を定めよ。学者たちが案を一つ持ってきたが、決めるのは陛下である。'}
              </p>
              <EraInput
                key={s.eraPrompt.suggestion}
                suggestion={s.eraPrompt.suggestion}
                current={s.eraPrompt.reason === 'kaigen' ? s.eraName : undefined}
                submitLabel="この元号に改める"
                onConfirm={onConfirmEra}
              />
            </div>
          ) : policiesOpen && policyOptions ? (
            <div className="sheet policy-sheet-frame" role="dialog" aria-label="施策" ref={sheetRef}>
              <PolicySheet
                state={s}
                dynasty={dynasty}
                options={policyOptions}
                onApply={onApplyPolicy}
                onLifestyle={onLifestyle}
                onClose={onClosePolicies}
              />
            </div>
          ) : (
            event && (
              <div className="sheet" role="dialog" aria-label="出来事" ref={sheetRef}>
                <EventCard state={s} dynasty={dynasty} event={event} onChoose={onChoose} />
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
