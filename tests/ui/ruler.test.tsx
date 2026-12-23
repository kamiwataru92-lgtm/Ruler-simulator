// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { loadGameData } from '../../src/engine/data';
import RulerSprite from '../../src/ui/RulerSprite';
import { AGE_STAGES, COSTUMES, ageStage, costumeOf, rulerPixels } from '../../src/ui/ruler';

afterEach(() => cleanup());

describe('ageStage', () => {
  it.each([
    [0, 'child'], [9, 'child'], [10, 'youth'], [17, 'youth'], [18, 'adult'],
    [39, 'adult'], [40, 'middle'], [59, 'middle'], [60, 'elder'], [100, 'elder'],
  ])('%i歳 → %s', (age, stage) => expect(ageStage(age)).toBe(stage));
});

describe('costumeOf', () => {
  it.each([
    ['han', 'china', 100, 'china-early'],
    ['former-qin', 'china', 370, 'china-early'],
    ['tang', 'china', 700, 'china-tang'],
    ['song', 'china', 1000, 'china-song'],
    ['ming', 'china', 1500, 'china-ming'],
    ['joseon', 'korea', 1500, 'korea'],
    ['japan', 'japan', 900, 'japan'],
    ['rome', 'west', 100, 'rome'],
    ['france', 'west', 1499, 'west-medieval'],
    ['france', 'west', 1500, 'west-modern'],
    ['england', 'west', 1600, 'west-modern'],
  ] as const)('%s（%s）%i年 → %s', (id, region, year, costume) => {
    expect(costumeOf({ id, region }, year)).toBe(costume);
  });

  it('知らない王朝でも、その地域の服装になる', () => {
    for (const region of ['china', 'korea', 'japan', 'west'] as const) {
      expect(COSTUMES).toContain(costumeOf({ id: 'unknown', region }, 1000));
    }
  });
});

describe('rulerPixels', () => {
  it('すべての服装と年齢の組み合わせが、同じ大きさで互いに違う絵になる', () => {
    const seen = new Set<string>();
    for (const c of COSTUMES) {
      for (const stage of AGE_STAGES) {
        const px = rulerPixels(c, stage);
        expect(px).toHaveLength(38);
        expect(px.every((r) => r.length === 32)).toBe(true);
        // 足元が一番下の行に着いている
        expect(px[37].some((p) => p !== null)).toBe(true);
        seen.add(JSON.stringify(px));
      }
    }
    expect(seen.size).toBe(COSTUMES.length * AGE_STAGES.length);
  });

  it('幼年は大人より背が低い', () => {
    const top = (stage: 'child' | 'adult') => rulerPixels('korea', stage).findIndex((r) => r.some((p) => p !== null));
    expect(top('child')).toBeGreaterThan(top('adult'));
  });
});

describe('RulerSprite', () => {
  it('すべての王朝で描け、読み上げの対象にならない', () => {
    for (const d of loadGameData().dynasties) {
      const { container } = render(<RulerSprite dynasty={d} year={d.periods[0].from} age={30} />);
      const svg = container.querySelector('svg')!;
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.querySelectorAll('rect').length).toBeGreaterThan(40);
      cleanup();
    }
  });
});
