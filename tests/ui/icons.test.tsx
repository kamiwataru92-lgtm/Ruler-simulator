// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../../src/App';
import { CROWNS, applyIcon, crownSvg, loadIconChoice, saveIconChoice } from '../../src/ui/icons';

function iconHref(): string | null {
  return document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? null;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<link rel="icon" href="favicon.svg" />';
});
afterEach(() => cleanup());

describe('crown icons', () => {
  it('offers 王冠, 月桂冠 and 冕冠, each a 16×16 sprite', () => {
    expect(CROWNS.map((c) => c.label)).toEqual(['王冠', '月桂冠', '冕冠']);
    for (const c of CROWNS) {
      expect(c.grid).toHaveLength(16);
      expect(c.grid.every((r) => r.length === 16)).toBe(true);
      const svg = crownSvg(c.id);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('crispEdges');
      expect((svg.match(/<rect/g) ?? []).length).toBeGreaterThan(20);
    }
  });

  it('defaults to 王冠 and remembers the choice', () => {
    expect(loadIconChoice()).toBe('crown');
    saveIconChoice('laurel');
    expect(loadIconChoice()).toBe('laurel');
    localStorage.setItem('king-sim:icon', 'nonsense');
    expect(loadIconChoice()).toBe('crown');
  });

  it('applyIcon points the page icon at the chosen crown', () => {
    applyIcon('mianguan');
    expect(iconHref()).toBe(`data:image/svg+xml,${encodeURIComponent(crownSvg('mianguan'))}`);
  });

  it('the menu lets the player pick an icon', () => {
    render(<App />);
    const group = screen.getByRole('radiogroup', { name: 'アイコン' });
    expect(group).toBeTruthy();
    const laurel = screen.getByRole('radio', { name: '月桂冠' });
    fireEvent.click(laurel);
    expect(loadIconChoice()).toBe('laurel');
    expect((laurel as HTMLInputElement).checked).toBe(true);
    expect(iconHref()).toContain(encodeURIComponent('<svg'));
  });
});
