import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { advanceYear, fastForward, newGame } from '../../src/engine/game';
import {
  advanceLand, applyLandAction, battleChance, capitalProvince, landOf, landOptions, landSummary, revoltChance, syncPolicyLand,
} from '../../src/engine/land';
import { applyPolicy } from '../../src/engine/policies';
import type { GameState, Land, Period } from '../../src/engine/types';
import { makeState } from '../helpers';

const data = loadGameData();
const quiet: GameData = { ...data, events: [] };
const tang = data.dynasties.find((d) => d.id === 'tang')!;
const early = tang.periods[0];
const calm: Period = { ...early, annual: { ...early.annual, rebellion: 0 } };
const P = { treasury: 60, military: 60, popularity: 60, court: 50, health: 60, heir: 50 };

const tangState = (o: Partial<GameState> = {}): GameState =>
  makeState({ year: 700, reignYear: 5, params: { ...P }, accession: { ...makeState().accession, dynastyId: 'tang', periodId: 'early', year: 700 }, ...o });

// 条件に合う結果が出る seed を探す
function year(s: GameState, p: Period, ok: (n: GameState) => boolean): GameState {
  for (let seed = 1; seed < 500; seed++) {
    const n = structuredClone({ ...s, seed });
    advanceLand(n, data, p);
    if (ok(n)) return n;
  }
  throw new Error('no seed gives the wanted outcome');
}

describe('遠征', () => {
  it('隣り合う国の外の州にだけ、国庫があるときに、1つずつ出せる', () => {
    const s = tangState();
    const opt = (st: GameState, id: string) => landOptions(st, data, id)[0];
    expect(opt(s, 'manchuria')).toMatchObject({ action: 'campaign', reason: undefined });
    expect(opt(s, 'japan').reason).toBeUndefined(); // 属国の朝鮮半島ごしに届く
    expect(opt({ ...s, land: { kanchu: { status: 'own' } } }, 'taiwan').reason).toContain('国境');
    expect(opt({ ...s, params: { ...P, treasury: 9 } }, 'manchuria').reason).toBe('お金が足りません');
    expect(landOptions(s, data, 'kanchu')).toEqual([]);
    const n = applyLandAction(s, data, 'manchuria', 'campaign');
    expect(n.campaign).toEqual({ target: 'manchuria', wins: 0, losses: 0 });
    expect(n.params.treasury).toBe(50);
    expect(opt(n, 'taiwan').reason).toContain('満洲への遠征');
    expect(() => applyLandAction(n, data, 'taiwan', 'campaign')).toThrow();
    expect(s.campaign).toBeUndefined();
  });

  it('守りの強さの数だけ勝つと直轄領になり、属領が増える', () => {
    let s = tangState({ campaign: { target: 'manchuria', wins: 0, losses: 0 } });
    s = year(s, calm, (n) => n.campaign?.wins === 1);
    expect(landOf(s, data).manchuria).toBeUndefined();
    s = year(s, calm, (n) => !n.campaign);
    expect(landOf(s, data).manchuria).toEqual({ status: 'own' });
    expect(s.holdings).toBe(1);
    expect(s.hidden.deeds.martial).toBe(12);
    expect(s.landChanged).toContain('manchuria');
  });

  it('3回負けると軍が崩れて終わる', () => {
    const s = year(tangState({ campaign: { target: 'manchuria', wins: 1, losses: 2 } }), calm, (n) => !n.campaign && !n.land!.manchuria);
    expect(s.hidden.misrule).toBe(10);
    expect(s.params.military).toBe(60 - 2 - 5);
  });

  it('国庫が尽きると撤退になる', () => {
    const n = tangState({ params: { ...P, treasury: 2 }, campaign: { target: 'manchuria', wins: 1, losses: 0 } });
    advanceLand(n, data, calm);
    expect(n.campaign).toBeUndefined();
    expect(n.log.at(-1)!.text).toContain('国庫が尽きて');
  });

  it('1勝以上なら属国にして講和できる。兵を引くこともできる', () => {
    const none = tangState({ campaign: { target: 'manchuria', wins: 0, losses: 0 } });
    expect(landOptions(none, data, 'manchuria')[0].reason).toBeDefined();
    expect(applyLandAction(none, data, 'manchuria', 'withdraw').campaign).toBeUndefined();
    const n = applyLandAction({ ...none, campaign: { target: 'manchuria', wins: 1, losses: 0 } }, data, 'manchuria', 'peace');
    expect(n.land!.manchuria.status).toBe('vassal');
    expect(n.campaign).toBeUndefined();
  });

  it('遠征中の州が先に手に入ったら、遠征は静かに終わる', () => {
    const base = tangState({ campaign: { target: 'manchuria', wins: 0, losses: 0 } });
    const n: GameState = { ...base, land: { ...landOf(base, data), manchuria: { status: 'vassal' } } };
    advanceLand(n, data, calm);
    expect(n.campaign).toBeUndefined();
    expect(n.params).toEqual(P);
  });

  it('軍事力が高いほど、守りが弱いほど勝ちやすい', () => {
    const p = data.maps.east.provinces.find((x) => x.id === 'manchuria')!;
    expect(battleChance(tangState(), { ...p, defense: 1 })).toBeGreaterThan(battleChance(tangState(), { ...p, defense: 3 }));
    expect(battleChance(tangState({ params: { ...P, military: 90 } }), p)).toBeGreaterThan(battleChance(tangState(), p));
  });
});

describe('反乱', () => {
  const fierce: Period = { ...early, annual: { ...early.annual, rebellion: 0.6 } };

  it('起こりやすさは、史実の開始状態で時代の基礎確率と同じで、民心が下がると上がる', () => {
    const base = tangState({ params: { ...early.startParams } });
    expect(revoltChance(base, early)).toBeCloseTo(early.annual.rebellion);
    expect(revoltChance({ ...base, params: { ...base.params, popularity: 10 } }, early)).toBeCloseTo(early.annual.rebellion * 4);
  });

  it('都以外の直轄領で起こり、属国は離反する', () => {
    const a = year(tangState(), fierce, (n) => Object.values(n.land!).some((x) => x.status === 'revolt'));
    expect(a.land!.honan.status === 'revolt' && capitalProvince(a, data) === 'honan').toBe(false);
    const b = year(tangState(), fierce, (n) => !n.land!.korea);
    expect(b.log.at(-1)!.text).toContain('朝鮮半島が離反');
  });

  it('州が1つだけの国では反乱が起こらず、すぐ亡国にもならない', () => {
    const s = makeState({ year: 310, params: { ...P, popularity: 0 }, accession: { ...makeState().accession, dynastyId: 'cheng-han', year: 310 } });
    for (let seed = 1; seed < 100; seed++) {
      const n = structuredClone({ ...s, seed });
      advanceLand(n, data, fierce);
      expect(n.land).toEqual({ shu: { status: 'own' } });
      expect(n.ending).toBeUndefined();
    }
  });

  it('放っておくと、隣へ広がり、国を離れ、都まで広がると国が滅びる', () => {
    const land = (o: Land): Land => ({ ...landOf(tangState(), data), ...o });
    const weak = { ...P, military: 5, popularity: 5 };
    const old = tangState({ params: weak, land: land({ hebei: { status: 'revolt', since: 1 } }) });
    expect(year(old, calm, (n) => !n.land!.hebei).log.at(-1)!.text).toContain('河北が国を離れた');
    year(old, calm, (n) => Object.values(n.land!).filter((x) => x.status === 'revolt').length === 2);
    const cap = capitalProvince(old, data)!;
    const fall = year({ ...old, land: land({ [cap]: { status: 'revolt', since: 1 } }) }, calm, (n) => n.ending !== undefined);
    expect(fall.ending!.kind).toBe('fall');
    // 都の反乱も、始まってすぐには国を滅ぼさない
    for (let seed = 1; seed < 100; seed++) {
      const n = structuredClone({ ...old, seed, land: land({ [cap]: { status: 'revolt' as const, since: 4 } }) });
      advanceLand(n, data, calm);
      expect(n.ending).toBeUndefined();
    }
  });

  it('兵で鎮める・なだめる', () => {
    const s = tangState({ land: { ...landOf(tangState(), data), hebei: { status: 'revolt', since: 4 } } });
    expect(landOptions(s, data, 'hebei').map((o) => o.action)).toEqual(['suppress', 'appease']);
    const results = Array.from({ length: 40 }, (_, i) => applyLandAction({ ...s, rngState: i * 99991 }, data, 'hebei', 'suppress'));
    expect(new Set(results.map((n) => n.land!.hebei.status))).toEqual(new Set(['own', 'revolt']));
    expect(results[0].params).toMatchObject({ treasury: 54, military: 56 });
    expect(applyLandAction(s, data, 'hebei', 'appease').params).toMatchObject({ treasury: 48, popularity: 63 });
  });

  it('「次へ」の早送りは、新しい反乱で止まる', () => {
    let stopped = 0;
    for (let seed = 1; seed < 60; seed++) {
      const g = newGame(quiet, seed, { dynastyId: 'rome' });
      const n = fastForward(g, quiet, 50);
      if (!n.ending && n.reignYear < 51) {
        stopped++;
        expect(Object.values(n.land!).some((x) => x.status === 'revolt')).toBe(true);
      }
    }
    expect(stopped).toBeGreaterThan(5);
  });
});

describe('属国と施策', () => {
  it('属国は併合するか、自治を許せる', () => {
    const s = tangState();
    expect(landOptions(s, data, 'korea').map((o) => o.action)).toEqual(['annex', 'release']);
    const results = Array.from({ length: 40 }, (_, i) => applyLandAction({ ...s, rngState: i * 99991 }, data, 'korea', 'annex'));
    expect(new Set(results.map((n) => n.land!.korea?.status))).toEqual(new Set(['own', undefined]));
    expect(applyLandAction(s, data, 'korea', 'release').land!.korea).toBeUndefined();
  });

  it('施策で属領が増減すると地図も変わる。植民地の施策は地図に出ない', () => {
    const n = tangState();
    expect(syncPolicyLand(n, data, 1, 'vassal')).toHaveLength(1);
    expect(Object.keys(n.land!)).toHaveLength(Object.keys(landOf(tangState(), data)).length + 1);
    expect(syncPolicyLand(n, data, -1)).toHaveLength(1);
    expect(syncPolicyLand(n, data, 1, undefined)).toEqual([]);
    const policy = data.policies.find((p) => p.id === 'hold-vassal')!;
    const sure: GameData = { ...data, policies: [{ ...policy, chance: undefined }] };
    const after = applyPolicy(tangState(), sure, 'hold-vassal');
    expect(after.holdings).toBe(1);
    expect(after.log.at(-1)!.text).toMatch(/（.+が属国になった）$/);
  });
});

describe('ほかとのつながり', () => {
  it('領土データのない王朝では何も起こらない', () => {
    const none: GameData = { ...data, territories: {} };
    const n = tangState();
    advanceLand(n, none, early);
    expect(n.land).toBeUndefined();
    expect(landOptions(n, none, 'kanchu')).toEqual([]);
    expect(landSummary(n, none)).toBeUndefined();
  });

  it('領土のない古いセーブは、即位した年の領土から続く', () => {
    const s = tangState({ year: 730, reignYear: 31 });
    expect(s.land).toBeUndefined();
    const n = advanceYear(s, quiet);
    if (!n.ending) expect(n.land!.kanchu).toBeDefined();
    expect(landOf(s, data).kanchu.status).toBe('own');
  });

  it('同じ状態からは、いつも同じ1年になる', () => {
    const s = tangState({ campaign: { target: 'manchuria', wins: 0, losses: 0 } });
    expect(advanceYear(s, data)).toEqual(advanceYear(s, data));
  });

  it('出来事に答えるまでは命令できない', () => {
    expect(() => applyLandAction(tangState({ pending: ['x'] }), data, 'manchuria', 'campaign')).toThrow();
  });

  it('結果のまとめは、格の変化と、得た州・失った州を示す', () => {
    const land = landOf(tangState(), data);
    delete land.korea;
    const sum = landSummary(tangState({ land: { ...land, manchuria: { status: 'own' } } }), data)!;
    expect(sum).toMatchObject({ gained: ['満洲'], lost: ['朝鮮半島'], startRank: '覇権国' });
  });
});
