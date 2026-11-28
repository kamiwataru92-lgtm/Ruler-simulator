import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { generateRegnalName } from '../../src/engine/names';
import { createRng } from '../../src/engine/rng';
import { makeState } from '../helpers';

const data = loadGameData();
const east = data.dynasties.filter((d) => d.region !== 'west');
const realOf = (namesFile: string) => new Set(data.names[namesFile].realNames ?? []);

describe('generated names never match real rulers', () => {
  it('real-name lists cover the famous cases', () => {
    const all = new Set(['china', 'korea', 'japan'].flatMap((f) => [...realOf(f)]));
    for (const n of ['朱元璋', '趙匡胤', '李世民', '劉邦', '劉徹', '李隆基', '李成桂', '李芳遠', '睦仁', '裕仁', '明仁', '敦仁', '尊治']) {
      expect(all.has(n), n).toBe(true);
    }
  });

  it('no name buildable from the pools is a real ruler name', () => {
    for (const d of east) {
      const pool = data.names[d.namesFile];
      const real = realOf(d.namesFile);
      const built: string[] = [];
      if (d.region === 'japan') {
        for (const g of pool.given) built.push(`${g}仁`);
      } else {
        const s = d.surname ?? '';
        for (const g of pool.given) built.push(s + g);
        for (const a of pool.given) for (const b of pool.given) if (a !== b) built.push(s + a + b);
        for (const g of pool.given2 ?? []) built.push(s + g);
      }
      const hits = built.filter((n) => real.has(n));
      expect(hits, `${d.id}`).toEqual([]);
    }
  });

  it('generateRegnalName avoids real names even if a pool contains one', () => {
    const d = data.dynasties.find((x) => x.id === 'ming')!;
    const pool = { ...data.names.china, given: ['檢', '炎'], given2: ['元璋'], realNames: ['朱元璋', '朱炎'] };
    const acc = makeState().accession;
    for (let seed = 1; seed <= 300; seed++) {
      const n = generateRegnalName(d, pool, acc, createRng(seed));
      expect(['朱元璋', '朱炎']).not.toContain(n);
    }
  });
});
