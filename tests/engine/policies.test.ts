import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { applyPolicy, availablePolicies, warChance, type Policy } from '../../src/engine/policies';
import { restoreRng } from '../../src/engine/rng';
import { makeState } from '../helpers';

const real = loadGameData();

function pol(overrides: Partial<Policy> = {}): Policy {
  return {
    id: 'p1',
    category: 'domestic',
    label: '税を軽くする',
    description: '民心 +10',
    cost: 10,
    cooldown: 3,
    success: { text: '民は喜んだ。', effect: { params: { popularity: 10 } } },
    ...overrides,
  };
}
const withPolicies = (ps: Policy[]): GameData => ({ ...real, policies: ps });
const ids = (s: ReturnType<typeof makeState>, d: GameData): string[] =>
  availablePolicies(s, d).map((x) => x.policy.id);

// 最初の next() が条件を満たす rngState を探す
function stateWhere(pred: (roll: number) => boolean): number {
  for (let st = 1; st < 10000; st++) if (pred(restoreRng(st).next())) return st;
  throw new Error('not found');
}

describe('warChance', () => {
  it('is 0.1 + 0.8 × military/100', () => {
    expect(warChance(makeState({ params: { ...makeState().params, military: 0 } }))).toBeCloseTo(0.1);
    expect(warChance(makeState({ params: { ...makeState().params, military: 50 } }))).toBeCloseTo(0.5);
    expect(warChance(makeState({ params: { ...makeState().params, military: 100 } }))).toBeCloseTo(0.9);
  });
  it('stays within 0.1..0.9', () => {
    expect(warChance(makeState({ params: { ...makeState().params, military: 150 } }))).toBeCloseTo(0.9);
    expect(warChance(makeState({ params: { ...makeState().params, military: -20 } }))).toBeCloseTo(0.1);
  });
});

describe('availablePolicies', () => {
  // makeState は唐 700 年（early 期間）
  it('filters by region, dynasty, period tag and year', () => {
    const d = withPolicies([
      pol({ id: 'any' }),
      pol({ id: 'china', regions: ['china'] }),
      pol({ id: 'west', regions: ['west'] }),
      pol({ id: 'tang', dynasties: ['tang'] }),
      pol({ id: 'song', dynasties: ['song'] }),
      pol({ id: 'early', periodTags: ['early'] }),
      pol({ id: 'late', periodTags: ['late'] }),
      pol({ id: 'after650', minYear: 650 }),
      pol({ id: 'after750', minYear: 750 }),
      pol({ id: 'before750', maxYear: 750 }),
      pol({ id: 'before650', maxYear: 650 }),
    ]);
    expect(ids(makeState(), d)).toEqual(['any', 'china', 'tang', 'early', 'after650', 'before750']);
  });

  it('filters by when (params, reign year, flags)', () => {
    const d = withPolicies([
      pol({ id: 'lowcourt', when: { params: { court: [0, 30] } } }),
      pol({ id: 'midcourt', when: { params: { court: [30, 70] } } }),
      pol({ id: 'reign5', when: { minReignYear: 5 } }),
      pol({ id: 'flag', when: { flags: ['x'] } }),
      pol({ id: 'noflag', when: { notFlags: ['x'] } }),
    ]);
    expect(ids(makeState(), d)).toEqual(['midcourt', 'noflag']);
    expect(ids(makeState({ reignYear: 5, flags: ['x'] }), d)).toEqual(['midcourt', 'reign5', 'flag']);
  });

  it('hides policies that give up holdings the ruler does not have', () => {
    const d = withPolicies([pol({ id: 'release', success: { text: 'r', effect: { holdings: -1 } } })]);
    const s = makeState();
    delete s.holdings;
    expect(ids(s, d)).toEqual([]);
    expect(ids(makeState({ holdings: 0 }), d)).toEqual([]);
    expect(ids(makeState({ holdings: 1 }), d)).toEqual(['release']);
  });

  it('marks usable when affordable and not cooling down', () => {
    const r = availablePolicies(makeState(), withPolicies([pol()]));
    expect(r).toEqual([{ policy: pol(), usable: true }]);
  });

  it('says お金が足りません when treasury < cost', () => {
    const s = makeState({ params: { ...makeState().params, treasury: 9 } });
    const [r] = availablePolicies(s, withPolicies([pol({ cost: 10 })]));
    expect(r.usable).toBe(false);
    expect(r.reason).toBe('お金が足りません');
    const s2 = makeState({ params: { ...makeState().params, treasury: 10 } });
    expect(availablePolicies(s2, withPolicies([pol({ cost: 10 })]))[0].usable).toBe(true);
  });

  it('says あと N 年は使えません while cooling down', () => {
    const d = withPolicies([pol()]);
    const s = makeState({ reignYear: 4, policyCooldowns: { p1: 5 } });
    expect(availablePolicies(s, d)[0]).toMatchObject({ usable: false, reason: 'あと 2 年は使えません' });
    const s2 = makeState({ reignYear: 5, policyCooldowns: { p1: 5 } });
    expect(availablePolicies(s2, d)[0].reason).toBe('あと 1 年は使えません');
    const s3 = makeState({ reignYear: 6, policyCooldowns: { p1: 5 } });
    expect(availablePolicies(s3, d)[0].usable).toBe(true);
  });

  it('works with old saves without policyCooldowns', () => {
    const s = makeState();
    delete s.policyCooldowns;
    expect(availablePolicies(s, withPolicies([pol()]))[0].usable).toBe(true);
  });
});

describe('applyPolicy', () => {
  it('pays the cost, applies the effect, logs and sets the cooldown, without mutating input', () => {
    const s = makeState({ reignYear: 3, year: 702 });
    const before = structuredClone(s);
    const n = applyPolicy(s, withPolicies([pol()]), 'p1');
    expect(s).toEqual(before);
    expect(n.params.treasury).toBe(40);
    expect(n.params.popularity).toBe(60);
    expect(n.log.at(-1)).toEqual({ reignYear: 3, year: 702, kind: 'event', text: '税を軽くする：民は喜んだ。' });
    // 3 年のクールダウン：3・4・5 年目は使えず、6 年目から使える
    expect(n.policyCooldowns).toEqual({ p1: 5 });
    expect(availablePolicies(n, withPolicies([pol()]))[0].reason).toBe('あと 3 年は使えません');
    // 判定のない施策は乱数を進めない
    expect(n.rngState).toBe(s.rngState);
  });

  it('applies deeds, tyranny, misrule, risks and flags like events', () => {
    const p = pol({
      success: {
        text: 'r',
        effect: {
          deeds: { martial: 5 },
          tyranny: 7,
          misrule: 4,
          risk: [{ key: 'war', mult: 0.5, years: 4 }],
          setFlags: ['f'],
        },
      },
    });
    const n = applyPolicy(makeState({ reignYear: 2 }), withPolicies([p]), 'p1');
    expect(n.hidden.deeds.martial).toBe(5);
    expect(n.hidden.tyranny).toBe(7);
    expect(n.hidden.misrule).toBe(4);
    expect(n.risks).toEqual([{ key: 'war', mult: 0.5, untilReignYear: 6 }]);
    expect(n.flags).toContain('f');
  });

  it('clamps params to 0..100 after paying the cost', () => {
    const s = makeState({ params: { ...makeState().params, treasury: 12, popularity: 95 } });
    const p = pol({ cost: 10, success: { text: 'r', effect: { params: { treasury: -20, popularity: 20 } } } });
    const n = applyPolicy(s, withPolicies([p]), 'p1');
    expect(n.params.treasury).toBe(0);
    expect(n.params.popularity).toBe(100);
  });

  it('changes holdings (old saves count as 0)', () => {
    const up = pol({ success: { text: 'r', effect: { holdings: 1 } } });
    const down = pol({ id: 'p2', success: { text: 'r', effect: { holdings: -1 } } });
    const d = withPolicies([up, down]);
    const s = makeState();
    delete s.holdings;
    expect(applyPolicy(s, d, 'p1').holdings).toBe(1);
    // 属領がないのに手放す施策は出ない
    expect(() => applyPolicy(s, d, 'p2')).toThrow();
    expect(applyPolicy(makeState({ holdings: 3 }), d, 'p2').holdings).toBe(2);
  });

  it('rolls success/failure from rngState and stores the advanced state', () => {
    const p = pol({
      chance: 0.5,
      success: { text: '勝った。', effect: { params: { popularity: 10 } } },
      failure: { text: '負けた。', effect: { params: { popularity: -10 } } },
    });
    const d = withPolicies([p]);
    const low = stateWhere((r) => r < 0.5);
    const high = stateWhere((r) => r >= 0.5);
    const win = applyPolicy(makeState({ rngState: low }), d, 'p1');
    expect(win.params.popularity).toBe(60);
    expect(win.log.at(-1)!.text).toBe('税を軽くする：勝った。');
    const rng = restoreRng(low);
    rng.next();
    expect(win.rngState).toBe(rng.state());
    const lose = applyPolicy(makeState({ rngState: high }), d, 'p1');
    expect(lose.params.popularity).toBe(40);
    expect(lose.log.at(-1)!.text).toBe('税を軽くする：負けた。');
    // 同じ状態からは同じ結果（再現できる）
    expect(applyPolicy(makeState({ rngState: high }), d, 'p1')).toEqual(lose);
  });

  it("uses warChance for chance 'military'", () => {
    const p = pol({
      chance: 'military',
      success: { text: 'win', effect: {} },
      failure: { text: 'lose', effect: {} },
    });
    const d = withPolicies([p]);
    const st = stateWhere((r) => r >= 0.3 && r < 0.7);
    const strong = makeState({ rngState: st, params: { ...makeState().params, military: 100 } });
    const weak = makeState({ rngState: st, params: { ...makeState().params, military: 0 } });
    expect(applyPolicy(strong, d, 'p1').log.at(-1)!.text).toBe('税を軽くする：win');
    expect(applyPolicy(weak, d, 'p1').log.at(-1)!.text).toBe('税を軽くする：lose');
  });

  it('fills template tokens in the result text', () => {
    const p = pol({ success: { text: '{dynasty}の{name}は{reign}年目に減税した。', effect: {} } });
    const s = makeState({ regnalName: '玄宗', reignYear: 4 });
    expect(applyPolicy(s, withPolicies([p]), 'p1').log.at(-1)!.text).toBe('税を軽くする：唐の玄宗は4年目に減税した。');
  });

  it('sets the ending when the outcome has one', () => {
    const p = pol({ success: { text: '隠居した。', effect: { ending: 'abdicated' } } });
    const n = applyPolicy(makeState({ year: 710, age: 40 }), withPolicies([p]), 'p1');
    expect(n.ending).toEqual({ kind: 'abdicated', year: 710, age: 40, text: '隠居した。' });
  });

  it('throws when the policy is unknown, unavailable, unaffordable or cooling down', () => {
    const d = withPolicies([pol(), pol({ id: 'west', regions: ['west'] })]);
    expect(() => applyPolicy(makeState(), d, 'nope')).toThrow();
    expect(() => applyPolicy(makeState(), d, 'west')).toThrow();
    const poor = makeState({ params: { ...makeState().params, treasury: 5 } });
    expect(() => applyPolicy(poor, d, 'p1')).toThrow(/お金が足りません/);
    expect(() => applyPolicy(makeState({ policyCooldowns: { p1: 3 } }), d, 'p1')).toThrow(/使えません/);
  });

  it('throws after the reign has ended', () => {
    const s = makeState({ ending: { kind: 'natural', year: 700, age: 30, text: '' } });
    expect(() => applyPolicy(s, withPolicies([pol()]), 'p1')).toThrow();
  });
});

describe('when the treasury is empty', () => {
  it('raising money and abdicating stay usable at treasury 0', () => {
    const data = loadGameData();
    const base = makeState({ reignYear: 5 });
    const s = { ...base, params: { ...base.params, treasury: 0 } };
    const usable = new Set(availablePolicies(s, data).filter((x) => x.usable).map((x) => x.policy.id));
    for (const id of ['dom-levy', 'dom-recoin', 'court-abdicate']) expect(usable.has(id), id).toBe(true);
    const after = applyPolicy(s, data, 'dom-levy');
    expect(after.params.treasury).toBe(20);
  });
});

describe('child rulers', () => {
  it('cannot lead an army or abdicate before 15', () => {
    const data = loadGameData();
    const child = makeState({ age: 12, reignYear: 5 });
    const adult = makeState({ age: 15, reignYear: 5 });
    for (const id of ['war-lead', 'court-abdicate']) {
      expect(ids(child, data), id).not.toContain(id);
      expect(ids(adult, data), id).toContain(id);
    }
  });
});
