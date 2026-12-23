import { describe, expect, it } from 'vitest';
import { loadGameData, validateGameData } from '../../src/engine/data';
import { applyChoice, eligibleEvents } from '../../src/engine/events';
import { currentPeriod, fastForward, newGame } from '../../src/engine/game';
import { landOf } from '../../src/engine/land';
import { posthumousTitle } from '../../src/engine/posthumous';
import { restoreRng } from '../../src/engine/rng';
import type { EventCategory, GameEvent, GameState, Region } from '../../src/engine/types';
import { worldOf, worldOptions } from '../../src/engine/world';

const data = loadGameData();
const events = data.events;

const files = import.meta.glob('../../src/data/events/*.json', { eager: true }) as Record<
  string,
  { default: GameEvent[] }
>;

const CATEGORIES: EventCategory[] = ['war', 'court', 'domestic', 'diplomacy', 'succession', 'disaster', 'culture', 'personal'];
const REGIONS: Region[] = ['china', 'korea', 'japan', 'west'];

const isGeneric = (e: GameEvent): boolean => !e.regions && !e.dynasties && !e.periodTags;
const regionOfDynasty = (id: string): Region => data.dynasties.find((d) => d.id === id)!.region;
function eventRegions(e: GameEvent): Region[] {
  const rs = new Set<Region>(e.regions ?? []);
  for (const id of e.dynasties ?? []) rs.add(regionOfDynasty(id));
  return [...rs];
}

type Policy = (ev: GameEvent, s: GameState) => string;

function play(seed: number, policy: Policy): { s: GameState; choices: number } {
  let s = newGame(data, seed);
  let choices = 0;
  const start = s.year;
  while (!s.ending && s.year - start < 500) {
    s = fastForward(s, data, 200);
    while (s.pending.length > 0 && !s.ending) {
      const ev = events.find((e) => e.id === s.pending[0])!;
      s = applyChoice(s, ev, policy(ev, s));
      choices++;
    }
  }
  return { s, choices };
}

function callName(s: GameState): string {
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;
  return posthumousTitle(s, d, data.names[d.namesFile], restoreRng(s.rngState)).callName;
}

describe('event content', () => {
  it('all events valid', () => {
    expect(validateGameData(data)).toEqual([]);
  });

  it('every category has at least 8 generic events', () => {
    for (const c of CATEGORIES) {
      const n = events.filter((e) => isGeneric(e) && e.category === c).length;
      expect(n, c).toBeGreaterThanOrEqual(8);
    }
  });

  it('every region has 15+ specific events', () => {
    for (const r of REGIONS) {
      const n = events.filter((e) => eventRegions(e).includes(r)).length;
      expect(n, r).toBeGreaterThanOrEqual(15);
    }
  });

  it('regent events exist', () => {
    expect(events.filter((e) => e.when?.flags?.includes('regent')).length).toBeGreaterThanOrEqual(5);
  });

  it('each event has 2-4 choices', () => {
    for (const e of events) {
      expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.choices.length, e.id).toBeLessThanOrEqual(4);
    }
  });

  it('event ids are prefixed by their file', () => {
    const prefix: Record<string, string> = {
      china: 'cn-', korea: 'kr-', japan: 'jp-', west: 'west-', chaos: 'chaos-', world: 'sea-', iberia: 'ib-', lowlands: 'nl-',
    };
    expect(Object.keys(files).some((p) => p.endsWith('/sample.json'))).toBe(false);
    for (const [path, mod] of Object.entries(files)) {
      const base = /([^/]+)\.json$/.exec(path)![1];
      const g = /^generic-(\w+)$/.exec(base);
      const want = g ? `gen-${g[1]}-` : prefix[base];
      expect(want, base).toBeDefined();
      for (const e of mod.default) {
        expect(e.id.startsWith(want), e.id).toBe(true);
        if (g) expect(e.category, e.id).toBe(g[1]);
      }
    }
  });

  it('no duplicated texts, all Japanese', () => {
    const texts = events.flatMap((e) => [e.text, ...e.choices.map((c) => c.result)]);
    expect(texts.length - new Set(texts).size).toBe(0);
    const labels = events.flatMap((e) => e.choices.map((c) => c.label));
    for (const t of [...texts, ...labels]) {
      expect(/[぀-ヿ一-鿿]/.test(t), t).toBe(true);
      expect(/[A-Za-z]/.test(t.replace(/\{(dynasty|name|era|year|reign|age)\}/g, '')), t).toBe(false);
    }
  });

  it('effects are moderate and endings are signposted', () => {
    for (const e of events) {
      for (const c of e.choices) {
        for (const v of Object.values(c.effect.params ?? {})) expect(Math.abs(v ?? 0), `${e.id}/${c.id}`).toBeLessThanOrEqual(30);
        for (const v of Object.values(c.effect.deeds ?? {})) expect(v ?? 0, `${e.id}/${c.id}`).toBeLessThanOrEqual(20);
        if (c.effect.ending) expect(c.label, `${e.id}/${c.id}`).toMatch(/（.+）/);
      }
    }
  });

  it('follow-up flags are set somewhere', () => {
    const set = new Set([
      ...events.flatMap((e) => e.choices.flatMap((c) => c.effect.setFlags ?? [])),
      ...data.policies.flatMap((p) => p.success.effect.setFlags ?? []),
    ]);
    for (const e of events) {
      for (const f of e.when?.flags ?? []) {
        if (f !== 'regent') expect(set.has(f), `${e.id} needs ${f}`).toBe(true);
      }
    }
  });

  it('has an era-change event, chaos and late events, and risk-keyed disasters and wars', () => {
    expect(events.some((e) => e.choices.some((c) => c.effect.setFlags?.includes('kaigen')))).toBe(true);
    expect(events.filter((e) => e.periodTags?.includes('chaos')).length).toBeGreaterThanOrEqual(15);
    expect(events.filter((e) => e.periodTags?.includes('late')).length).toBeGreaterThanOrEqual(8);
    expect(events.some((e) => e.category === 'disaster' && e.riskKey === 'plague')).toBe(true);
    expect(events.some((e) => e.category === 'disaster' && e.riskKey === 'famine')).toBe(true);
    expect(events.some((e) => e.category === 'war' && e.riskKey === 'war')).toBe(true);
    expect(events.some((e) => e.riskKey === 'rebellion')).toBe(true);
    expect(events.filter((e) => e.category === 'succession' && e.choices.some((c) => c.effect.params?.heir)).length).toBeGreaterThanOrEqual(8);
  });

  it('no choice dominates all others (every event is a trade-off)', () => {
    const PARAMS = ['treasury', 'military', 'popularity', 'court', 'health', 'heir'] as const;
    const DEEDS = ['martial', 'civil', 'reform', 'diplomacy', 'building'] as const;
    const RISKS = ['assassination', 'deposition', 'war', 'rebellion', 'plague', 'famine'] as const;
    // 後続で厄介事を招く旗（立てると代償、消すと利得）
    const TROUBLE = ['eunuch_power', 'minister_power', 'consort_clan', 'warlords', 'reform_started', 'stock_fever'];
    // 大きいほど君主に有利な値の並び（功績は死後名の評価に効く合計で比べる）。結末を伴う選択肢は比較しない
    const vec = (c: GameEvent['choices'][number]): number[] | null => {
      const fx = c.effect;
      if (fx.ending) return null;
      const risk = (k: string) => -(fx.risk ?? []).filter((r) => r.key === k).reduce((a, r) => a + Math.log(r.mult) * r.years, 0);
      const trouble =
        (fx.clearFlags ?? []).filter((f) => TROUBLE.includes(f)).length - (fx.setFlags ?? []).filter((f) => TROUBLE.includes(f)).length;
      return [
        ...PARAMS.map((k) => fx.params?.[k] ?? 0),
        DEEDS.reduce((a, k) => a + (fx.deeds?.[k] ?? 0), 0),
        -(fx.tyranny ?? 0),
        -(fx.misrule ?? 0),
        ...RISKS.map(risk),
        trouble,
        -(fx.world?.unrest ?? 0),
        -(fx.world?.victims ?? 0),
      ];
    };
    const geq = (a: number[], b: number[]) => a.every((x, i) => x >= b[i] - 1e-9);
    const bad: string[] = [];
    for (const e of events) {
      const vs = e.choices.map(vec);
      vs.forEach((a, i) => {
        if (!a) return;
        const others = vs.filter((_, j) => j !== i);
        if (others.every((b) => b !== null && geq(a, b))) bad.push(`${e.id}/${e.choices[i].id}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('どの出来事にも、出る国と年がある', () => {
    const powers = data.world!.history.powers;
    const reachable = (e: GameEvent): boolean =>
      data.dynasties.some(
        (d) =>
          (!e.regions || e.regions.includes(d.region)) &&
          (!e.dynasties || e.dynasties.includes(d.id)) &&
          !e.notDynasties?.includes(d.id) &&
          (!e.when?.world || d.power !== undefined) &&
          d.periods.some((p) => {
            const from = Math.max(p.from, e.minYear ?? -Infinity, e.when?.world ? powers[d.power!].open : -Infinity);
            const to = Math.min(p.to, e.maxYear ?? Infinity);
            return from <= to && (!e.periodTags || e.periodTags.some((t) => p.tags.includes(t)));
          }),
      );
    expect(events.filter((e) => !reachable(e)).map((e) => e.id)).toEqual([]);
  });

  describe('植民地の時代の出来事', () => {
    const of = (prefix: string) => events.filter((e) => e.id.startsWith(prefix));

    it('海の向こう・イベリア・低地の出来事が、それぞれ揃っている', () => {
      expect(of('sea-').length).toBeGreaterThanOrEqual(14);
      expect(of('ib-').length).toBeGreaterThanOrEqual(12);
      expect(of('nl-').length).toBeGreaterThanOrEqual(8);
    });

    it('海の出来事は世界地図が開いている国だけに、国ごとの出来事はその国だけに出る', () => {
      for (const e of of('sea-')) expect(e.when?.world, e.id).toBeDefined();
      for (const [prefix, home] of [['ib-', ['spain', 'portugal']], ['nl-', ['netherlands', 'netherlands-kingdom']]] as const) {
        for (const e of of(prefix)) {
          expect(e.dynasties?.length, e.id).toBeGreaterThan(0);
          for (const d of e.dynasties!) expect(home, e.id).toContain(d);
        }
      }
    });

    describe('海や国が動く話では、地図も一緒に動く', () => {
      // その年に即位した君主。領土と海の向こうは、史実の状態から始まる
      const ruler = (dynastyId: string, year: number): GameState => {
        const g = newGame(data, 1, { dynastyId });
        const d = data.dynasties.find((x) => x.id === dynastyId)!;
        const periodId = [...d.periods].reverse().find((p) => p.from <= year)!.id;
        const s: GameState = { ...g, year, accession: { ...g.accession, year, periodId } };
        return { ...s, land: landOf(s, data), world: worldOf(s, data) };
      };
      const ev = (id: string): GameEvent => events.find((e) => e.id === id)!;
      const comes = (s: GameState, id: string): boolean =>
        eligibleEvents(s, [ev(id)], data.dynasties.find((x) => x.id === s.accession.dynastyId)!, currentPeriod(s, data)).length > 0;
      const actions = (s: GameState, region: string) => worldOptions(s, data, region).map((o) => o.action);

      it('西へ向かう船乗りに船を与えると、大西洋の先の島への航路が開く。もう開いた海の話は出ない', () => {
        for (const id of ['spain', 'portugal']) {
          const s = ruler(id, 1482);
          expect(comes(s, 'ib-009'), id).toBe(true);
          expect(actions(s, 'hispaniola'), id).toEqual(['explore']);
          expect(actions(applyChoice(s, ev('ib-009'), 'a'), 'hispaniola'), id).toEqual(['post', 'colony']);
          expect(actions(applyChoice(s, ev('ib-009'), 'b'), 'hispaniola'), id).toEqual(['explore']);
        }
        expect(comes(ruler('spain', 1493), 'ib-009')).toBe(false);
        expect(comes(ruler('portugal', 1493), 'ib-009')).toBe(false);
      });

      it('南の岬を越えると、その先の海への航路が開く', () => {
        const s = ruler('portugal', 1420);
        expect(comes(s, 'ib-017')).toBe(true);
        expect(actions(applyChoice(s, ev('ib-017'), 'b'), 'senegal')).toEqual(['post', 'colony']);
        expect(comes(ruler('portugal', 1460), 'ib-017')).toBe(false);
      });

      it('南の独立を認めると、南の州は国を離れる。もう離れたあとには出ない', () => {
        const s = ruler('netherlands-kingdom', 1820);
        const south = ['flan', 'brab', 'hain', 'lieg'];
        expect(comes(s, 'nl-008')).toBe(true);
        expect(Object.keys(s.land!)).toEqual(expect.arrayContaining(south));
        const n = applyChoice(s, ev('nl-008'), 'b');
        for (const id of south) expect(n.land![id], id).toBeUndefined();
        expect(n.land!.holl).toEqual({ status: 'own' });
        expect(comes(ruler('netherlands-kingdom', 1840), 'nl-008')).toBe(false);
      });
    });

    it('海の向こうで大きくもうかる選択肢には、悪名・失政・不満・犠牲のどれかが付いてくる', () => {
      for (const e of of('sea-')) {
        for (const c of e.choices) {
          if ((c.effect.params?.treasury ?? 0) < 10) continue;
          const price = [c.effect.tyranny, c.effect.misrule, c.effect.world?.unrest, c.effect.world?.victims];
          expect(price.some((v) => (v ?? 0) > 0), `${e.id}/${c.id}`).toBe(true);
        }
      }
    });
  });

  it('random play is long and varied', () => {
    const names = new Set<string>();
    let total = 0;
    // 平均は乱数の流れで±1回ほど揺れるので、300回の試しで見る
    const RUNS = 300;
    for (let seed = 1; seed <= RUNS; seed++) {
      const { s, choices } = play(seed, (ev, st) => ev.choices[restoreRng(st.rngState ^ seed).int(0, ev.choices.length - 1)].id);
      names.add(callName(s));
      total += choices;
    }
    expect(names.size).toBeGreaterThanOrEqual(30);
    expect(total / RUNS).toBeGreaterThanOrEqual(15);
  });

  it('simulated runs vary', () => {
    const names = new Set<string>();
    let total = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { s, choices } = play(seed, (ev) => ev.choices[0].id);
      expect(s.ending, `seed ${seed}`).toBeDefined();
      names.add(callName(s));
      total += choices;
    }
    expect(names.size).toBeGreaterThanOrEqual(30);
    const avg = total / 100;
    expect(avg).toBeGreaterThanOrEqual(15);
    expect(avg).toBeLessThanOrEqual(80);
  });

  it('random play reaches every verdict', () => {
    const verdicts = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const { s } = play(seed, (ev, st) => ev.choices[restoreRng(st.rngState ^ seed).int(0, ev.choices.length - 1)].id);
      const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;
      verdicts.add(posthumousTitle(s, d, data.names[d.namesFile], restoreRng(s.rngState)).verdict);
    }
    expect([...verdicts].sort()).toEqual(['demoted', 'great', 'ordinary', 'tragic', 'tyrant']);
  });
});

describe('region-specific words only appear where they fit', () => {
  // 地域の指定がない出来事・施策は、どの国の君主にも出る。片方の地域にしかない言葉を使わない
  const EAST_ONLY = ['朝貢', '皇帝', '宦官', '科挙', '天命', '冊封', '後宮', '天子', '詔', '勅', '朕', '皇太子', '節度使', '両班'];
  const WEST_ONLY = ['教皇', '司教', '修道院', '騎士', '元老院', '伯爵', '公爵', '男爵', '十字軍', '大聖堂', '王太子'];
  const data = loadGameData();
  const entries = [...data.events, ...data.policies].filter((e) => !e.regions && !e.dynasties);

  it('generic events and policies use region-neutral words', () => {
    const hits = entries.flatMap((e) => {
      const blob = JSON.stringify(e);
      return [...EAST_ONLY, ...WEST_ONLY].filter((w) => blob.includes(w)).map((w) => `${e.id}: ${w}`);
    });
    expect(hits).toEqual([]);
  });

  it('western rulers can still be asked for tribute, in their own words', () => {
    const west = data.events.filter((e) => e.regions?.includes('west') && JSON.stringify(e).includes('貢納'));
    expect(west.length).toBeGreaterThan(0);
  });
});
