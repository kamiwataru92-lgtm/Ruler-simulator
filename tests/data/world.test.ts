import { describe, expect, it } from 'vitest';
import { loadGameData, validateGameData } from '../../src/engine/data';
import { historicRoutes } from '../../src/engine/history';
import type { HistoryEntry, PowerId } from '../../src/engine/types';
import { CHART_YEARS } from '../../src/engine/world';

const data = loadGameData();
const { map, history } = data.world!;
const region = (id: string) => map.regions.find((r) => r.id === id)!;
const at = (id: string, year: number, level: HistoryEntry['level'] = 'colony'): PowerId[] =>
  history.regions[id].filter((e) => e.level === level && e.from <= year && year <= (e.to ?? Infinity)).map((e) => e.power);

describe('世界地図', () => {
  it('行の長さが揃い、すべての地域にマスがある', () => {
    expect(map.rows).toHaveLength(map.height);
    expect(map.rows.every((r) => r.length === map.width)).toBe(true);
    const seen = new Set(map.rows.join(''));
    const chars = new Set(['~', '.', ...map.regions.map((r) => r.ch)]);
    expect([...seen].filter((c) => !chars.has(c))).toEqual([]);
    expect(map.regions.filter((r) => !seen.has(r.ch)).map((r) => r.id)).toEqual([]);
    expect(new Set(map.regions.map((r) => r.ch)).size).toBe(map.regions.length);
  });

  it('航路は双方向で、本国から船でつなげばどの地域にも着く', () => {
    for (const r of map.regions) {
      for (const to of r.links) if (to !== 'home') expect(region(to).links, `${r.id} ${to}`).toContain(r.id);
    }
    const reached = new Set(map.regions.filter((r) => r.links.includes('home')).map((r) => r.id));
    for (const id of reached) for (const to of region(id).links) if (to !== 'home') reached.add(to);
    expect(map.regions.filter((r) => !reached.has(r.id)).map((r) => r.id)).toEqual([]);
  });

  it('現地の人びとと産物が書かれている。中国と日本は商館だけ', () => {
    for (const r of map.regions) {
      expect(r.goods, r.id).not.toBe('');
      expect(r.note, r.id).not.toMatch(/[A-Za-z]/);
      expect([1, 2, 3], r.id).toContain(r.native);
      expect([1, 2, 3], r.id).toContain(r.wealth);
      expect([1, 2, 3], r.id).toContain(r.far);
    }
    expect(map.regions.filter((r) => !r.people).map((r) => r.id)).toEqual(['azores', 'mascarene']);
    expect(map.regions.filter((r) => r.tradeOnly).map((r) => r.id)).toEqual(['macau', 'japan']);
  });
});

describe('植民地の年表', () => {
  it('すべての地域に年表があり、年の並びにおかしなところがない', () => {
    expect(Object.keys(history.regions).sort()).toEqual(map.regions.map((r) => r.id).sort());
    for (const [id, rows] of Object.entries(history.regions)) {
      for (const e of rows) {
        const label = `${id} ${e.power} ${e.from}`;
        expect(history.powers[e.power], label).toBeDefined();
        expect(e.from, label).toBeLessThanOrEqual(e.to ?? Infinity);
        expect(e.from, label).toBeGreaterThanOrEqual(region(id).known);
        if (region(id).tradeOnly) expect(e.level, label).not.toBe('colony');
        if (e.by) expect(e.to, label).toBeDefined();
        const same = rows.filter((x) => x !== e && x.power === e.power && x.from <= (e.to ?? Infinity) && e.from <= (x.to ?? Infinity));
        // 同じ国の行は重ならない（スペインの航路だけの行は、ほかの国と並ぶ）
        expect(same, label).toEqual([]);
      }
    }
  });

  it('いくつもの国が並べる地域のほかは、同じ年に植民地を持つ国は1つだけ', () => {
    for (const r of map.regions.filter((x) => !x.shared)) {
      for (let y = 1400; y <= 1900; y++) expect(at(r.id, y).length, `${r.id} ${y}`).toBeLessThanOrEqual(1);
    }
  });

  it('どの国も、行ったことのある地域までは、本国から航路がつながっている', () => {
    for (const [me, p] of Object.entries(history.powers) as [PowerId, (typeof history.powers)[PowerId]][]) {
      const broken: string[] = [];
      for (let y = p.open; y <= 1900; y++) {
        const open = new Set([
          ...historicRoutes(data.world!, me, y),
          ...map.regions.filter((r) => y >= r.known + CHART_YEARS).map((r) => r.id),
        ]);
        const reached = new Set([...open].filter((id) => region(id).links.includes('home')));
        for (const id of reached) for (const to of region(id).links) if (open.has(to)) reached.add(to);
        for (const id of open) if (!reached.has(id)) broken.push(`${me} ${y} ${id}`);
      }
      expect(broken.slice(0, 5), `${me} ${broken.length}件`).toEqual([]);
    }
  });

  it('確かめた年と合っている', () => {
    expect([at('goldcoast', 1481, 'post'), at('goldcoast', 1482, 'post')]).toEqual([[], ['portugal']]);
    expect(at('goldcoast', 1637, 'post')).toEqual(['netherlands']);
    expect([at('malabar', 1509), at('malabar', 1510)]).toEqual([[], ['portugal']]);
    expect([at('malacca', 1511), at('malacca', 1641), at('malacca', 1795)]).toEqual([['portugal'], ['netherlands'], ['england']]);
    expect([at('hormuz', 1515), at('hormuz', 1622)]).toEqual([['portugal'], []]);
    expect([at('macau', 1556, 'post'), at('macau', 1557, 'post')]).toEqual([[], ['portugal']]);
    expect([at('kongo', 1640), at('kongo', 1641), at('kongo', 1648)]).toEqual([['portugal'], ['netherlands'], ['portugal']]);
    expect([at('taiwan', 1624), at('taiwan', 1662)]).toEqual([['netherlands'], []]);
    expect([at('cape', 1652), at('cape', 1795), at('cape', 1806)]).toEqual([['netherlands'], ['england'], ['england']]);
    expect([at('ceylon', 1657), at('ceylon', 1658), at('ceylon', 1796)]).toEqual([['portugal'], ['netherlands'], ['england']]);
    expect([at('hudson', 1663), at('hudson', 1664)]).toEqual([['netherlands'], ['england']]);
    expect([at('mascarene', 1638), at('mascarene', 1710), at('mascarene', 1715), at('mascarene', 1810)]).toEqual([
      ['netherlands'], [], ['france'], ['england'],
    ]);
    expect([at('brazil_ne', 1629), at('brazil_ne', 1630), at('brazil_ne', 1654)]).toEqual([['portugal'], ['netherlands'], ['portugal']]);
    expect(at('japan', 1638, 'post')).toEqual(['portugal', 'netherlands']);
    expect(at('japan', 1639, 'post')).toEqual(['netherlands']);
    expect(at('canada', 1608)).toEqual(['france']);
    expect(at('cuba', 1700)).toEqual(['spain']);
  });

  it('同じ王をいただく年には、ほかの国どうしも争わない', () => {
    expect(history.unions).toContainEqual({ powers: ['spain', 'portugal'], from: 1580, to: 1639 });
  });
});

describe('世界のデータの検査', () => {
  const broken = (edit: (d: typeof data) => void): string[] => {
    const d = structuredClone(data);
    edit(d);
    return validateGameData(d);
  };

  it('そのままなら間違いはない', () => {
    expect(validateGameData(data)).toEqual([]);
  });

  it('知らない地域・知らない国・逆さの年・商館だけの地域の植民地を見つける', () => {
    expect(broken((d) => (d.world!.history.regions.atlantis = []))).toContain('world history: unknown region "atlantis"');
    expect(broken((d) => (d.world!.history.regions.cuba[0].power = 'sweden' as PowerId))).toContain(
      'world history cuba[0]: unknown power "sweden"',
    );
    expect(broken((d) => (d.world!.history.regions.canada[1].to = 1500))).toContain('world history canada[1]: from > to');
    expect(broken((d) => (d.world!.history.regions.macau[0].level = 'colony'))).toContain(
      'world history macau[0]: trade-only region cannot have a colony',
    );
    expect(broken((d) => (d.dynasties[0].power = 'sweden' as PowerId)).join('\n')).toContain('unknown power "sweden"');
  });
});
