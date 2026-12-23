import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import {
  applyWorldAction, openWorld, overseasScore, setWorldRule, worldOf, worldOptions, worldStatus, worldTotals,
  type WorldAction,
} from '../../src/engine/world';
import type { GameState, Holding, PowerId, WorldState } from '../../src/engine/types';
import { makeState } from '../helpers';

const real = loadGameData();
const france = real.dynasties.find((d) => d.id === 'france')!;
// 国ごとの違いだけを見たいので、どの国もフランスを写した仮の王朝で試す
const POWERS: PowerId[] = ['spain', 'portugal', 'netherlands', 'england', 'france'];
const data: GameData = { ...real, dynasties: [...real.dynasties, ...POWERS.map((power) => ({ ...france, id: `sea-${power}`, power }))] };
const P = { treasury: 60, military: 60, popularity: 60, court: 50, health: 60, heir: 50 };

const sea = (power: PowerId, year: number, o: Partial<GameState> = {}): GameState =>
  makeState({ year, params: { ...P }, accession: { ...makeState().accession, dynastyId: `sea-${power}`, periodId: 'bourbon', year }, ...o });
const world = (o: Partial<WorldState> = {}): WorldState => ({ routes: [], held: {}, rule: 'normal', unrest: 20, victims: 0, owners: {}, ...o });
const actions = (s: GameState, region: string): WorldAction[] => worldOptions(s, data, region).map((o) => o.action);
const option = (s: GameState, region: string, action: WorldAction) => worldOptions(s, data, region).find((o) => o.action === action);
// 条件に合う結果が出る乱数の状態を探す
function luck(s: GameState, region: string, action: WorldAction, ok: (n: GameState) => boolean): GameState {
  for (let rngState = 1; rngState < 300; rngState++) {
    const n = applyWorldAction({ ...s, rngState }, data, region, action);
    if (ok(n)) return n;
  }
  throw new Error('no luck');
}

describe('世界地図が開くとき', () => {
  it('国ごとに、船団を出せる年と、自動で開く年が違う', () => {
    expect([1499, 1500, 1599, 1600].map((y) => worldStatus(sea('england', y), data))).toEqual(['none', 'closed', 'closed', 'open']);
    expect([1399, 1400, 1415].map((y) => worldStatus(sea('portugal', y), data))).toEqual(['none', 'closed', 'open']);
    expect(worldStatus(makeState(), data)).toBe('none'); // 唐
    expect(worldStatus(sea('france', 1700), { ...data, world: undefined })).toBe('none');
  });

  it('船団を整えて開く。国庫が減り、行ったことのある海だけに航路がある', () => {
    const s = sea('england', 1550);
    const n = openWorld(s, data);
    expect(worldStatus(n, data)).toBe('open');
    expect(n.params.treasury).toBe(52);
    expect(n.world).toMatchObject({ held: {}, routes: ['newfoundland'], rule: 'normal' });
    expect(n.log.at(-1)!.text).toContain('外洋');
    expect(s.world).toBeUndefined();
    expect(() => openWorld(n, data)).toThrow();
    expect(() => openWorld({ ...s, params: { ...P, treasury: 7 } }, data)).toThrow('お金が足りません');
    expect(() => openWorld(sea('england', 1499), data)).toThrow();
  });

  it('世界のない古いセーブは、即位した年の史実の状態から始まる', () => {
    const w = worldOf(sea('france', 1700), data)!;
    expect(Object.keys(w.held).sort()).toEqual([
      'antilles', 'bengal', 'canada', 'coromandel', 'guiana', 'hispaniola', 'louisiana', 'malabar', 'newfoundland', 'senegal',
    ]);
    // 開く前に即位した君主は、自分で広げる
    const older = sea('france', 1610);
    older.accession.year = 1590;
    const start = worldOf(older, data)!;
    expect(start.held).toEqual({});
    expect(start.routes).toEqual(expect.arrayContaining(['newfoundland', 'canada', 'virginia', 'florida', 'brazil_s']));
    expect(start.routes).not.toContain('louisiana');
    expect(worldOf(sea('england', 1550), data)).toBeUndefined();
  });
});

describe('探検', () => {
  it('航路のある海のとなりにだけ、船団を1つ出せる', () => {
    const s = sea('portugal', 1415);
    expect(actions(s, 'azores')).toEqual(['explore']);
    expect(option(s, 'azores', 'explore')!.reason).toBeUndefined();
    expect(option(s, 'goldcoast', 'explore')!.reason).toBe('となりの海まで航路がありません');
    const n = applyWorldAction(s, data, 'azores', 'explore');
    expect(n.world!.fleet).toEqual({ target: 'azores', goal: 'explore', wins: 0, losses: 0 });
    expect(n.params.treasury).toBe(54);
    expect(actions(n, 'azores')).toEqual(['recall']);
    expect(option({ ...n, year: 1419 }, 'senegal', 'explore')!.reason).toBe('船団はアゾレスとマデイラへ向かっています');
    expect(() => applyWorldAction(n, data, 'senegal', 'explore')).toThrow();
    const after = sea('portugal', 1450, { world: world({ routes: ['canary', 'senegal'] }) });
    expect(option(after, 'goldcoast', 'explore')!.reason).toBeUndefined();
  });

  it('船が初めて着いてから100年たった海は、どの国も行き来できる', () => {
    expect(actions(sea('france', 1599, { world: world() }), 'brazil_ne')).toEqual(['explore']);
    expect(actions(sea('france', 1600), 'brazil_ne')).not.toContain('explore');
  });

  it('呼び戻すと、船団はなくなる', () => {
    const n = applyWorldAction(applyWorldAction(sea('portugal', 1415), data, 'azores', 'explore'), data, 'azores', 'recall');
    expect(n.world!.fleet).toBeUndefined();
    expect(n.hidden.misrule).toBeGreaterThan(0);
  });
});

describe('商館と植民地', () => {
  it('航路があれば、商館か植民地を選べる。商館からは植民地に進める', () => {
    const s = sea('netherlands', 1650);
    expect(actions(s, 'madagascar')).toEqual(['post', 'colony']);
    expect(actions(s, 'coromandel')).toEqual(['colony', 'leave']);
    expect(actions(s, 'java')).toEqual(['self', 'leave']);
    expect(option(s, 'madagascar', 'colony')!.detail).toContain('2勝');
    const n = applyWorldAction(s, data, 'madagascar', 'colony');
    expect(n.world!.fleet).toMatchObject({ target: 'madagascar', goal: 'colony' });
    expect(n.params).toMatchObject({ treasury: 48, military: 57 });
    expect(applyWorldAction(s, data, 'madagascar', 'post').params).toMatchObject({ treasury: 52, military: 60 });
  });

  it('無人の島は、戦わずに入植できる', () => {
    const o = option(sea('portugal', 1425, { world: world({ routes: ['azores'] }) }), 'azores', 'colony')!;
    expect(o.label).toContain('入植');
    expect(o.detail).not.toContain('勝つ見込み');
  });

  it('中国と日本には商館だけ。国を閉ざした日本には、許された国だけが行ける', () => {
    expect(actions(sea('england', 1700), 'macau')).toEqual(['post']);
    expect(option(sea('portugal', 1700), 'japan', 'post')!.reason).toBe('この国は、外国との行き来を閉ざしています');
    expect(option(sea('netherlands', 1700, { world: world() }), 'japan', 'post')!.reason).toBeUndefined();
  });

  it('ほかの国の植民地は、奪うしかない。同じ王をいただく国は攻められない', () => {
    const s = sea('netherlands', 1630);
    expect(actions(s, 'malacca')).toEqual(['attack']);
    expect(option(s, 'malacca', 'attack')!.label).toBe('ポルトガルから奪う');
    const n = applyWorldAction(s, data, 'malacca', 'attack');
    expect(n.world!.fleet).toMatchObject({ target: 'malacca', goal: 'attack' });
    expect(n.risks).toContainEqual({ key: 'war', mult: 1.4, untilReignYear: 4 });
    expect(option(sea('spain', 1600), 'brazil_ne', 'attack')!.reason).toBe('ポルトガルとは、同じ王をいただいています');
    expect(option(sea('spain', 1655), 'brazil_ne', 'attack')!.reason).toBeUndefined();
  });

  it('いくつもの国が並ぶ地域では、ほかの国がいても植民地を作れる', () => {
    expect(actions(sea('france', 1650, { world: world() }), 'malabar')).toEqual(['post', 'colony']);
  });

  it('独立した国には商館だけ', () => {
    expect(actions(sea('france', 1790), 'virginia')).toEqual(['post']);
  });

  it('お金が足りなければ理由つきで使えない', () => {
    const s = sea('netherlands', 1650, { params: { ...P, treasury: 9 } });
    expect(option(s, 'madagascar', 'post')!.reason).toBeUndefined();
    expect(option(s, 'madagascar', 'colony')!.reason).toBe('お金が足りません');
  });

  it('自治を認めると自治領になる。手放した植民地は独立する', () => {
    const s = sea('england', 1700);
    const self = applyWorldAction(s, data, 'virginia', 'self');
    expect(self.world!.held.virginia).toEqual({ level: 'colony', self: true });
    expect(actions(self, 'virginia')).toEqual(['leave']);
    const left = applyWorldAction(s, data, 'virginia', 'leave');
    expect(left.world!.held.virginia).toBeUndefined();
    expect(actions(left, 'virginia')).toEqual(['post']);
    // 商館は引き払うだけで、また置ける
    expect(actions(applyWorldAction(s, data, 'malabar', 'leave'), 'malabar')).toEqual(['post', 'colony']);
  });
});

describe('反乱と攻撃', () => {
  const inTrouble = (power: PowerId, year: number, region: string, trouble: Holding['trouble']): GameState => {
    const s = sea(power, year);
    const w = structuredClone(worldOf(s, data)!);
    w.held[region].trouble = trouble;
    return { ...s, world: w };
  };

  it('反乱は、兵を送る・要求をのむ・自治を認める・独立を認めるから選ぶ', () => {
    const s = inTrouble('spain', 1700, 'mexico', { kind: 'revolt', since: 1, strength: 3 });
    expect(actions(s, 'mexico')).toEqual(['suppress', 'concede', 'self', 'leave']);
    const won = luck(s, 'mexico', 'suppress', (n) => !n.world!.held.mexico.trouble);
    expect(won.params).toMatchObject({ treasury: 54, military: 56 });
    expect(won.hidden.tyranny).toBeGreaterThan(0);
    expect(won.world!.victims).toBeGreaterThan(0);
    expect(luck(s, 'mexico', 'suppress', (n) => !!n.world!.held.mexico.trouble).hidden.tyranny).toBeGreaterThan(0);
    const calm = luck(s, 'mexico', 'concede', (n) => !n.world!.held.mexico.trouble);
    expect(calm.world!.unrest).toBeLessThan(20);
    expect(calm.hidden.tyranny).toBe(0);
    expect(applyWorldAction(s, data, 'mexico', 'self').world!.held.mexico).toEqual({ level: 'colony', self: true });
    expect(applyWorldAction(s, data, 'mexico', 'leave').world!.owners.mexico).toEqual({ since: 1700, free: true });
  });

  it('攻められたら、援軍を送るか、譲って和を結ぶ', () => {
    const s = inTrouble('portugal', 1641, 'mozambique', { kind: 'siege', since: 1, strength: 2, by: 'netherlands' });
    expect(actions(s, 'mozambique')).toEqual(['relief', 'cede']);
    expect(luck(s, 'mozambique', 'relief', (n) => !n.world!.held.mozambique.trouble).hidden.deeds.martial).toBeGreaterThan(0);
    const ceded = applyWorldAction(s, data, 'mozambique', 'cede');
    expect(ceded.world!.held.mozambique).toBeUndefined();
    expect(ceded.world!.owners.mozambique).toEqual({ since: 1641, power: 'netherlands' });
    expect(option(ceded, 'mozambique', 'attack')!.label).toBe('オランダから奪う');
  });

  it('商館だけの地域を譲っても、その地域が相手の植民地になったりはしない', () => {
    const post: Holding = { level: 'post', trouble: { kind: 'siege', since: 1, strength: 2, by: 'netherlands' } };
    const ceded = applyWorldAction(sea('portugal', 1600, { world: world({ routes: ['japan'], held: { japan: post } }) }), data, 'japan', 'cede');
    expect(ceded.world!.held.japan).toBeUndefined();
    expect(ceded.world!.owners.japan).toBeUndefined();
    expect(actions(ceded, 'japan')).toEqual(['post']);
  });

  it('ブリテンの国どうしが1つになった年から、イングランドはイギリスと呼ぶ', () => {
    const label = (year: number): string => option(sea('france', year), 'virginia', 'attack')!.label;
    expect(label(1706)).toBe('イングランドから奪う');
    expect(label(1707)).toBe('イギリスから奪う');
  });

  it('決めていない出来事がある間は、命令できない', () => {
    expect(() => applyWorldAction(sea('france', 1700, { pending: ['x'] }), data, 'canada', 'leave')).toThrow();
  });
});

describe('治め方と守れる数', () => {
  const w = (held: WorldState['held'], o: Partial<WorldState> = {}) => world({ held, ...o });
  const colony: Holding = { level: 'colony' };
  const post: Holding = { level: 'post' };

  it('植民地は1、商館と自治領は半分に数える。守れる数は軍事力で決まる', () => {
    const s = sea('england', 1700, { world: w({ virginia: colony, hudson: { ...colony, self: true }, malabar: post }) });
    expect(worldTotals(s, data)).toMatchObject({ colonies: 2, posts: 1, load: 2, guard: 11, over: 0 });
    expect(worldTotals({ ...s, params: { ...P, military: 20 } }, data).guard).toBe(6);
    expect(worldTotals({ ...s, flags: ['shipyard'] }, data).guard).toBe(13);
  });

  it('しぼり取ると収入が増え、ゆるめると減る。反乱の地域からは入らない', () => {
    const rich = { mexico: colony, peru: colony, cuba: colony, granada: colony };
    const income = (o: Partial<WorldState>, held = rich as WorldState['held']) => worldTotals(sea('spain', 1600, { world: w(held, o) }), data).income;
    expect(income({ rule: 'squeeze' })).toBeGreaterThan(income({}));
    expect(income({ rule: 'loose' })).toBeLessThan(income({}));
    expect(income({}, { ...rich, mexico: { ...colony, trouble: { kind: 'revolt', since: 1, strength: 3 } } })).toBeLessThan(income({}));
  });

  it('すでに広い国でも、実りのある地域を足せば年の収入が増える', () => {
    const s = sea('spain', 1600);
    const held = { ...worldOf(s, data)!.held, java: colony, sumatra: colony, ceylon: colony };
    expect(worldTotals({ ...s, world: w(held) }, data).income).toBeGreaterThan(worldTotals(s, data).income);
  });

  it('大きな海外をしぼり取ると、国庫への入りが目に見えて増える', () => {
    const s = sea('spain', 1600);
    const income = (rule: WorldState['rule']) => worldTotals({ ...s, world: w(worldOf(s, data)!.held, { rule }) }, data).income;
    expect(income('normal')).toBeGreaterThan(0);
    expect(income('squeeze') - income('normal')).toBeGreaterThanOrEqual(5);
  });

  it('会社があると商館の収入が増える', () => {
    const s = sea('netherlands', 1700, { world: w({ malabar: post, bengal: post, macau: post, coromandel: post, java: post, moluccas: post }) });
    expect(worldTotals({ ...s, flags: ['company'] }, data).income).toBeGreaterThan(worldTotals(s, data).income);
  });

  it('治め方を変えると記録に残る。同じ年に何度変えても1行', () => {
    const s = sea('spain', 1600);
    const n = setWorldRule(setWorldRule(s, data, 'squeeze'), data, 'loose');
    expect(n.world!.rule).toBe('loose');
    expect(n.log.filter((l) => l.text.includes('治め方'))).toHaveLength(1);
    expect(setWorldRule(n, data, 'loose')).toBe(n);
  });

  it('海外の広さは国の格に足される', () => {
    expect(overseasScore(sea('spain', 1600), data)).toBeGreaterThan(overseasScore(sea('france', 1700), data));
    expect(overseasScore(sea('england', 1550), data)).toBe(0);
    expect(overseasScore(makeState(), data)).toBe(0);
  });
});
