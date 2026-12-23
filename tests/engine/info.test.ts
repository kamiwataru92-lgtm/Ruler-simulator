import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { countryInfo, endingHeadline, heirText, rulerInfo, stateSummary } from '../../src/engine/info';
import type { Dynasty, EndingKind, Params } from '../../src/engine/types';
import { makeState } from '../helpers';

const data = loadGameData();
const tang = data.dynasties.find((d) => d.id === 'tang') as Dynasty;
const tangMid = tang.periods.find((p) => p.id === 'mid')!;

const params = (o: Partial<Params> = {}): Params => ({
  treasury: 60,
  military: 60,
  popularity: 60,
  court: 60,
  health: 60,
  heir: 60,
  ...o,
});

describe('heirText', () => {
  it.each([
    [0, '後継者なし'],
    [19, '後継者なし'],
    [20, '幼い後継者がいる'],
    [44, '幼い後継者がいる'],
    [45, '後継者がいる'],
    [69, '後継者がいる'],
    [70, '有力な後継者がいる'],
    [100, '有力な後継者がいる'],
  ])('%i → %s', (v, t) => {
    expect(heirText(v)).toBe(t);
  });
});

describe('stateSummary', () => {
  it('mentions the two lowest and the highest', () => {
    const t = stateSummary(params({ treasury: 10, court: 20, military: 90 }));
    expect(t).toContain('国庫');
    expect(t).toContain('臣下');
    expect(t).toContain('軍');
    expect(t).not.toContain('民');
    expect(t).not.toContain('後継者');
  });

  it('matches the example wording', () => {
    expect(stateSummary(params({ treasury: 10, court: 20, military: 90 }))).toBe(
      '国庫は底をつき、臣下は離反しかけている。軍だけは精強だ。',
    );
  });

  it('wording follows the thresholds', () => {
    expect(stateSummary(params({ treasury: 24 }))).toContain('底をつき');
    expect(stateSummary(params({ treasury: 25 }))).not.toContain('底をつき');
    expect(stateSummary(params({ treasury: 44 }))).toContain('心もとな');
    expect(stateSummary(params({ treasury: 45 }))).not.toContain('心もとな');
    expect(stateSummary(params({ health: 30, heir: 30, military: 75 }))).toContain('軍だけは精強だ');
    expect(stateSummary(params({ health: 30, heir: 30, military: 74 }))).not.toContain('精強');
  });

  it('touches every param when it is the lowest', () => {
    const words: Record<keyof Params, string> = {
      treasury: '国庫',
      military: '軍',
      popularity: '民',
      court: '臣下',
      health: '体',
      heir: '後継者',
    };
    for (const k of Object.keys(words) as (keyof Params)[]) {
      expect(stateSummary(params({ [k]: 5 })), k).toContain(words[k]);
    }
  });

  it('is deterministic and short', () => {
    const p = params({ popularity: 30, health: 15, heir: 80 });
    expect(stateSummary(p)).toBe(stateSummary({ ...p }));
    expect(stateSummary(p).split('。').filter(Boolean).length).toBeLessThanOrEqual(2);
  });
});

describe('rulerInfo', () => {
  const s = makeState({
    regnalName: '李某',
    eraName: '元和',
    reignYear: 12,
    accession: { dynastyId: 'tang', periodId: 'mid', year: 780, age: 12, route: 'hereditary', ordinal: 9 },
    params: params({ heir: 50 }),
  });

  it('lists name, era, ordinal, accession, reign and heir', () => {
    const rows = rulerInfo(s, tang, tangMid);
    const v = Object.fromEntries(rows.map((r) => [r.label, r.value]));
    expect(rows.map((r) => r.label)).toEqual(['名前', '元号', '代', '即位', '在位', '後継者']);
    expect(v['名前']).toBe('李某');
    expect(v['元号']).toBe('元和');
    expect(v['代']).toBe('第9代');
    expect(v['即位']).toBe('世襲・12歳で即位');
    expect(v['在位']).toBe(`12年目（この時代の平均 ${tangMid.avgReign}年）`);
    expect(v['後継者']).toBe('後継者がいる');
  });

  it('shows the regent row only while there is a regent', () => {
    expect(rulerInfo(s, tang, tangMid).some((r) => r.label === '摂政')).toBe(false);
    const withRegent = rulerInfo({ ...s, flags: ['regent'] }, tang, tangMid);
    expect(withRegent.some((r) => r.label === '摂政')).toBe(true);
  });

  it('omits the era row when there is no era', () => {
    expect(rulerInfo({ ...s, eraName: undefined }, tang, tangMid).some((r) => r.label === '元号')).toBe(false);
  });
});

describe('countryInfo', () => {
  it('lists dynasty, capital, rulers, assassination/deposition and state', () => {
    const s = makeState({ year: 790, params: params({ treasury: 10, court: 20, military: 90 }) });
    const v = Object.fromEntries(countryInfo(s, tang, tangMid).map((r) => [r.label, r.value]));
    expect(v['王朝・時代']).toBe(`唐・${tangMid.label}`);
    expect(v['都']).toBe('長安（現在の西安）');
    expect(v['この時代の君主']).toBe(`${tangMid.rulerCount}人・平均在位${tangMid.avgReign}年`);
    expect(v['暗殺・廃位']).toBe(`暗殺${tangMid.stats.assassinatedPct}%・廃位${tangMid.stats.deposedPct}%`);
    expect(v['国の状態']).toBe('国庫は底をつき、臣下は離反しかけている。軍だけは精強だ。');
  });
});

describe('endingHeadline', () => {
  const cases: [EndingKind, string][] = [
    ['natural', '崩御した'],
    ['illness', '病に倒れた'],
    ['assassinated', '暗殺された'],
    ['deposed', '廃位された'],
    ['battle', '戦死した'],
    ['fall', '国とともに滅んだ'],
    ['abdicated', '退位した'],
  ];
  it.each(cases)('%s', (kind, verb) => {
    const s = makeState({
      regnalName: '李某',
      accession: { dynastyId: 'tang', periodId: 'mid', year: 780, age: 20, route: 'hereditary', ordinal: 9 },
      year: 795,
      ending: { kind, year: 795, age: 35, text: '' },
    });
    expect(endingHeadline(s, tang)).toEqual({ title: `李某は${verb}`, sub: '在位15年・享年35歳' });
  });
});
