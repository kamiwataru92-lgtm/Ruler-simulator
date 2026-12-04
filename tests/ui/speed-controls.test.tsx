// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SpeedControls from '../../src/ui/SpeedControls';

const noop = () => {};
const controls = (busy: boolean) => (
  <SpeedControls
    playing
    speed={1}
    busy={busy}
    policiesDisabled={busy}
    onPolicies={noop}
    onTogglePlay={noop}
    onSpeed={noop}
    onNext={noop}
    onSkip10={noop}
  />
);

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'その他の操作' }));
  expect(screen.getByRole('button', { name: '10年おまかせ' })).toBeTruthy();
}
const menuItem = () => screen.queryByRole('button', { name: '10年おまかせ' });

afterEach(cleanup);

describe('the … menu', () => {
  it('closes on a pointerdown outside it, but not inside it', () => {
    render(
      <div>
        {controls(false)}
        <p>外</p>
      </div>,
    );
    openMenu();
    fireEvent.pointerDown(menuItem()!);
    expect(menuItem()).not.toBeNull();
    fireEvent.pointerDown(screen.getByText('外'));
    expect(menuItem()).toBeNull();
  });

  it('closes on Escape', () => {
    render(controls(false));
    openMenu();
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(menuItem()).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menuItem()).toBeNull();
  });

  it('closes when an event or era sheet appears', () => {
    const { rerender } = render(controls(false));
    openMenu();
    rerender(controls(true));
    expect(menuItem()).toBeNull();
  });
});
