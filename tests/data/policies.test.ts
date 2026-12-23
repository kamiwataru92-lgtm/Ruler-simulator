import { describe, expect, it } from 'vitest';
import { loadGameData, validateGameData, type GameData } from '../../src/engine/data';
import { applyPolicy, availablePolicies } from '../../src/engine/policies';
import type { GameState, Policy, PolicyCategory, Region } from '../../src/engine/types';
import { makeState } from '../helpers';

const data = loadGameData();
const policies = data.policies;
const clone = (): GameData => structuredClone(loadGameData());
const CATEGORIES: PolicyCategory[] = ['war', 'holdings', 'build', 'domestic', 'diplomacy', 'court'];
const REGIONS: Region[] = ['china', 'korea', 'japan', 'west'];

// 各王朝・各期間の最初の年、能力値はすべて 50 の君主
function midState(dynastyId: string, year: number): GameState {
  return makeState({
    accession: { dynastyId, periodId: '', year, age: 30, route: 'hereditary', ordinal: 1 },
    year,
    reignYear: 1,
  });
}
const regionOf = (id: string): Region => data.dynasties.find((d) => d.id === id)!.region;
const byLabel = (re: RegExp): Policy[] => policies.filter((p) => re.test(p.label));

describe('policy data', () => {
  it('is valid', () => {
    expect(validateGameData(data)).toEqual([]);
  });

  it('has at least 35 policies and at least 5 per category', () => {
    expect(policies.length).toBeGreaterThanOrEqual(35);
    for (const c of CATEGORIES) {
      expect(policies.filter((p) => p.category === c).length, c).toBeGreaterThanOrEqual(5);
    }
  });

  it('every dynasty period offers at least 10 policies at mid params', () => {
    for (const d of data.dynasties) {
      for (const p of d.periods) {
        const n = availablePolicies(midState(d.id, p.from), data).length;
        expect(n, `${d.id}/${p.id}`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('every region has at least 10 usable policies and some of its own', () => {
    for (const r of REGIONS) {
      const own = policies.filter(
        (p) => p.regions?.includes(r) || p.dynasties?.some((id) => regionOf(id) === r),
      );
      expect(own.length, r).toBeGreaterThanOrEqual(3);
      const d = data.dynasties.find((x) => x.region === r)!;
      const usable = availablePolicies(midState(d.id, d.periods[0].from), data).filter((o) => o.usable);
      expect(usable.length, r).toBeGreaterThanOrEqual(10);
    }
  });

  it('海外を助ける施策（特許会社・造船所）は、海へ出た国だけのもので、一度しか行えない', () => {
    const sea = data.dynasties.filter((d) => d.power).map((d) => d.id).sort();
    for (const [flag, from] of [['company', 1600], ['shipyard', 1415]] as const) {
      const p = policies.find((x) => x.success.effect.setFlags?.includes(flag))!;
      expect(p, flag).toBeDefined();
      expect([...p.dynasties!].sort(), p.id).toEqual(sea);
      expect(p.minYear, p.id).toBe(from);
      expect(p.when?.notFlags, p.id).toContain(flag);
      const s = midState('spain', 1620);
      const n = applyPolicy(s, data, p.id);
      expect(n.flags, p.id).toContain(flag);
      expect(availablePolicies({ ...n, reignYear: 90 }, data).some((o) => o.policy.id === p.id), p.id).toBe(false);
    }
    // 植民地そのものは世界地図で動かすので、施策には残さない
    expect(byLabel(/植民地/)).toEqual([]);
  });

  it('新しく入った国にも、その国だけの施策がある', () => {
    const own = (id: string) => policies.filter((p) => p.dynasties?.includes(id) && p.dynasties.length <= 2).map((p) => p.id);
    expect(own('spain')).toEqual(expect.arrayContaining(['dom-cortes', 'dom-juros', 'court-inquisition-spain']));
    expect(own('portugal')).toEqual(expect.arrayContaining(['dom-cortes', 'war-reconquista', 'court-inquisition-portugal']));
    expect(own('netherlands')).toEqual(expect.arrayContaining(['dom-states-general', 'build-polder', 'war-waterline']));
    expect(own('netherlands-kingdom')).toEqual(expect.arrayContaining(['build-polder', 'war-waterline']));
    // 異端審問所ができる前には、異端審問の施策は出ない
    const at = (id: string, year: number) => availablePolicies(midState(id, year), data).map((o) => o.policy.id);
    expect(at('portugal', 1535)).not.toContain('court-inquisition-portugal');
    expect(at('portugal', 1536)).toContain('court-inquisition-portugal');
    expect(at('spain', 1480)).toContain('court-inquisition-spain');
  });

  it('roman provinces only for rome', () => {
    const ps = byLabel(/属州/);
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(p.dynasties, p.id).toEqual(['rome']);
  });

  it('demanding tribute only for china (joseon was itself a tributary)', () => {
    const ps = byLabel(/朝貢/);
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) {
      const rs = new Set([...(p.regions ?? []), ...(p.dynasties ?? []).map(regionOf)]);
      expect([...rs], p.id).toEqual(['china']);
    }
  });

  it('policies tied to a historical invention start no earlier than it', () => {
    const minYears: Record<string, number> = { 'dom-shoen': 743, 'build-daibutsu': 752, 'build-cathedral': 1140 };
    for (const [id, y] of Object.entries(minYears)) {
      const p = policies.find((x) => x.id === id);
      expect(p, id).toBeDefined();
      expect(p!.minYear, id).toBe(y);
    }
  });

  it('every param changed by a success is named in the description', () => {
    const LABELS: Record<string, string> = {
      treasury: '国庫',
      military: '軍事力',
      popularity: '民心',
      court: '臣下の支持',
      health: '健康',
      heir: '後継者',
    };
    for (const p of policies) {
      for (const [k, v] of Object.entries(p.success.effect.params ?? {})) {
        if (!v) continue;
        expect(p.description, `${p.id}: ${LABELS[k]}`).toContain(LABELS[k]);
      }
    }
  });

  it('examinations only for china/korea', () => {
    for (const re of [/科挙/]) {
      const ps = byLabel(re);
      expect(ps.length, String(re)).toBeGreaterThan(0);
      for (const p of ps) {
        const rs = new Set([...(p.regions ?? []), ...(p.dynasties ?? []).map(regionOf)]);
        expect(rs.size, p.id).toBeGreaterThan(0);
        for (const r of rs) expect(['china', 'korea'], p.id).toContain(r);
      }
    }
  });

  it('moving the capital only for japan', () => {
    const ps = byLabel(/遷都|都を遷/);
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(p.regions ?? p.dynasties?.map(regionOf), p.id).toEqual(['japan']);
  });

  it('policies that can end the reign are rare and signposted', () => {
    const ending = policies.filter((p) => p.success.effect.ending || p.failure?.effect.ending);
    expect(ending.length).toBeLessThanOrEqual(3);
    for (const p of ending) expect(p.label, p.id).toMatch(/（命がけ）|（退位）/);
  });

  it('some policies add tyranny or misrule', () => {
    const bad = policies.filter((p) =>
      [p.success, p.failure].some((o) => (o?.effect.tyranny ?? 0) > 0 || (o?.effect.misrule ?? 0) > 0),
    );
    expect(bad.length).toBeGreaterThanOrEqual(5);
  });
});

describe('validateGameData for policies', () => {
  const first = (d: GameData): Policy => d.policies[0];
  const withChance = (d: GameData): Policy => d.policies.find((p) => p.chance !== undefined)!;
  const cases: [string, (d: GameData) => void][] = [
    ['duplicate id', (d) => d.policies.push(structuredClone(first(d)))],
    ['negative cost', (d) => (first(d).cost = -1)],
    ['non-integer cost', (d) => (first(d).cost = 1.5)],
    ['cooldown 0', (d) => (first(d).cooldown = 0)],
    ['non-integer cooldown', (d) => (first(d).cooldown = 1.5)],
    ['unknown category', (d) => ((first(d) as { category: string }).category = 'magic')],
    ['params out of range', (d) => (first(d).success.effect.params = { popularity: 30 })],
    ['deeds out of range', (d) => (first(d).success.effect.deeds = { martial: 16 })],
    ['negative deeds', (d) => (first(d).success.effect.deeds = { martial: -1 })],
    ['tyranny out of range', (d) => (first(d).success.effect.tyranny = 31)],
    ['misrule negative', (d) => (first(d).success.effect.misrule = -1)],
    ['holdings out of range', (d) => (first(d).success.effect.holdings = 4)],
    ['chance 1', (d) => (withChance(d).chance = 1)],
    ['chance 0', (d) => (withChance(d).chance = 0)],
    ['failure missing with chance', (d) => delete withChance(d).failure],
    ['failure without chance', (d) => (first(d).failure = { text: 'x', effect: {} })],
    ['unknown dynasty', (d) => (first(d).dynasties = ['nope'])],
    ['unknown region', (d) => (first(d).regions = ['mars' as Region])],
    ['unknown periodTag', (d) => (first(d).periodTags = ['nope'])],
    ['empty label', (d) => (first(d).label = '')],
    ['empty result text', (d) => (first(d).success.text = '')],
    ['unsignposted ending', (d) => (first(d).success.effect.ending = 'battle')],
  ];
  for (const [name, mutate] of cases) {
    it(`detects ${name}`, () => {
      const d = clone();
      mutate(d);
      expect(validateGameData(d).length, name).toBeGreaterThan(0);
    });
  }
});
