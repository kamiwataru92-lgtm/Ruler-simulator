import type {
  Currency,
  Dynasty,
  GameEvent,
  NamingConvention,
  ParamKey,
  Period,
  PosthumousTitle,
  DeedKey,
  RiskKey,
} from './types';

export interface NamePool {
  given: string[];
  given2?: string[];
  eraChars?: string[];
  westNames?: string[];
  byogo?: Record<string, string[]>;
  shigo?: Record<string, string[]>;
  beautyChars?: string[];
  epithets?: Record<string, string[]>;
  places?: string[];
  japanTsuigo?: string[];
  // 収録している王朝の実在の君主名。生成した名前がこれと同じなら作り直す
  realNames?: string[];
  // 実在の天皇の名（追号・漢風諡号）と即位した年。同名の天皇より後なら「後」を付ける
  realEmperorYears?: Record<string, number>;
  // ローマ皇帝の名前（個人名・家名を組み合わせる。「〇世」とは数えない）
  romanPraenomina?: string[];
  romanCognomina?: string[];
  // 実在の君主の諱（名の部分）。姓が違っても名がこれと同じなら作り直す
  realGivenNames?: string[];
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

const BYOGO_KEYS = ['founder', 'great', 'reform', 'ordinary', 'tragic', 'fall'];
const DEED_KEYS = ['martial', 'civil', 'reform', 'diplomacy', 'building'];
const SHIGO_KEYS = [...DEED_KEYS, 'ordinary', 'tragic', 'tyrant'];
const EPITHET_KEYS = [...DEED_KEYS, 'great', 'ordinary', 'tragic', 'tyrant', 'demoted'];

const PARAM_KEYS: ParamKey[] = ['treasury', 'military', 'popularity', 'court', 'health', 'heir'];
const STAT_KEYS = ['survive5', 'survive10', 'assassinatedPct', 'deposedPct'] as const;
const SURNAME_CONVENTIONS: NamingConvention[] = ['china_shigo', 'china_byogo', 'china_byogo_or_era', 'korea'];
const RISK_KEYS: RiskKey[] = ['assassination', 'deposition', 'war', 'rebellion', 'plague', 'famine'];

function checkCapitals(p: Period, at: string, errs: string[]): void {
  const caps = p.capitals ?? [];
  if (caps.length === 0) {
    errs.push(`${at}: capitals is empty`);
    return;
  }
  if (caps[0].from !== p.from) errs.push(`${at}: capitals must start at ${p.from} (${caps[0].from})`);
  const last = caps[caps.length - 1];
  if (last.to !== p.to) errs.push(`${at}: capitals must end at ${p.to} (${last.to})`);
  caps.forEach((c, i) => {
    if (!c.name || !c.modern) errs.push(`${at}: capitals[${i}] needs name and modern`);
    if (c.from > c.to) errs.push(`${at}: capitals[${i}] from > to`);
    if (i > 0 && c.from !== caps[i - 1].to + 1) {
      errs.push(`${at}: capitals[${i}] must start right after capitals[${i - 1}] (${c.from})`);
    }
  });
}

function checkCurrency(c: Currency | undefined, at: string, errs: string[]): void {
  if (!c) {
    errs.push(`${at}: currency is required`);
    return;
  }
  if (!c.name) errs.push(`${at}: currency.name is empty`);
  if (typeof c.unit !== 'string') errs.push(`${at}: currency.unit must be a string`);
  if (!(typeof c.perPoint === 'number' && c.perPoint > 0)) {
    errs.push(`${at}: currency.perPoint must be > 0 (${String(c.perPoint)})`);
  }
}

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
    checkCurrency(dy.currency, `dynasty ${dy.id}`, errs);
    if (SURNAME_CONVENTIONS.includes(dy.convention) && !dy.surname) {
      errs.push(`dynasty ${dy.id}: surname is required for ${dy.convention}`);
    }

    const off = dy.ordinalOffset;
    if (off !== undefined && !(Number.isInteger(off) && off >= 0)) {
      errs.push(`dynasty ${dy.id}: ordinalOffset must be a non-negative integer (${off})`);
    }
    const periodIds = new Set<string>();
    for (const p of dy.periods) {
      const at = `dynasty ${dy.id} period ${p.id}`;
      if (periodIds.has(p.id)) errs.push(`dynasty ${dy.id}: duplicate period id ${p.id}`);
      periodIds.add(p.id);
      if (p.from > p.to) errs.push(`${at}: from > to`);
      if (p.ordinalStart !== undefined && !(Number.isInteger(p.ordinalStart) && p.ordinalStart >= 1)) {
        errs.push(`${at}: ordinalStart must be a positive integer (${p.ordinalStart})`);
      }
      if (!(p.rulerCount > 0)) errs.push(`${at}: rulerCount must be > 0`);
      if (!(p.avgReign > 0)) errs.push(`${at}: avgReign must be > 0`);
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
      for (const k of STAT_KEYS) {
        const v = p.stats[k];
        if (typeof v !== 'number' || v < 0 || v > 100) {
          errs.push(`${at}: stats.${k} out of range 0-100 (${String(v)})`);
        }
      }
      const { min, max, mean } = p.accessionAge;
      if (!(min <= mean && mean <= max)) {
        errs.push(`${at}: accessionAge must satisfy min <= mean <= max (${min}, ${mean}, ${max})`);
      }
      checkCapitals(p, at, errs);
      if (p.currency !== undefined) checkCurrency(p.currency, at, errs);
      const routeSum = Object.values(p.routes).reduce((a, b) => a + (b ?? 0), 0);
      if (Math.abs(routeSum - 1) > 0.01) errs.push(`${at}: routes must sum to 1 (${routeSum})`);
    }

    const sorted = [...dy.periods].sort((a, b) => a.from - b.from);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].from <= sorted[i - 1].to) {
        errs.push(`dynasty ${dy.id}: periods ${sorted[i - 1].id} and ${sorted[i].id} overlap`);
      }
    }
  }

  for (const [file, pool] of Object.entries(d.names)) {
    const checks: [string, Record<string, string[]> | undefined, string[]][] = [
      ['byogo', pool.byogo, BYOGO_KEYS],
      ['shigo', pool.shigo, SHIGO_KEYS],
      ['epithets', pool.epithets, EPITHET_KEYS],
    ];
    const seenEra = new Set<string>();
    for (const c of pool.eraChars ?? []) {
      if (seenEra.has(c)) errs.push(`names ${file}: eraChars has duplicate "${c}"`);
      seenEra.add(c);
    }
    for (const [name, rec, allowed] of checks) {
      for (const k of Object.keys(rec ?? {})) {
        if (!allowed.includes(k)) errs.push(`names ${file}: ${name} has unknown key "${k}"`);
      }
    }
  }

  const periodTags = new Set(d.dynasties.flatMap((dy) => dy.periods.flatMap((p) => p.tags)));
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
    if (ev.riskKey !== undefined && !RISK_KEYS.includes(ev.riskKey)) {
      errs.push(`${at}: unknown riskKey "${String(ev.riskKey)}"`);
    }
    for (const tag of ev.periodTags ?? []) {
      if (!periodTags.has(tag)) errs.push(`${at}: periodTag "${tag}" is not used by any period`);
    }
  }
  return errs;
}
