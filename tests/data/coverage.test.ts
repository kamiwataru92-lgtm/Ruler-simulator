import { describe, expect, it } from 'vitest';
import { loadGameData, validateGameData } from '../../src/engine/data';
import type { NamePool } from '../../src/engine/data';
import { drawAccession } from '../../src/engine/draw';
import { createRng } from '../../src/engine/rng';
import type { Dynasty } from '../../src/engine/types';

const data = loadGameData();
const byId = (id: string): Dynasty => data.dynasties.find((d) => d.id === id)!;

const SIXTEEN = ['former-zhao', 'cheng-han', 'later-zhao', 'former-liang', 'former-yan', 'former-qin', 'later-yan', 'later-qin'];

const BYOGO_REQUIRED = ['founder', 'great', 'ordinary', 'tragic', 'fall'];
const SHIGO_REQUIRED = ['martial', 'civil', 'reform', 'diplomacy', 'building', 'ordinary', 'tragic', 'tyrant'];
const EPITHET_REQUIRED = [...SHIGO_REQUIRED.slice(0, 5), 'great', 'ordinary', 'tragic', 'tyrant', 'demoted'];

const nonEmpty = (xs: string[] | undefined): boolean => (xs ?? []).length > 0;
const hasKeys = (rec: Record<string, string[]> | undefined, keys: string[]): string[] =>
  keys.filter((k) => !nonEmpty(rec?.[k]));

function missingKeys(d: Dynasty, pool: NamePool): string[] {
  const miss: string[] = [];
  if (d.convention === 'west' || d.convention === 'rome') {
    if (!nonEmpty(pool.westNames) && !(nonEmpty(pool.romanPraenomina) && nonEmpty(pool.romanCognomina)))
      miss.push('westNames');
    // ローマ皇帝はあだ名ではなく神格化・記録抹殺刑で残る
    if (d.convention === 'rome') {
      if (pool.epithets !== undefined) miss.push('epithets (rome must not have)');
    } else miss.push(...hasKeys(pool.epithets, EPITHET_REQUIRED).map((k) => `epithets.${k}`));
    return miss;
  }
  if (!nonEmpty(pool.given)) miss.push('given');
  // 年号は中国の王朝と日本（大化以降）だけ。朝鮮の名前プールには年号の字を持たせない
  if (d.convention === 'korea') {
    if (pool.eraChars !== undefined) miss.push('eraChars (korea must not have)');
  } else if ((pool.eraChars ?? []).length < 2) miss.push('eraChars');
  if (!nonEmpty(pool.places)) miss.push('places');
  if (d.convention !== 'korea') miss.push(...hasKeys(pool.shigo, SHIGO_REQUIRED).map((k) => `shigo.${k}`));
  if (d.convention === 'japan' && !nonEmpty(pool.japanTsuigo)) miss.push('japanTsuigo');
  if (['china_byogo', 'china_byogo_or_era', 'korea'].includes(d.convention)) {
    miss.push(...hasKeys(pool.byogo, BYOGO_REQUIRED).map((k) => `byogo.${k}`));
  }
  if (['china_byogo', 'china_byogo_or_era'].includes(d.convention) && !nonEmpty(pool.beautyChars)) {
    miss.push('beautyChars');
  }
  return miss;
}

describe('dynasty coverage', () => {
  it('real data passes validation', () => {
    expect(validateGameData(data)).toEqual([]);
  });

  it('rome uses the roman convention; france and england keep west epithets', () => {
    expect(byId('rome').convention).toBe('rome');
    expect(byId('france').convention).toBe('west');
    expect(byId('england').convention).toBe('west');
  });

  it('at least ten dynasties across four regions', () => {
    expect(data.dynasties.length).toBeGreaterThanOrEqual(10);
    const ids = data.dynasties.map((d) => d.id);
    for (const id of ['england', 'france', 'han', 'japan', 'joseon', 'ming', 'rome', 'song', 'tang', ...SIXTEEN]) {
      expect(ids).toContain(id);
    }
    expect(new Set(data.dynasties.map((d) => d.region))).toEqual(new Set(['china', 'korea', 'japan', 'west']));
  });

  it('海へ出た5つの国がそろい、代の数え方が史実と合う', () => {
    const powers = data.dynasties.filter((d) => d.power).map((d) => [d.id, d.power]);
    expect(new Map(powers as [string, string][])).toEqual(
      new Map([
        ['spain', 'spain'],
        ['portugal', 'portugal'],
        ['netherlands', 'netherlands'],
        ['netherlands-kingdom', 'netherlands'],
        ['england', 'england'],
        ['france', 'france'],
      ]),
    );
    // ポルトガルは、スペイン王が兼ねた3代（第18〜20代）を飛ばして数える
    expect(byId('portugal').periods.map((p) => [p.from, p.ordinalStart])).toEqual([[1139, undefined], [1385, 10], [1640, 21]]);
    // スペイン王がポルトガル王を兼ねた間（1580〜1639年）と、総督のいない間（1702〜46年）は即位しない
    const drawn = (id: string, year: number) => byId(id).periods.some((p) => p.from <= year && year <= p.to);
    for (const y of [1580, 1610, 1639]) expect(drawn('portugal', y), String(y)).toBe(false);
    for (const y of [1702, 1720, 1746]) expect(drawn('netherlands', y), String(y)).toBe(false);
  });

  it('japan periods limited', () => {
    expect(byId('japan').periods.map((p) => p.label)).toEqual(['古代', '延喜・天暦の治', '建武の新政']);
  });

  it('every period has sources', () => {
    for (const d of data.dynasties) {
      for (const p of d.periods) {
        expect(p.sources.length, `${d.id}/${p.id}`).toBeGreaterThan(0);
        for (const s of p.sources) expect(s.trim().length, `${d.id}/${p.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('every dynasty has names file with required keys', () => {
    for (const d of data.dynasties) {
      const pool = data.names[d.namesFile];
      expect(pool, d.id).toBeDefined();
      expect(missingKeys(d, pool), d.id).toEqual([]);
    }
  });

  it('naming conventions and shigo lengths follow the brief', () => {
    const conv = Object.fromEntries(data.dynasties.map((d) => [d.id, [d.convention, d.shigoBaseLength]]));
    expect(conv.han[0]).toBe('china_shigo');
    for (const id of SIXTEEN) expect(conv[id][0], id).toBe('china_shigo');
    expect(conv.tang).toEqual(['china_byogo', 7]);
    expect(conv.song).toEqual(['china_byogo', 12]);
    expect(conv.ming).toEqual(['china_byogo_or_era', 16]);
    expect(conv.joseon[0]).toBe('korea');
    expect(conv.japan[0]).toBe('japan');
    for (const id of SIXTEEN) {
      const d = byId(id);
      expect(d.periods.every((p) => p.tags.includes('chaos')), id).toBe(true);
      expect(d.surname, id).toBeTruthy();
    }
    expect(new Set(SIXTEEN.map((id) => byId(id).name)).size).toBe(SIXTEEN.length);
    expect(byId('rome').periods.find((p) => p.id === 'crisis')!.tags).toContain('chaos');
  });

  it('name pools avoid titles that do not fit', () => {
    const korea = JSON.stringify(data.names.korea);
    expect(korea).not.toContain('末帝');
    const chinaByogo = Object.values(data.names.china.byogo ?? {}).flat();
    expect(chinaByogo).not.toContain('少宗');
    expect(chinaByogo).not.toContain('殤宗');
    expect(new Set(data.names.china.beautyChars).size).toBeGreaterThanOrEqual(60);
  });

  it('draw shares follow ruler counts (10,000 draws)', () => {
    const N = 10000;
    const total = data.dynasties.reduce((s, d) => s + d.periods.reduce((t, p) => t + p.rulerCount, 0), 0);
    const seen = new Map<string, number>();
    const rng = createRng(20261128);
    for (let i = 0; i < N; i++) {
      const id = drawAccession(data.dynasties, rng).dynastyId;
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    for (const d of data.dynasties) {
      const expected = d.periods.reduce((t, p) => t + p.rulerCount, 0) / total;
      expect(Math.abs((seen.get(d.id) ?? 0) / N - expected), d.id).toBeLessThanOrEqual(0.02);
    }
  });
});
