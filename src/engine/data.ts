import type { Dynasty, GameEvent, ParamKey, PosthumousTitle, DeedKey, RiskKey } from './types';

export interface NamePool {
  given: string[];
  given2?: string[];
  eraChars?: string[];
  westNames?: string[];
  byogo?: Record<string, string[]>;
  shigo?: Record<string, string[]>;
  beautyChars?: string[];
  epithets?: Record<string, string[]>;
}
// byogo / shigo / epithets のキーは PosthumousTitle['verdict'] または DeedKey
export type NamePoolKey = PosthumousTitle['verdict'] | DeedKey;

export interface GameData {
  dynasties: Dynasty[];
  names: Record<string, NamePool>;
  events: GameEvent[];
}

const modules = import.meta.glob('../data/**/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

export function loadGameData(): GameData {
  const dynasties: Dynasty[] = [];
  const names: Record<string, NamePool> = {};
  const events: GameEvent[] = [];
  for (const path of Object.keys(modules).sort()) {
    const data = modules[path].default;
    const m = /\/data\/(dynasties|names|events)\/(.+)\.json$/.exec(path);
    if (!m) continue;
    if (m[1] === 'dynasties') dynasties.push(data as Dynasty);
    else if (m[1] === 'names') names[m[2]] = data as NamePool;
    else events.push(...(data as GameEvent[]));
  }
  return { dynasties, names, events };
}

const PARAM_KEYS: ParamKey[] = ['treasury', 'military', 'popularity', 'court', 'health', 'heir'];
const RISK_KEYS: RiskKey[] = ['assassination', 'deposition', 'war', 'rebellion', 'plague', 'famine'];

export function validateGameData(d: GameData): string[] {
  const errs: string[] = [];
  const dynastyIds = new Set<string>();

  for (const dy of d.dynasties) {
    if (dynastyIds.has(dy.id)) errs.push(`dynasty ${dy.id}: duplicate id`);
    dynastyIds.add(dy.id);
    if (!(dy.namesFile in d.names)) {
      errs.push(`dynasty ${dy.id}: names file "${dy.namesFile}" not found`);
    }
    if (dy.periods.length === 0) errs.push(`dynasty ${dy.id}: no periods`);

    for (const p of dy.periods) {
      const at = `dynasty ${dy.id} period ${p.id}`;
      if (p.from > p.to) errs.push(`${at}: from > to`);
      if (!(p.rulerCount > 0)) errs.push(`${at}: rulerCount must be > 0`);
      if (p.sources.length === 0) errs.push(`${at}: sources is empty`);
      for (const k of PARAM_KEYS) {
        const v = p.startParams[k];
        if (typeof v !== 'number' || v < 0 || v > 100) {
          errs.push(`${at}: startParams.${k} out of range 0-100 (${String(v)})`);
        }
      }
      for (const k of RISK_KEYS) {
        const v = p.annual[k];
        if (typeof v !== 'number' || v < 0 || v > 1) {
          errs.push(`${at}: annual.${k} out of range 0-1 (${String(v)})`);
        }
      }
    }

    const sorted = [...dy.periods].sort((a, b) => a.from - b.from);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].from <= sorted[i - 1].to) {
        errs.push(`dynasty ${dy.id}: periods ${sorted[i - 1].id} and ${sorted[i].id} overlap`);
      }
    }
  }

  const eventIds = new Set<string>();
  for (const ev of d.events) {
    const at = `event ${ev.id}`;
    if (eventIds.has(ev.id)) errs.push(`${at}: duplicate id`);
    eventIds.add(ev.id);
    if (!(ev.weight > 0)) errs.push(`${at}: weight must be > 0`);
    if (ev.choices.length === 0) errs.push(`${at}: has no choices`);
    const choiceIds = new Set<string>();
    for (const c of ev.choices) {
      if (choiceIds.has(c.id)) errs.push(`${at}: duplicate choice id ${c.id}`);
      choiceIds.add(c.id);
    }
    for (const id of ev.dynasties ?? []) {
      if (!dynastyIds.has(id)) errs.push(`${at}: unknown dynasty "${id}"`);
    }
  }
  return errs;
}
