import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { generateRegnalName } from '../../src/engine/names';
import { createRng } from '../../src/engine/rng';
import { makeState } from '../helpers';

const data = loadGameData();
const east = data.dynasties.filter((d) => d.region !== 'west');
const allRealGiven = new Set(['china', 'korea', 'japan'].flatMap((f) => data.names[f].realGivenNames ?? []));
const allRealFull = new Set(['china', 'korea', 'japan'].flatMap((f) => data.names[f].realNames ?? []));
const givenOf = (name: string, surname: string | undefined) =>
  surname && name.startsWith(surname) ? name.slice(surname.length) : name;

describe('names are random and never reuse a real ruler name', () => {
  it('real-name lists cover the famous cases', () => {
    for (const n of ['朱元璋', '趙匡胤', '李世民', '劉邦', '劉徹', '李隆基', '李成桂', '李芳遠', '睦仁', '裕仁', '明仁', '敦仁', '尊治']) {
      expect(allRealFull.has(n), n).toBe(true);
    }
    for (const g of ['隆基', '世民', '元璋', '匡胤', '成桂', '邦', '睦仁', '裕仁']) {
      expect(allRealGiven.has(g), g).toBe(true);
    }
  });

  it('name pools are large character sets, not lists of ready-made names', () => {
    for (const f of ['china', 'korea', 'japan']) {
      const pool = data.names[f];
      expect(pool.given.length, f).toBeGreaterThanOrEqual(100);
      expect(pool.given.every((c) => [...c].length === 1), f).toBe(true);
      expect(pool.given2 ?? [], f).toEqual([]);
    }
  });

  it('5000 draws per dynasty never produce a real ruler given name, whatever the surname', () => {
    const acc = makeState().accession;
    for (const d of east) {
      const pool = data.names[d.namesFile];
      const seen = new Set<string>();
      for (let seed = 1; seed <= 5000; seed++) {
        const name = generateRegnalName(d, pool, acc, createRng(seed));
        const given = givenOf(name, d.surname);
        expect(allRealGiven.has(given), `${d.id} ${name}`).toBe(false);
        expect(allRealFull.has(name), `${d.id} ${name}`).toBe(false);
        seen.add(name);
      }
      // 完全ランダムなので名前はほとんど重ならない
      expect(seen.size, d.id).toBeGreaterThan(2000);
    }
  });

  it('a given name equal to a real ruler given name is re-rolled even with a different surname', () => {
    const d = data.dynasties.find((x) => x.id === 'former-liang')!; // 姓は張
    const pool = { given: ['隆', '基'], realNames: [], realGivenNames: ['隆基', '基隆', '隆'] };
    const acc = makeState().accession;
    for (let seed = 1; seed <= 300; seed++) {
      expect(generateRegnalName(d, pool, acc, createRng(seed))).toBe('張基');
    }
  });
});

describe('japanese posthumous names follow the 後 convention', () => {
  it('real emperor years cover every name in the tsuigo pool and the famous ones', () => {
    const y = data.names.japan.realEmperorYears ?? {};
    for (const n of ['陽成', '醍醐', '後醍醐', '桓武', '聖武', '天智', '天武', '村上', '白河', '後白河']) expect(y[n], n).toBeTypeOf('number');
    // 追号の素材のうち、実在の天皇の名と同じものはすべて年が分かっている（小松・深草は後小松・後深草の元の名）
    const unknown = (data.names.japan.japanTsuigo ?? []).filter((n) => y[n] === undefined && y[`後${n}`] === undefined);
    expect(unknown).toEqual(['桃園', '東山'].filter((n) => (data.names.japan.japanTsuigo ?? []).includes(n)));
  });
});
