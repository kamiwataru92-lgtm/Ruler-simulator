import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine/rng';
import { loadGameData } from '../../src/engine/data';
import type { NamePool } from '../../src/engine/data';
import { generateEraName, generateRegnalName } from '../../src/engine/names';
import type { Accession, Dynasty } from '../../src/engine/types';

const data = loadGameData();
const tang = data.dynasties.find((d) => d.id === 'tang')!;
const rome = data.dynasties.find((d) => d.id === 'rome')!;
const acc = (d: Dynasty): Accession => ({
  dynastyId: d.id,
  periodId: d.periods[0].id,
  year: d.periods[0].from,
  age: 20,
  route: 'hereditary',
  ordinal: 5,
});

describe('generateRegnalName', () => {
  it('china name starts with surname', () => {
    for (let s = 1; s <= 50; s++) {
      const n = generateRegnalName(tang, data.names[tang.namesFile], acc(tang), createRng(s));
      expect(n.startsWith('李')).toBe(true);
      expect(n.length).toBeGreaterThanOrEqual(2);
      expect(n.length).toBeLessThanOrEqual(3);
    }
  });
  it('two-char given has no repeated char', () => {
    const pool: NamePool = { given: ['甲', '乙', '丙'] };
    for (let s = 1; s <= 50; s++) {
      const n = generateRegnalName(tang, pool, acc(tang), createRng(s));
      if (n.length === 3) expect(n[1]).not.toBe(n[2]);
    }
  });
  it('french and english kings have a name of their own country and a regnal number', () => {
    const french = new Set(data.names.france.westNames);
    const english = new Set(data.names.england.westNames);
    for (const [id, own, other] of [['france', french, english], ['england', english, french]] as const) {
      const d = data.dynasties.find((x) => x.id === id)!;
      expect(d.namesFile).toBe(id);
      for (let s = 1; s <= 100; s++) {
        const n = generateRegnalName(d, data.names[d.namesFile], acc(d), createRng(s));
        const m = n.match(/^(.+?)([1-4])世$/);
        expect(m, n).not.toBeNull();
        expect(own.has(m![1]), `${id}: ${n}`).toBe(true);
        expect(other.has(m![1]), `${id}: ${n}`).toBe(false);
      }
    }
  });
  it('roman emperors get a Latin praenomen and cognomen, no regnal number, never a real emperor name', () => {
    const pool = data.names[rome.namesFile];
    expect(rome.namesFile).toBe('rome');
    const real = new Set(pool.realNames ?? []);
    const seen = new Set<string>();
    for (let s = 1; s <= 500; s++) {
      const n = generateRegnalName(rome, pool, acc(rome), createRng(s));
      const [p, c] = n.split('・');
      expect(pool.romanPraenomina).toContain(p);
      expect(pool.romanCognomina).toContain(c);
      expect(n).not.toMatch(/世$/);
      expect(real.has(n), n).toBe(false);
      seen.add(n);
    }
    expect(seen.size).toBeGreaterThan(200);
  });
  it('no western pool mixes in Latin names for France or England', () => {
    const latin = new Set([...(data.names.rome.romanPraenomina ?? []), ...(data.names.rome.romanCognomina ?? [])]);
    for (const f of ['france', 'england']) {
      expect(data.names[f].westNames!.filter((n) => latin.has(n)), f).toEqual([]);
    }
  });
  it('japan name is one char + 仁 or two random chars, without a surname', () => {
    const jp: Dynasty = { ...tang, id: 'jp', region: 'japan', surname: undefined };
    const forms = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const n = generateRegnalName(jp, { given: ['世', '民', '和'] }, acc(jp), createRng(seed));
      expect(n).toMatch(/^([世民和]仁|[世民和]{2})$/);
      forms.add(n.endsWith('仁') ? 'jin' : 'two');
    }
    expect(forms).toEqual(new Set(['jin', 'two']));
  });
  it('is deterministic for a seed', () => {
    const p = data.names[tang.namesFile];
    expect(generateRegnalName(tang, p, acc(tang), createRng(7))).toBe(
      generateRegnalName(tang, p, acc(tang), createRng(7)),
    );
  });
  it('throws a clear error on empty pool', () => {
    expect(() => generateRegnalName(tang, { given: [] }, acc(tang), createRng(1))).toThrow(/given/);
    expect(() => generateRegnalName(rome, { given: [] }, acc(rome), createRng(1))).toThrow(
      /westNames/,
    );
  });
});

describe('generateEraName', () => {
  const pool = data.names[tang.namesFile];
  it('era name is 2 chars and avoids list', () => {
    const avoid = ['貞観', '永徽'];
    for (let s = 1; s <= 50; s++) {
      const e = generateEraName(pool, createRng(s), avoid)!;
      expect([...e]).toHaveLength(2);
      expect(new Set([...e]).size).toBe(2);
      expect(avoid).not.toContain(e);
    }
  });
  it('falls back to scanning when nearly all combinations are avoided', () => {
    const p: NamePool = { given: [], eraChars: ['甲', '乙', '丙'] };
    const all = ['甲乙', '甲丙', '乙甲', '乙丙', '丙甲'];
    expect(generateEraName(p, createRng(1), all)).toBe('丙乙');
  });
  it('returns undefined when every combination is taken', () => {
    const p: NamePool = { given: [], eraChars: ['甲', '乙'] };
    expect(generateEraName(p, createRng(1), ['甲乙', '乙甲'])).toBeUndefined();
  });
  it('west has no era name', () => {
    expect(generateEraName(data.names[rome.namesFile], createRng(1))).toBeUndefined();
  });
});
