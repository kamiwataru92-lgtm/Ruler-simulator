import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { eligibleEvents } from '../../src/engine/events';
import { newGame } from '../../src/engine/game';
import { countryInfo, endingHeadline, rulerInfo } from '../../src/engine/info';
import { posthumousTitle } from '../../src/engine/posthumous';
import { createRng } from '../../src/engine/rng';
import { fillTemplate, reword } from '../../src/engine/text';
import type { EndingKind, GameEvent } from '../../src/engine/types';
import { ENDING_LABELS, ROUTE_TEXT } from '../../src/ui/labels';
import { makeDynasty, makeState } from '../helpers';

describe('fillTemplate', () => {
  it('replaces tokens', () => {
    const s = makeState({ regnalName: '李某', eraName: '開元', year: 713, reignYear: 2, age: 28 });
    const d = makeDynasty();
    expect(fillTemplate('{dynasty}の{name}', s, d)).toBe('唐の李某');
    expect(fillTemplate('{era}{reign}年/{year}/{age}/{name}{name}', s, d)).toBe('開元2年/713/28/李某李某');
    expect(fillTemplate('{era}', makeState(), d)).toBe('');
  });

  it('国の言い換えを当ててから名前を入れる（名前は言い換えない）', () => {
    const d = makeDynasty({ words: { 陛下: '閣下' } });
    expect(fillTemplate('{name}は「陛下」と呼ばれた', makeState({ regnalName: '陛下丸' }), d)).toBe('陛下丸は「閣下」と呼ばれた');
  });
});

describe('reword（国ごとの言い換え）', () => {
  const d = makeDynasty({ words: { 王: '総督', 王子: '息子', 幼い王子: '幼い王子', 総督: '×' } });

  it('長い言葉から先に、一度だけ言い換える', () => {
    expect(reword(d, '王と王子と幼い王子')).toBe('総督と息子と幼い王子');
  });

  it('言い換えのない国ではそのまま返す', () => {
    expect(reword(makeDynasty(), '王と王子')).toBe('王と王子');
  });
});

describe('総督の国（オランダ共和国）の言い回し', () => {
  const data = loadGameData();
  const d = data.dynasties.find((x) => x.id === 'netherlands')!;
  const only = { ...data, dynasties: [d] };
  // 王や皇帝にしか使わない言葉。よその国の王の話（隣国の王・王女など）には使ってよい
  const ROYAL = /陛下|玉座|即位|譲位|退位|廃位|崩御|王太子|王冠|騎士|君主|位を譲|位を継|王の身柄|王は暴君|山を売った王|王への忠誠|王は綱/;
  const words = (e: GameEvent) => [e.text, ...e.choices.flatMap((c) => [c.label, c.result])];

  it('出てくる出来事と施策のどの文にも、王の言葉が残らない', () => {
    const s = newGame(only, 1);
    for (const p of d.periods) {
      const years = Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i);
      const seen = data.events.filter((e) => {
        const { when: _when, ...rest } = e;
        return years.some((year) => eligibleEvents({ ...s, year }, [rest], d, p).length > 0);
      });
      expect(seen.length, p.id).toBeGreaterThan(80);
      for (const e of seen) {
        for (const t of words(e)) {
          const shown = fillTemplate(t, s, d).replaceAll('幼い王子が即位した', '');
          expect(shown, e.id).not.toMatch(ROYAL);
        }
      }
    }
    for (const po of data.policies) {
      if (po.dynasties ? !po.dynasties.includes(d.id) : po.regions && !po.regions.includes('west')) continue;
      for (const t of [po.label, po.description, po.success.text, po.failure?.text ?? '']) {
        expect(fillTemplate(t, s, d), po.id).not.toMatch(ROYAL);
      }
    }
  });

  it('即位の記録・人物の欄・国の欄・終わり方も総督の言葉になる', () => {
    const s = newGame(only, 3);
    const p = d.periods.find((x) => x.id === s.accession.periodId)!;
    expect(fillTemplate(s.log[0].text, s, d)).toBe(`オランダ共和国の第${s.accession.ordinal}代総督に就いた。`);
    for (const row of [...rulerInfo(s, d, p), ...countryInfo(s, d, p)]) {
      expect(`${row.label}${row.value}`).not.toMatch(ROYAL);
    }
    for (const kind of Object.keys(ENDING_LABELS) as EndingKind[]) {
      const h = endingHeadline({ ...s, ending: { kind, year: s.year + 5, age: 40, text: '' } }, d);
      expect(h.title, kind).not.toMatch(ROYAL);
      expect(reword(d, ENDING_LABELS[kind]), kind).not.toMatch(ROYAL);
    }
    for (const t of Object.values(ROUTE_TEXT)) expect(reword(d, t)).not.toMatch(ROYAL);
    const natural = endingHeadline({ ...s, ending: { kind: 'natural', year: s.year + 5, age: 70, text: '' } }, d);
    expect(natural.title).toBe(`${s.regnalName}は世を去った`);
  });

  it('死後の呼び名は「〜公」になる', () => {
    const s = newGame(only, 5);
    for (const kind of ['natural', 'deposed', 'assassinated'] as EndingKind[]) {
      for (const tyranny of [0, 60]) {
        const t = posthumousTitle(
          { ...s, hidden: { ...s.hidden, tyranny }, ending: { kind, year: s.year + 5, age: 40, text: '' } },
          d,
          data.names[d.namesFile],
          createRng(7),
        );
        expect(t.callName, `${kind} ${tyranny}`).toMatch(/公$/);
      }
    }
  });

  it('隣の国の王子まで息子にしない', () => {
    const ev = data.events.find((e) => e.id === 'gen-diplomacy-009')!;
    expect(reword(d, ev.text)).toBe(ev.text);
  });
});
