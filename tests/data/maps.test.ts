import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { RANKS, capitalProvince, rankOf, startLand } from '../../src/engine/land';
import { overseasScore } from '../../src/engine/world';
import { makeState } from '../helpers';

const data = loadGameData();

describe('地図', () => {
  it('8枚あり、行の長さと州の文字が揃っている', () => {
    expect(Object.keys(data.maps).sort()).toEqual(['east', 'iberia', 'japan', 'korea', 'lowlands', 'medi', 'rome', 'west']);
    for (const m of Object.values(data.maps)) {
      expect(m.rows).toHaveLength(m.height);
      const chars = new Set(['~', '.', ...m.provinces.map((p) => p.ch)]);
      const seen = new Set(m.rows.join(''));
      expect(m.rows.every((r) => r.length === m.width)).toBe(true);
      expect([...seen].every((c) => chars.has(c))).toBe(true);
      for (const p of m.provinces) {
        expect(seen.has(p.ch), `${m.id}/${p.id}`).toBe(true);
        expect(p.adj.length, `${m.id}/${p.id}`).toBeGreaterThan(0);
        for (const a of p.adj) expect(m.provinces.find((x) => x.id === a)?.adj).toContain(p.id);
        expect([1, 2, 3]).toContain(p.defense);
      }
    }
  });
});

describe('各時代の領土', () => {
  it('すべての王朝にあり、州は地図に実在して重ならない', () => {
    for (const d of data.dynasties) {
      const t = data.territories[d.id];
      expect(t, d.id).toBeDefined();
      const ids = data.maps[t.map].provinces.map((p) => p.id);
      expect(t.starts[0].from).toBe(d.periods[0].from);
      t.starts.forEach((s, i) => {
        if (i > 0) expect(s.from).toBeGreaterThan(t.starts[i - 1].from);
        const all = [...s.own, ...s.vassal];
        expect(new Set(all).size, `${d.id} ${s.from}`).toBe(all.length);
        for (const id of all) expect(ids, `${d.id} ${s.from}`).toContain(id);
      });
      for (const p of d.periods) {
        for (const c of p.capitals) expect(ids, `${d.id} ${c.name}`).toContain(t.capitals[c.name]);
      }
    }
  });

  it('どの年に即位しても、都の州は史実の都の州で、直轄領に入っている', () => {
    for (const d of data.dynasties) {
      for (const p of d.periods) {
        for (let year = p.from; year <= p.to; year++) {
          const s = makeState({ year, accession: { ...makeState().accession, dynastyId: d.id, periodId: p.id, year } });
          const cap = p.capitals.find((c) => c.from <= year && year <= c.to)!;
          const home = data.territories[d.id].capitals[cap.name];
          expect(startLand(s, data)[home]?.status, `${d.id} ${year} ${cap.name}`).toBe('own');
          expect(capitalProvince(s, data)).toBe(home);
        }
      }
    }
  });

  it('国の格は時代の大きさに合う', () => {
    const rank = (id: string, year: number) => {
      const s = makeState({ year, accession: { ...makeState().accession, dynastyId: id, year } });
      return rankOf(startLand(s, data), data.maps[data.territories[id].map]);
    };
    expect(rank('cheng-han', 310)).toBe('小国');
    expect(rank('france', 1000)).toBe('中堅国');
    expect(rank('france', 1700)).toBe('大国');
    expect(rank('joseon', 1500)).toBe('中堅国');
    expect(rank('tang', 700)).toBe('覇権国');
    expect(rank('rome', 110)).toBe('覇権国');
    expect(rank('portugal', 1139)).toBe('小国');
    expect(rank('spain', 1479)).toBe('中堅国');
    expect(rank('netherlands', 1572)).toBe('小国');
    expect(RANKS).toHaveLength(4);
  });

  it('海外を足すと、海洋国家の最盛期は大国以上になる', () => {
    const rank = (id: string, year: number) => {
      const s = makeState({ year, accession: { ...makeState().accession, dynastyId: id, year } });
      return rankOf(startLand(s, data), data.maps[data.territories[id].map], overseasScore(s, data));
    };
    expect(rank('spain', 1600)).toBe('覇権国');
    expect(rank('spain', 1750)).toBe('大国');
    expect(rank('portugal', 1550)).toBe('大国');
    expect(rank('netherlands', 1660)).toBe('大国');
    expect(rank('netherlands-kingdom', 1850)).toBe('中堅国');
    expect(rank('england', 1700)).toBe('大国');
    expect(rank('france', 1700)).toBe('大国');
  });
});
