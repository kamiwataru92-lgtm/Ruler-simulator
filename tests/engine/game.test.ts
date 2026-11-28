import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { advanceYear, currentPeriod, fastForward, newGame } from '../../src/engine/game';
import { applyChoice } from '../../src/engine/events';
import { milestoneStat } from '../../src/engine/stats';
import type { GameData } from '../../src/engine/data';
import type { GameState } from '../../src/engine/types';
import { makeEvent, makeState } from '../helpers';

const data = loadGameData();
const emptyData: GameData = { ...data, events: [] };

// 状態を指定の年齢・フラグから始める（唐の抽選結果を土台にする）
function base(over: Partial<GameState> = {}): GameState {
  return { ...newGame(data, 1, { dynastyId: 'tang' }), ...over };
}

describe('newGame', () => {
  it('is deterministic', () => {
    const a = newGame(data, 42);
    const b = newGame(data, 42);
    expect(a).toEqual(b);
    expect(a.regnalName.length).toBeGreaterThan(0);
    expect(a.log).toHaveLength(1);
    expect(a.log[0].kind).toBe('accession');
    expect(a.pending).toEqual([]);
    expect(a.reignYear).toBe(1);
  });
  it('uses startParams and sets regent for a child', () => {
    const kids: GameData = {
      ...data,
      dynasties: data.dynasties.map((d) => ({
        ...d,
        periods: d.periods.map((p) => ({ ...p, accessionAge: { min: 8, max: 8, mean: 8 } })),
      })),
    };
    const child = newGame(kids, 1);
    expect(child.age).toBe(8);
    expect(child.flags).toContain('regent');
    const d = data.dynasties.find((x) => x.id === child.accession.dynastyId)!;
    const p = d.periods.find((x) => x.id === child.accession.periodId)!;
    expect(child.params).toEqual(p.startParams);
  });
  it('respects dynastyId', () => {
    expect(newGame(data, 3, { dynastyId: 'rome' }).accession.dynastyId).toBe('rome');
  });
});

describe('advanceYear', () => {
  it('is blocked while pending', () => {
    const s = base({ pending: ['x'] });
    expect(advanceYear(s, data)).toBe(s);
  });
  it('is blocked after ending', () => {
    const s = base({ ending: { kind: 'natural', year: 1, age: 1, text: 't' } });
    expect(advanceYear(s, data)).toBe(s);
  });
  it('increments year, reignYear, age without mutating input', () => {
    const s = base();
    const before = structuredClone(s);
    const n = advanceYear(s, data);
    expect(s).toEqual(before);
    expect(n.year).toBe(s.year + 1);
    expect(n.reignYear).toBe(s.reignYear + 1);
    expect(n.age).toBe(s.age + 1);
  });
  it('clears regent at 15', () => {
    const s = base({ age: 13, flags: ['regent'], risks: [] });
    let cur = s;
    const seen: boolean[] = [];
    for (let i = 0; i < 2; i++) {
      cur = advanceYear({ ...cur, pending: [] }, emptyData);
      if (cur.ending) break;
      seen.push(cur.flags.includes('regent'));
    }
    if (!cur.ending) expect(seen).toEqual([true, false]);
  });
  it('kaigen flag asks for a new era (suggestion differs from the current one)', () => {
    let found = false;
    for (let seed = 1; seed < 50 && !found; seed++) {
      const s = newGame(data, seed, { dynastyId: 'tang' });
      const s2: GameState = { ...s, flags: [...s.flags, 'kaigen'] };
      const n = advanceYear(s2, emptyData);
      if (n.ending) continue;
      found = true;
      expect(n.eraName).toBe(s.eraName);
      expect(n.eraPrompt?.reason).toBe('kaigen');
      expect(n.eraPrompt?.suggestion).not.toBe(s.eraName);
      expect(n.flags).not.toContain('kaigen');
    }
    expect(found).toBe(true);
  });
  it('drops expired risks', () => {
    const s = base({ reignYear: 3, risks: [{ key: 'war', mult: 2, untilReignYear: 3 }, { key: 'plague', mult: 2, untilReignYear: 4 }] });
    const n = advanceYear(s, emptyData);
    if (!n.ending) expect(n.risks.map((r) => r.key)).toEqual(['plague']);
  });
  it('exhausted pool keeps going with quiet logs until the end', () => {
    let quiet = 0;
    for (let seed = 1; seed <= 5; seed++) {
      let s = newGame(emptyData, seed);
      expect(() => {
        for (let i = 0; i < 100 && !s.ending; i++) s = advanceYear(s, emptyData);
      }).not.toThrow();
      expect(s.ending).toBeDefined();
      quiet += s.log.filter((l) => l.kind === 'quiet').length;
    }
    expect(quiet).toBeGreaterThan(0);
  });
  it('queues events from the pool', () => {
    const ev = makeEvent({ id: 'only', weight: 1000 });
    const d: GameData = { ...data, events: [ev] };
    let s = newGame(d, 7, { dynastyId: 'tang' });
    s = fastForward(s, d, 30);
    if (!s.ending) expect(s.pending).toEqual(['only']);
  });
});

describe('fastForward', () => {
  it('stops at maxYears', () => {
    const s = newGame(emptyData, 5);
    const n = fastForward(s, emptyData, 1);
    expect(n.year).toBe(s.year + 1);
  });
  it('game always ends', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let s = newGame(data, seed);
      const start = s.year;
      while (!s.ending && s.year - start < 500) {
        s = fastForward(s, data, 200);
        while (s.pending.length > 0 && !s.ending) {
          const ev = data.events.find((e) => e.id === s.pending[0])!;
          s = applyChoice(s, ev, ev.choices[0].id);
        }
      }
      expect(s.ending, `seed ${seed}`).toBeDefined();
    }
  });
});

describe('currentPeriod', () => {
  it('continues with the last period beyond historical end', () => {
    const tang = data.dynasties.find((d) => d.id === 'tang')!;
    const last = tang.periods[tang.periods.length - 1];
    const s = makeState({
      year: last.to + 50,
      accession: { dynastyId: 'tang', periodId: last.id, year: last.to, age: 20, route: 'hereditary', ordinal: 5 },
    });
    expect(currentPeriod(s, data).id).toBe(last.id);
  });
  it('uses the latest period that has started for a year in a gap', () => {
    const jp = data.dynasties.find((d) => d.id === 'japan')!;
    const [ancient, engi, kenmu] = jp.periods;
    const at = (year: number) =>
      currentPeriod(
        makeState({ year, accession: { dynastyId: 'japan', periodId: ancient.id, year: ancient.from, age: 20, route: 'hereditary', ordinal: 30 } }),
        data,
      ).id;
    expect(at(engi.from - 10)).toBe(ancient.id);
    expect(at(engi.to + 10)).toBe(engi.id);
    expect(at(kenmu.from)).toBe(kenmu.id);
    expect(at(ancient.from - 5)).toBe(ancient.id);
  });
  it('throws on unknown dynasty', () => {
    const s = makeState({ accession: { dynastyId: 'zzz', periodId: 'x', year: 1, age: 1, route: 'hereditary', ordinal: 1 } });
    expect(() => currentPeriod(s, data)).toThrow();
  });
});

describe('milestone logging', () => {
  it('logs a stat entry after 5 elapsed years', () => {
    let s = newGame(emptyData, 11);
    s = { ...s, year: s.accession.year + 4, reignYear: 5 };
    for (let i = 0; i < 40 && !s.ending; i++) {
      const n = advanceYear(s, emptyData);
      if (n.ending) break;
      if (n.year - n.accession.year === 5) {
        expect(n.log.some((l) => l.kind === 'stat')).toBe(true);
        expect(milestoneStat(n, currentPeriod(n, emptyData))).not.toBeNull();
        return;
      }
      s = n;
    }
  });
});

describe('era names', () => {
  it('joseon games never have an era name', () => {
    for (let seed = 1; seed <= 30; seed++) {
      expect(newGame(data, seed, { dynastyId: 'joseon' }).eraName, `seed ${seed}`).toBeUndefined();
    }
  });
  it('japan has an era name only from 645 (大化) on', () => {
    let before = 0;
    let after = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = newGame(data, seed, { dynastyId: 'japan' });
      if (s.year < 645) {
        before++;
        expect(s.eraName, `year ${s.year}`).toBeUndefined();
      } else {
        after++;
        expect(s.eraName, `year ${s.year}`).toBeDefined();
      }
    }
    expect(before).toBeGreaterThan(0);
    expect(after).toBeGreaterThan(0);
  });
  it('japan 600 has none, japan 700 has one; kaigen before 645 creates none', () => {
    const s = newGame(data, 1, { dynastyId: 'japan' });
    const at600: GameState = { ...s, year: 600, flags: ['kaigen'] };
    delete at600.eraName;
    delete at600.eraPrompt;
    const n600 = advanceYear(at600, emptyData);
    expect(n600.eraName).toBeUndefined();
    expect(n600.eraPrompt).toBeUndefined();
    expect(n600.flags).not.toContain('kaigen');
    const at700: GameState = { ...at600, year: 700 };
    const n700 = advanceYear(at700, emptyData);
    expect(n700.eraPrompt?.suggestion).toBeDefined();
  });
  it('china dynasties always have an era name', () => {
    for (const id of ['tang', 'song', 'ming', 'han']) {
      expect(newGame(data, 3, { dynastyId: id }).eraName, id).toBeDefined();
    }
  });
});
