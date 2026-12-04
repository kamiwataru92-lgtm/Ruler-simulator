import { describe, expect, it } from 'vitest';
import { shareText } from '../src/share';
import type { PosthumousTitle } from '../src/engine/types';
import { makeState } from './helpers';

const title: PosthumousTitle = { callName: '唐の世宗', demoted: false, verdict: 'ordinary' };

describe('shareText', () => {
  it('contains call name, reign years, rarity', () => {
    const s = makeState({
      year: 712,
      reignYear: 13,
      ending: { kind: 'assassinated', year: 712, age: 41, text: 'x' },
    });
    const t = shareText(s, title, '唐', 312);
    expect(t).toContain('唐の世宗');
    expect(t).toContain('在位12年');
    expect(t).toContain('暗殺');
    expect(t).toContain('歴代312人の君主のうちの1人');
    expect(t.split('\n').at(-1)).toBe('#王様シミュレーター');
  });
  it('omits rarity and shigo lines when absent', () => {
    const t = shareText(makeState(), title, '唐');
    expect(t).not.toContain('歴代');
    expect(t).not.toContain('諡号は');
  });
  it('includes shigo length when present', () => {
    const t = shareText(makeState(), { ...title, shigoLength: 31 }, '唐');
    expect(t).toContain('諡号は31字に達した');
  });
  it('mentions the roman fate instead of an epithet', () => {
    const r = (romanFate: PosthumousTitle['romanFate'], callName: string): string =>
      shareText(makeState(), { callName, demoted: false, verdict: 'great', romanFate }, 'ローマ帝国');
    const deified = r('deified', '神君ガイウス・セウェルス');
    expect(deified).toContain('死後の呼び名：神君ガイウス・セウェルス');
    expect(deified).toContain('神格化された');
    const damned = r('damnatio', 'ガイウス・セウェルス');
    expect(damned).toContain('記録抹殺刑');
    expect(damned).not.toContain('神格化');
    const none = r('none', 'ガイウス・セウェルス');
    expect(none).not.toContain('神格化');
    expect(none).not.toContain('記録抹殺刑');
    expect(shareText(makeState(), title, '唐')).not.toMatch(/神格化|記録抹殺刑/);
  });
});
