import { describe, expect, it } from 'vitest';
import { applyChoice, eligibleEvents, selectEvents } from '../../src/engine/events';
import { createRng } from '../../src/engine/rng';
import type { GameEvent, Land, WorldState } from '../../src/engine/types';
import { makeDynasty, makeEvent, makePeriod, makeState } from '../helpers';

const d = makeDynasty();
const p = makePeriod({ tags: ['chaos'] });
const ids = (l: { id: string }[]) => l.map((e) => e.id);

describe('eligibleEvents', () => {
  it('filters by region and dynasty', () => {
    const pool = [
      makeEvent({ id: 'ok' }),
      makeEvent({ id: 'west', regions: ['west'] }),
      makeEvent({ id: 'china', regions: ['china'] }),
      makeEvent({ id: 'dyn', dynasties: ['song'] }),
      makeEvent({ id: 'dyn2', dynasties: ['tang'] }),
    ];
    expect(ids(eligibleEvents(makeState(), pool, d, p))).toEqual(['ok', 'china', 'dyn2']);
  });
  it('notDynasties の国には出さず、minYear〜maxYear の外の年にも出さない', () => {
    const pool = [
      makeEvent({ id: 'not', notDynasties: ['tang'] }),
      makeEvent({ id: 'notOther', notDynasties: ['song'] }),
      makeEvent({ id: 'from', minYear: 700 }),
      makeEvent({ id: 'fromLater', minYear: 701 }),
      makeEvent({ id: 'to', maxYear: 700 }),
      makeEvent({ id: 'toEarlier', maxYear: 699 }),
    ];
    expect(ids(eligibleEvents(makeState({ year: 700 }), pool, d, p))).toEqual(['notOther', 'from', 'to']);
  });
  it('filters by period tags', () => {
    const pool = [makeEvent({ id: 'a', periodTags: ['chaos', 'x'] }), makeEvent({ id: 'b', periodTags: ['late'] })];
    expect(ids(eligibleEvents(makeState(), pool, d, p))).toEqual(['a']);
  });
  it('filters by param range and flags', () => {
    const s = makeState({ flags: ['regent'] });
    const pool = [
      makeEvent({ id: 'low', when: { params: { court: [0, 30] } } }),
      makeEvent({ id: 'edge', when: { params: { court: [50, 50] } } }),
      makeEvent({ id: 'needs', when: { flags: ['regent'] } }),
      makeEvent({ id: 'needsMissing', when: { flags: ['regent', 'x'] } }),
      makeEvent({ id: 'not', when: { notFlags: ['regent'] } }),
      makeEvent({ id: 'notOk', when: { notFlags: ['zzz'] } }),
      makeEvent({ id: 'reign', when: { minReignYear: 2 } }),
      makeEvent({ id: 'age', when: { minAge: 31 } }),
      makeEvent({ id: 'age2', when: { maxAge: 29 } }),
      makeEvent({ id: 'age3', when: { minAge: 30, maxAge: 30 } }),
    ];
    expect(ids(eligibleEvents(s, pool, d, p))).toEqual(['edge', 'needs', 'notOk', 'age3']);
  });
  it('events whose text uses {era} need an era name', () => {
    const pool = [makeEvent({ id: 'era', text: '{era}の年号' }), makeEvent({ id: 'plain' })];
    expect(ids(eligibleEvents(makeState(), pool, d, p))).toEqual(['plain']);
    expect(ids(eligibleEvents(makeState({ eraName: '開元' }), pool, d, p))).toEqual(['era', 'plain']);
  });
  it('no repeat unless repeatable; not already pending', () => {
    const s = makeState({ usedEvents: ['a', 'b'], pending: ['c'] });
    const pool = [
      makeEvent({ id: 'a' }),
      makeEvent({ id: 'b', repeatable: true }),
      makeEvent({ id: 'c', repeatable: true }),
      makeEvent({ id: 'd' }),
    ];
    expect(ids(eligibleEvents(s, pool, d, p))).toEqual(['b', 'd']);
  });
});

describe('selectEvents', () => {
  const pool = [makeEvent({ id: 'a' }), makeEvent({ id: 'b' }), makeEvent({ id: 'c' })];
  it('0 to 2 events, all counts occur, never duplicates', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 1000; seed++) {
      const r = selectEvents(makeState(), pool, d, p, createRng(seed));
      expect(r.length).toBeLessThanOrEqual(2);
      expect(new Set(ids(r)).size).toBe(r.length);
      seen.add(r.length);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
  it('count shares: about 15% none, 55% one, 30% two', () => {
    const n = [0, 0, 0];
    for (let seed = 1; seed <= 4000; seed++) n[selectEvents(makeState(), pool, d, p, createRng(seed)).length]++;
    expect(n[0] / 4000).toBeCloseTo(0.15, 1);
    expect(n[1] / 4000).toBeCloseTo(0.55, 1);
    expect(n[2] / 4000).toBeCloseTo(0.3, 1);
  });
  it('returns what exists when fewer eligible; empty when none', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(selectEvents(makeState(), [pool[0]], d, p, createRng(seed)).length).toBeLessThanOrEqual(1);
      expect(selectEvents(makeState(), [], d, p, createRng(seed))).toEqual([]);
    }
  });
  it('skips zero-weight events (riskKey with zero base)', () => {
    const p0 = makePeriod({ annual: { assassination: 0, deposition: 0, war: 0, rebellion: 0, plague: 0, famine: 0 } });
    const z = [makeEvent({ id: 'z', riskKey: 'war' })];
    for (let seed = 1; seed <= 100; seed++) expect(selectEvents(makeState(), z, d, p0, createRng(seed))).toEqual([]);
  });
  it('risk weight scales with annual and riskMult', () => {
    const pw = makePeriod({ annual: { assassination: 0.001, deposition: 0, war: 0.1, rebellion: 0, plague: 0, famine: 0 } });
    const evs = [makeEvent({ id: 'war', riskKey: 'war' }), makeEvent({ id: 'ass', riskKey: 'assassination' })];
    let war = 0;
    let ass = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const r = selectEvents(makeState(), evs, d, pw, createRng(seed));
      if (r.length !== 1) continue;
      if (r[0].id === 'war') war++;
      else ass++;
    }
    expect(war).toBeGreaterThan(ass * 5);
  });
});

describe('applyChoice', () => {
  const ev = (effect: object, extra = {}) =>
    makeEvent({ id: 'e', choices: [{ id: 'a', label: 'A', result: '{name}は…', effect }], ...extra });

  it('clamps params', () => {
    const s = makeState({ params: { treasury: 5, military: 95, popularity: 50, court: 50, health: 50, heir: 50 } });
    const r = applyChoice(s, ev({ params: { military: 20, treasury: -20 } }), 'a');
    expect(r.params.military).toBe(100);
    expect(r.params.treasury).toBe(0);
  });
  it('records hidden, flags, risks, log, used', () => {
    const s = makeState({ flags: ['x', 'y'], pending: ['e', 'f'], reignYear: 3, year: 703, hidden: { deeds: { martial: 1, civil: 0, reform: 0, diplomacy: 0, building: 0 }, tyranny: 95, misrule: 2 } });
    const r = applyChoice(
      s,
      ev({ deeds: { martial: 2 }, tyranny: 10, misrule: -5, risk: [{ key: 'war', mult: 2, years: 4 }], setFlags: ['y', 'z'], clearFlags: ['x'] }),
      'a',
    );
    expect(r.hidden.deeds.martial).toBe(3);
    expect(r.hidden.tyranny).toBe(105); // 暴虐・失政は上限なし（長い治世の判定で使う）
    expect(r.hidden.misrule).toBe(0);
    expect(r.risks).toEqual([{ key: 'war', mult: 2, untilReignYear: 7 }]);
    expect(r.flags).toEqual(['y', 'z']);
    expect(r.usedEvents).toEqual(['e']);
    expect(r.pending).toEqual(['f']);
    expect(r.log).toEqual([{ reignYear: 3, year: 703, text: '{name}は…', kind: 'event' }]);
    expect(r.ending).toBeUndefined();
  });
  it('sets ending', () => {
    const s = makeState({ year: 710, age: 41 });
    const r = applyChoice(s, ev({ ending: 'battle' }), 'a');
    expect(r.ending).toEqual({ kind: 'battle', year: 710, age: 41, text: '{name}は…' });
  });
  it('does not duplicate usedEvents', () => {
    const r = applyChoice(makeState({ usedEvents: ['e'] }), ev({}, { repeatable: true }), 'a');
    expect(r.usedEvents).toEqual(['e']);
  });
  it('throws on unknown choice', () => {
    expect(() => applyChoice(makeState(), ev({}), 'nope')).toThrow();
  });
  it('is pure', () => {
    const s = makeState({ flags: ['x'], pending: ['e'] });
    const snap = JSON.stringify(s);
    applyChoice(s, ev({ params: { court: 10 }, setFlags: ['q'], tyranny: 3, risk: [{ key: 'war', mult: 2, years: 1 }] }), 'a');
    expect(JSON.stringify(s)).toBe(snap);
  });
});

describe('海の向こうの条件と効果', () => {
  const world = (o: Partial<WorldState> = {}): WorldState => ({
    routes: [], rule: 'normal', unrest: 30, victims: 2, owners: {},
    held: { mexico: { level: 'colony' }, cuba: { level: 'colony' }, canada: { level: 'colony', self: true }, goldcoast: { level: 'post' } },
    ...o,
  });
  const sea = (o: Partial<WorldState> = {}) => makeState({ world: world(o) });
  type WorldWhen = NonNullable<NonNullable<GameEvent['when']>['world']>;
  const passes = (when: WorldWhen, s = sea()): boolean => eligibleEvents(s, [makeEvent({ when: { world: when } })], d, p).length > 0;

  it('世界地図が開いていない君主には、条件が空でも出さない', () => {
    expect(passes({}, makeState())).toBe(false);
    expect(passes({ colonies: [0, 9] }, makeState())).toBe(false);
    expect(passes({}, sea({ held: {} }))).toBe(true);
  });

  it('植民地の数・商館の数・不満の範囲で絞る（端を含む）', () => {
    expect([[3, 9], [0, 3], [4, 9], [0, 2]].map((r) => passes({ colonies: r as [number, number] }))).toEqual([true, true, false, false]);
    expect([[1, 1], [2, 9], [0, 0]].map((r) => passes({ posts: r as [number, number] }))).toEqual([true, false, false]);
    expect([[30, 100], [0, 30], [31, 100], [0, 29]].map((r) => passes({ unrest: r as [number, number] }))).toEqual([true, true, false, false]);
  });

  it('holds はどれか1つを持っていれば、colonyIn は直接治める植民地がどれか1つあれば出る', () => {
    expect(passes({ holds: ['java', 'goldcoast'] })).toBe(true);
    expect(passes({ holds: ['canada'] })).toBe(true);
    expect(passes({ holds: ['java'] })).toBe(false);
    expect(passes({ colonyIn: ['java', 'cuba'] })).toBe(true);
    expect(passes({ colonyIn: ['goldcoast'] })).toBe(false); // 商館だけ
    expect(passes({ colonyIn: ['canada'] })).toBe(false); // 自治を認めた植民地
  });

  it('unopened は、どの地域にもまだ自分の船が着いていないときだけ出る', () => {
    expect(passes({ unopened: ['hispaniola', 'cuba'] }, sea({ routes: ['canary'] }))).toBe(true);
    expect(passes({ unopened: ['hispaniola', 'cuba'] }, sea({ routes: ['canary', 'cuba'] }))).toBe(false);
  });

  it('選択肢で航路が開く。もう開いていれば増えない', () => {
    const open = (routes: string[]) =>
      applyChoice(sea({ routes }), makeEvent({ id: 'e', choices: [{ id: 'a', label: 'A', result: 'r', effect: { world: { routes: ['hispaniola'] } } }] }), 'a').world!.routes;
    expect(open(['canary'])).toEqual(['canary', 'hispaniola']);
    expect(open(['hispaniola'])).toEqual(['hispaniola']);
  });

  it('選択肢が植民地の不満と現地の犠牲を動かし、不満は0〜100、犠牲は0以上に収まる', () => {
    const go = (effect: object, s = sea()) =>
      applyChoice(s, makeEvent({ id: 'e', choices: [{ id: 'a', label: 'A', result: 'r', effect }] }), 'a').world;
    expect(go({ world: { unrest: 12, victims: 4 } })).toMatchObject({ unrest: 42, victims: 6 });
    expect(go({ world: { unrest: -40, victims: -5 } })).toMatchObject({ unrest: 0, victims: 0 });
    expect(go({ world: { unrest: 90 } })).toMatchObject({ unrest: 100, victims: 2 });
    expect(go({ world: { unrest: 5 } }, makeState())).toBeUndefined();
  });
});

describe('本国の領土の条件と効果', () => {
  const land = (o: Land = {}): Land => ({ holl: { status: 'own' }, brab: { status: 'own' }, flan: { status: 'own' }, luxe: { status: 'vassal' }, ...o });
  const ev = makeEvent({ id: 'e', when: { land: { own: ['brab', 'flan'] } }, choices: [{ id: 'a', label: 'A', result: 'r', effect: { land: { lose: ['brab', 'flan'] } } }] });
  const passes = (l?: Land): boolean => eligibleEvents(makeState({ land: l }), [ev], d, p).length > 0;

  it('書かれた州を全部直轄しているときだけ出る', () => {
    expect(passes(land())).toBe(true);
    expect(passes(land({ brab: { status: 'vassal' } }))).toBe(false);
    expect(passes(land({ brab: { status: 'revolt', since: 1 } }))).toBe(false);
    expect(passes({ holl: { status: 'own' } })).toBe(false);
    expect(passes(undefined)).toBe(false);
  });

  it('州を手放すと地図から消え、その年に変わった州になる', () => {
    const n = applyChoice(makeState({ land: land() }), ev, 'a');
    expect(Object.keys(n.land!)).toEqual(['holl', 'luxe']);
    expect(n.landChanged).toEqual(['brab', 'flan']);
  });
});
