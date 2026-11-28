import { describe, it, expect } from 'vitest';
import { createRng, restoreRng } from '../../src/engine/rng';

describe('rng', () => {
  it('same seed gives same sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });

  it('next is in [0,1)', () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) {
      const v = r.next();
      expect(v >= 0 && v < 1).toBe(true);
    }
  });

  it('int is inclusive', () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(r.int(1, 3));
    expect(seen.has(1)).toBe(true);
    expect(seen.has(3)).toBe(true);
  });

  it('pickWeighted respects zero weight', () => {
    const r = createRng(3);
    const items = [{ w: 0 }, { w: 1 }];
    for (let i = 0; i < 200; i++) {
      expect(r.pickWeighted(items, (t) => t.w)).toBe(items[1]);
    }
  });

  it('restore continues sequence', () => {
    const a = createRng(99);
    for (let i = 0; i < 5; i++) a.next();
    const b = restoreRng(a.state());
    for (let i = 0; i < 5; i++) expect(b.next()).toBe(a.next());
  });
});
