import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { addressLine, capitalAt } from '../../src/engine/place';
import type { Dynasty } from '../../src/engine/types';

const data = loadGameData();
const dy = (id: string): Dynasty => data.dynasties.find((d) => d.id === id)!;

describe('capitalAt', () => {
  it('switches from 応天府 to 北京 at 1421 (明)', () => {
    expect(capitalAt(dy('ming'), 1420)?.name).toBe('応天府');
    expect(capitalAt(dy('ming'), 1421)?.name).toBe('北京');
    expect(capitalAt(dy('ming'), 1368)?.modern).toBe('南京');
  });

  it('follows the court through the periods', () => {
    expect(capitalAt(dy('tang'), 700)?.modern).toBe('洛陽');
    expect(capitalAt(dy('tang'), 750)?.name).toBe('長安');
    expect(capitalAt(dy('japan'), 720)?.name).toBe('平城京');
    expect(capitalAt(dy('japan'), 800)?.modern).toBe('京都');
    expect(capitalAt(dy('joseon'), 1393)?.name).toBe('開京');
    expect(capitalAt(dy('joseon'), 1500)?.modern).toBe('ソウル');
  });

  it('after the historical end, stays at the last capital of the last period', () => {
    expect(capitalAt(dy('ming'), 1660)?.name).toBe('北京');
    expect(capitalAt(dy('song'), 1300)?.modern).toBe(capitalAt(dy('song'), 1279)?.modern);
  });

  it('in a gap between periods, stays at the last capital before it', () => {
    // 日本: 古代は 850 まで、延喜・天暦は 897 から
    expect(capitalAt(dy('japan'), 870)?.name).toBe('平安京');
  });

  it('before the first period there is no capital', () => {
    expect(capitalAt(dy('ming'), 1300)).toBeUndefined();
  });
});

describe('addressLine', () => {
  it('shows the modern name in brackets when it differs', () => {
    expect(addressLine(dy('tang'), 650)).toBe('唐・長安（現在の西安）');
  });

  it('omits the brackets when the name is the same', () => {
    expect(addressLine(dy('france'), 1500)).toBe('フランス王国・パリ');
    expect(addressLine(dy('han'), 100)).toBe('漢・洛陽');
  });
});
