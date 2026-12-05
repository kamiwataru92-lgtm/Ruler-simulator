import type { Dynasty, GameEvent, GameState, Period } from '../src/engine/types';

export function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    version: 1,
    seed: 1,
    rngState: 1,
    accession: {
      dynastyId: 'tang',
      periodId: 'tang-mid',
      year: 700,
      age: 30,
      route: 'hereditary',
      ordinal: 5,
    },
    regnalName: '',
    year: 700,
    reignYear: 1,
    age: 30,
    params: { treasury: 50, military: 50, popularity: 50, court: 50, health: 50, heir: 50 },
    hidden: {
      deeds: { martial: 0, civil: 0, reform: 0, diplomacy: 0, building: 0 },
      tyranny: 0,
      misrule: 0,
    },
    flags: [],
    risks: [],
    usedEvents: [],
    pending: [],
    log: [],
    ...overrides,
  };
}

export function makePeriod(overrides: Partial<Period> = {}): Period {
  return {
    id: 'test-period',
    label: 'test',
    from: 600,
    to: 900,
    rulerCount: 10,
    avgReign: 10,
    annual: { assassination: 0.02, deposition: 0.02, war: 0.02, rebellion: 0.02, plague: 0.02, famine: 0.02 },
    startParams: { treasury: 50, military: 50, popularity: 50, court: 50, health: 50, heir: 50 },
    accessionAge: { min: 10, max: 40, mean: 20 },
    routes: { hereditary: 1 },
    stats: { survive5: 80, survive10: 60, assassinatedPct: 5, deposedPct: 5 },
    tags: [],
    sources: [],
    capitals: [{ from: 600, to: 900, name: '長安', modern: '西安' }],
    ...overrides,
  };
}

export function makeDynasty(overrides: Partial<Dynasty> = {}): Dynasty {
  return {
    id: 'tang',
    name: '唐',
    region: 'china',
    convention: 'china_byogo',
    namesFile: 'tang',
    currency: { name: '銭', unit: '貫', perPoint: 100000 },
    periods: [],
    ...overrides,
  };
}

export function makeEvent(overrides: Partial<GameEvent> = {}): GameEvent {
  return {
    id: 'ev1',
    category: 'court',
    weight: 1,
    text: 'text',
    choices: [{ id: 'a', label: 'A', result: 'r', effect: {} }],
    ...overrides,
  };
}
