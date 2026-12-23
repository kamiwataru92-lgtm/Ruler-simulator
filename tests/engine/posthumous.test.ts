import { describe, expect, it } from 'vitest';
import { judgeVerdict, posthumousTitle, titleOf } from '../../src/engine/posthumous';
import { createRng, restoreRng } from '../../src/engine/rng';
import { loadGameData, type NamePool } from '../../src/engine/data';
import type { DeedKey, EndingKind, GameState } from '../../src/engine/types';
import { makeDynasty, makeState } from '../helpers';
import china from '../../src/data/names/china.json';
import west from '../../src/data/names/france.json';

const cn = china as NamePool;
const wp = west as NamePool;
const tang = makeDynasty({ shigoBaseLength: 7 });
const france = makeDynasty({ id: 'france', name: 'フランス', region: 'west', convention: 'west', namesFile: 'france' });
const rome = makeDynasty({ id: 'rome', name: 'ローマ帝国', region: 'west', convention: 'rome', namesFile: 'rome' });

function st(o: {
  ending?: EndingKind;
  age?: number;
  tyranny?: number;
  misrule?: number;
  deeds?: Partial<Record<DeedKey, number>>;
  route?: GameState['accession']['route'];
  ordinal?: number;
  regnalName?: string;
  eraName?: string;
  years?: number; // 在位年数（崩御年 − 即位年）
}): GameState {
  const base = makeState();
  const age = o.age ?? 40;
  return makeState({
    age,
    regnalName: o.regnalName ?? '',
    eraName: o.eraName,
    accession: { ...base.accession, route: o.route ?? 'hereditary', ordinal: o.ordinal ?? 5, year: 700 - (o.years ?? 1) },
    hidden: {
      deeds: { ...base.hidden.deeds, ...o.deeds },
      tyranny: o.tyranny ?? 0,
      misrule: o.misrule ?? 0,
    },
    ending: { kind: o.ending ?? 'natural', year: 700, age, text: '' },
  });
}

describe('judgeVerdict', () => {
  it('orders verdicts', () => {
    expect(judgeVerdict(st({ ending: 'deposed' }))).toBe('demoted');
    expect(judgeVerdict(st({ tyranny: 80 }))).toBe('demoted');
    expect(judgeVerdict(st({ tyranny: 50 }))).toBe('tyrant');
    expect(judgeVerdict(st({ ending: 'battle' }))).toBe('tragic');
    expect(judgeVerdict(st({ ending: 'fall' }))).toBe('tragic');
    expect(judgeVerdict(st({ ending: 'assassinated' }))).toBe('tragic');
    expect(judgeVerdict(st({ age: 19 }))).toBe('tragic');
    expect(judgeVerdict(st({ deeds: { martial: 60 } }))).toBe('great');
    expect(judgeVerdict(st({ deeds: { martial: 60 }, tyranny: 20, misrule: 10 }))).toBe('ordinary');
    expect(judgeVerdict(st({ deeds: { martial: 59 } }))).toBe('ordinary');
  });

  it('reigns up to 15 years are judged on the raw scores', () => {
    expect(judgeVerdict(st({ years: 10, tyranny: 60 }))).toBe('tyrant');
    expect(judgeVerdict(st({ years: 15, tyranny: 50 }))).toBe('tyrant');
  });

  it('long reigns are judged per 15 years, so longevity alone does not make a tyrant', () => {
    expect(judgeVerdict(st({ years: 50, tyranny: 60 }))).toBe('ordinary');
    expect(judgeVerdict(st({ years: 50, tyranny: 200 }))).toBe('tyrant');
    expect(judgeVerdict(st({ years: 50, tyranny: 300 }))).toBe('demoted');
    expect(judgeVerdict(st({ years: 45, deeds: { civil: 60 }, tyranny: 50, misrule: 30 }))).toBe('great');
    expect(judgeVerdict(st({ years: 45, deeds: { civil: 60 }, tyranny: 60, misrule: 30 }))).toBe('ordinary');
  });
});

describe('posthumousTitle', () => {
  it('deposed is demoted with no byogo', () => {
    const t = posthumousTitle(st({ ending: 'deposed' }), tang, cn, createRng(1));
    expect(t.demoted).toBe(true);
    expect(t.verdict).toBe('demoted');
    expect(t.byogo).toBeUndefined();
    expect(t.shigo).toBeUndefined();
    expect(t.fullShigo).toBeUndefined();
  });

  it('tyrant gets bad single char', () => {
    for (let i = 1; i < 30; i++) {
      const t = posthumousTitle(st({ tyranny: 60 }), tang, cn, createRng(i));
      expect(['煬', '厲', '幽', '霊']).toContain(t.shigo);
      expect(t.byogo).toBeUndefined();
      expect(t.fullShigo).toBeUndefined();
      expect(t.demoted).toBe(false);
      expect(t.callName).toBe(`唐の${t.shigo}帝`);
    }
  });

  it('founder only gets taizu', () => {
    for (let i = 1; i < 30; i++) {
      const t = posthumousTitle(st({ route: 'founder', ordinal: 1 }), tang, cn, createRng(i));
      expect(['太祖', '高祖']).toContain(t.byogo);
      const g = posthumousTitle(st({ ordinal: 5, deeds: { martial: 70 } }), tang, cn, createRng(i));
      expect(g.verdict).toBe('great');
      expect(['太祖', '高祖', '太宗']).not.toContain(g.byogo);
      const o = posthumousTitle(st({ ordinal: 5 }), tang, cn, createRng(i));
      expect(['太祖', '高祖']).not.toContain(o.byogo);
    }
  });

  it('taizong only at ordinal 2', () => {
    const seen = new Set<string>();
    for (let i = 1; i < 200; i++) {
      seen.add(posthumousTitle(st({ ordinal: 2, deeds: { civil: 70 } }), tang, cn, createRng(i)).byogo ?? '');
    }
    expect(seen.has('太宗')).toBe(true);
  });

  it('fall gives fall-line byogo', () => {
    for (let i = 1; i < 30; i++) {
      const t = posthumousTitle(st({ ending: 'fall' }), tang, cn, createRng(i));
      expect(cn.byogo!.fall).toContain(t.byogo);
    }
  });

  it('child death is 殤', () => {
    const t = posthumousTitle(st({ age: 12, ending: 'illness' }), tang, cn, createRng(3));
    expect(t.verdict).toBe('tragic');
    expect(t.shigo).toBe('殤');
  });

  it('long shigo grows with merit', () => {
    const lo = posthumousTitle(st({ deeds: { martial: 20 } }), tang, cn, createRng(1));
    const hi = posthumousTitle(st({ deeds: { martial: 80 } }), tang, cn, createRng(1));
    expect(lo.shigoLength).toBe(9);
    expect(hi.shigoLength! - lo.shigoLength!).toBe(6);
  });

  it('long shigo ends with 皇帝 and has no duplicate chars', () => {
    for (let i = 1; i < 30; i++) {
      const t = posthumousTitle(st({ deeds: { civil: 90, reform: 20 } }), tang, cn, createRng(i));
      const f = t.fullShigo!;
      expect(f.endsWith('皇帝')).toBe(true);
      expect(f.length).toBe(t.shigoLength);
      const body = [...f.slice(0, -2)];
      expect(new Set(body).size).toBe(body.length);
    }
  });

  it('no fullShigo without shigoBaseLength', () => {
    const t = posthumousTitle(st({}), makeDynasty(), cn, createRng(1));
    expect(t.fullShigo).toBeUndefined();
  });

  it('han uses shigo call name', () => {
    const han = makeDynasty({ id: 'han', name: '漢', convention: 'china_shigo' });
    const t = posthumousTitle(st({ deeds: { martial: 70 } }), han, cn, createRng(1));
    expect(t.callName).toMatch(/^漢の.帝$/);
    expect(t.fullShigo).toBeUndefined();
  });

  it('china_byogo callName and era suffix', () => {
    const t = posthumousTitle(st({}), tang, cn, createRng(1));
    expect(t.callName).toBe(`唐の${t.byogo}`);
    const ming = makeDynasty({ name: '明', convention: 'china_byogo_or_era', shigoBaseLength: 17 });
    const m = posthumousTitle(st({ eraName: '嘉靖' }), ming, cn, createRng(1));
    expect(m.callName).toBe(`明の${m.byogo}（嘉靖帝）`);
  });

  it('demoted china callName', () => {
    for (let i = 1; i < 30; i++) {
      const t = posthumousTitle(st({ ending: 'deposed' }), tang, cn, createRng(i));
      expect(t.callName).toMatch(/^唐の(廃帝|少帝)$|^(海陵|東昏|臨海|[^\s]+)(王|公|侯)$/);
    }
    const t = posthumousTitle(st({ tyranny: 90 }), tang, cn, createRng(2));
    expect(t.callName).toMatch(/^唐の(廃帝|少帝)$|侯$/);
  });

  it('korea uses byogo, demoted gets 君', () => {
    const kor = makeDynasty({ name: '朝鮮', region: 'korea', convention: 'korea' });
    const t = posthumousTitle(st({}), kor, cn, createRng(1));
    expect(t.callName).toBe(`朝鮮の${t.byogo}`);
    const d = posthumousTitle(st({ ending: 'deposed' }), kor, cn, createRng(1));
    expect(d.callName).toMatch(/君$/);
    const ty = posthumousTitle(st({ tyranny: 60 }), kor, cn, createRng(1));
    expect(ty.callName).toMatch(/君$/);
  });

  it('japan uses tenno names', () => {
    const jp = makeDynasty({ name: '日本', region: 'japan', convention: 'japan' });
    const pool: NamePool = { ...cn, japanTsuigo: ['醍醐', '村上'] };
    const o = posthumousTitle(st({}), jp, pool, createRng(1));
    expect(o.callName).toMatch(/^(醍醐|村上)天皇$/);
    const g = posthumousTitle(st({ deeds: { martial: 70 } }), jp, pool, createRng(1));
    expect(g.callName).toMatch(/^.+天皇$/);
    const d = posthumousTitle(st({ ending: 'deposed' }), jp, pool, createRng(1));
    expect(d.callName).toMatch(/廃帝$/);
  });

  describe('japan: 後 for a name already used by an earlier real emperor', () => {
    const jp = makeDynasty({ name: '日本', region: 'japan', convention: 'japan' });
    const at = (year: number, o: Parameters<typeof st>[0] = {}): GameState => {
      const s = st(o);
      return { ...s, accession: { ...s.accession, year } };
    };
    const years = { 陽成: 876, 醍醐: 897, 後醍醐: 1318, 村上: 946, 後村上: 1339, 桓武: 781 };

    it('adds 後 only when the ruler acceded after the real emperor of that name', () => {
      const pool: NamePool = { ...cn, japanTsuigo: ['陽成'], realEmperorYears: years };
      expect(posthumousTitle(at(900), jp, pool, createRng(1)).callName).toBe('後陽成天皇');
      expect(posthumousTitle(at(850), jp, pool, createRng(1)).callName).toBe('陽成天皇');
      expect(posthumousTitle(at(876), jp, pool, createRng(1)).callName).toBe('陽成天皇');
    });

    it('re-picks when the 後 name is also taken by an earlier real emperor', () => {
      const pool: NamePool = { ...cn, japanTsuigo: ['醍醐', '村上'], realEmperorYears: years };
      for (let seed = 1; seed <= 50; seed++) {
        // 1334年の即位：醍醐・後醍醐はどちらも先に実在するので使えない。村上は先にあるが後村上(1339)はまだ
        expect(posthumousTitle(at(1334), jp, pool, createRng(seed)).callName).toBe('後村上天皇');
      }
    });

    it('applies to the two-character names of great emperors too', () => {
      const pool: NamePool = {
        ...cn,
        japanTsuigo: ['醍醐'],
        shigo: { martial: ['桓'], ordinary: ['武'] },
        realEmperorYears: years,
      };
      const g = posthumousTitle(at(800, { deeds: { martial: 70 } }), jp, pool, createRng(1));
      expect(g.callName).toBe('後桓武天皇');
    });

    it('falls back to the personal name when every candidate is taken', () => {
      const pool: NamePool = { ...cn, japanTsuigo: ['醍醐'], realEmperorYears: years };
      const s = at(1334, { regnalName: '瑞仁' });
      expect(posthumousTitle(s, jp, pool, createRng(1)).callName).toBe('瑞仁天皇');
    });
  });

  it('west epithet reflects verdict', () => {
    const base = { regnalName: 'シャルル9世' };
    const t = posthumousTitle(st({ ...base, tyranny: 60 }), france, wp, createRng(1));
    expect(wp.epithets!.tyrant).toContain(t.epithet);
    expect(t.callName).toBe(`シャルル9世 ${t.epithet}`);
    const d = posthumousTitle(st({ ...base, ending: 'deposed' }), france, wp, createRng(1));
    expect(wp.epithets!.demoted).toContain(d.epithet);
    expect(d.demoted).toBe(true);
    const g = posthumousTitle(st({ ...base, deeds: { martial: 70 } }), france, wp, createRng(1));
    expect(g.verdict).toBe('great');
    expect(wp.epithets!.martial ?? wp.epithets!.great).toContain(g.epithet);
  });

  describe('海外を広げた君主の渾名', () => {
    const names = (o: Parameters<typeof st>[0], voyages: number) =>
      new Set(Array.from({ length: 200 }, (_, i) => posthumousTitle(st({ regnalName: 'シャルル9世', ...o }), france, wp, createRng(i + 1), voyages).epithet!));
    const sea = wp.epithets!.voyage;
    const some = (got: Set<string>) => sea.some((x) => got.has(x));

    it('3か所以上を広げた名君と普通の君主には、航海の渾名も付くことがある', () => {
      for (const o of [{ deeds: { martial: 70 } }, {}]) {
        const got = names(o, 3);
        expect(some(got)).toBe(true);
        expect([...got].some((x) => !sea.includes(x))).toBe(true); // いつも航海王になるわけではない
        expect(some(names(o, 2))).toBe(false);
      }
    });

    it('暴君・廃位・悲劇の君主の渾名は変わらない', () => {
      for (const o of [{ tyranny: 60 }, { ending: 'deposed' as const }, { ending: 'battle' as const }]) expect(some(names(o, 9))).toBe(false);
    });

    it('titleOf は、治世のあいだに広げた数を数えて渾名を選ぶ', () => {
      const data = loadGameData();
      const spain = data.dynasties.find((x) => x.id === 'spain')!;
      const held = Object.fromEntries(['java', 'moluccas', 'bengal', 'ceylon'].map((id) => [id, { level: 'colony' as const }]));
      const end = (rngState: number, extra: boolean): GameState => ({
        ...st({}),
        regnalName: 'フェリペ2世',
        rngState,
        year: 1580,
        accession: { ...makeState().accession, dynastyId: 'spain', periodId: 'habsburg', year: 1579 },
        ending: { kind: 'natural', year: 1580, age: 40, text: '' },
        world: { routes: [], rule: 'normal', unrest: 0, victims: 0, owners: {}, held: extra ? held : {} },
      });
      const pool = data.names[spain.namesFile];
      const got = (extra: boolean) => Array.from({ length: 60 }, (_, i) => titleOf(end(i + 1, extra), data));
      expect(got(true).some((t) => pool.epithets!.voyage.includes(t.epithet!))).toBe(true);
      expect(got(false).some((t) => pool.epithets!.voyage.includes(t.epithet!))).toBe(false);
      // 海外を広げていなければ、これまでと同じ名前になる
      const s = end(7, false);
      expect(titleOf(s, data)).toEqual(posthumousTitle(s, spain, pool, restoreRng(s.rngState)));
    });
  });

  describe('roman emperors get a posthumous fate instead of an epithet', () => {
    const base = { regnalName: 'ガイウス・セウェルス' };
    it('great → deified as 神君', () => {
      const t = posthumousTitle(st({ ...base, deeds: { civil: 70 } }), rome, wp, createRng(1));
      expect(t.verdict).toBe('great');
      expect(t.romanFate).toBe('deified');
      expect(t.callName).toBe('神君ガイウス・セウェルス');
      expect(t.epithet).toBeUndefined();
    });
    it('ordinary and tragic → nothing', () => {
      for (const o of [st(base), st({ ...base, ending: 'assassinated' })]) {
        const t = posthumousTitle(o, rome, wp, createRng(1));
        expect(['ordinary', 'tragic']).toContain(t.verdict);
        expect(t.romanFate).toBe('none');
        expect(t.callName).toBe('ガイウス・セウェルス');
        expect(t.epithet).toBeUndefined();
      }
    });
    it('tyrant and demoted → damnatio memoriae', () => {
      const t = posthumousTitle(st({ ...base, tyranny: 60 }), rome, wp, createRng(1));
      expect(t.verdict).toBe('tyrant');
      expect(t.romanFate).toBe('damnatio');
      expect(t.callName).toBe('ガイウス・セウェルス');
      const d = posthumousTitle(st({ ...base, ending: 'deposed' }), rome, wp, createRng(1));
      expect(d.verdict).toBe('demoted');
      expect(d.demoted).toBe(true);
      expect(d.romanFate).toBe('damnatio');
      expect(d.callName).toBe('ガイウス・セウェルス');
      expect(d.epithet).toBeUndefined();
    });
    it('france keeps epithets and has no roman fate', () => {
      const t = posthumousTitle(st({ regnalName: 'シャルル9世' }), france, wp, createRng(1));
      expect(t.romanFate).toBeUndefined();
      expect(t.epithet).toBeDefined();
    });
  });
});
