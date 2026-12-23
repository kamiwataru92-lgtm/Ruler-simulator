import type {
  Currency,
  Dynasty,
  GameEvent,
  NamingConvention,
  ParamKey,
  Period,
  Policy,
  PolicyCategory,
  PolicyOutcome,
  PosthumousTitle,
  Region,
  DeedKey,
  RiskKey,
  MapData,
  Territory,
  WorldHistory,
  WorldMap,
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
  policies: Policy[];
  maps: Record<string, MapData>;
  territories: Record<string, Territory>; // 王朝 id ごと
  world?: { map: WorldMap; history: WorldHistory };
}

const modules = import.meta.glob('../data/**/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

export function loadGameData(): GameData {
  const dynasties: Dynasty[] = [];
  const names: Record<string, NamePool> = {};
  const events: GameEvent[] = [];
  const policies: Policy[] = [];
  const maps: Record<string, MapData> = {};
  const territories: Record<string, Territory> = {};
  const world: Record<string, unknown> = {};
  for (const path of Object.keys(modules).sort()) {
    const data = modules[path].default;
    const m = /\/data\/(dynasties|names|events|policies|maps|territories|world)\/(.+)\.json$/.exec(path);
    if (!m) continue;
    if (m[1] === 'dynasties') dynasties.push(data as Dynasty);
    else if (m[1] === 'names') names[m[2]] = data as NamePool;
    else if (m[1] === 'maps') maps[m[2]] = data as MapData;
    else if (m[1] === 'territories') territories[m[2]] = data as Territory;
    else if (m[1] === 'world') world[m[2]] = data;
    else if (m[1] === 'policies') policies.push(...(data as Policy[]));
    else events.push(...(data as GameEvent[]));
  }
  return { dynasties, names, events, policies, maps, territories, world: world as unknown as GameData['world'] };
}

const BYOGO_KEYS = ['founder', 'great', 'reform', 'ordinary', 'tragic', 'fall'];
const DEED_KEYS = ['martial', 'civil', 'reform', 'diplomacy', 'building'];
const SHIGO_KEYS = [...DEED_KEYS, 'ordinary', 'tragic', 'tyrant'];
const EPITHET_KEYS = [...DEED_KEYS, 'great', 'ordinary', 'tragic', 'tyrant', 'demoted', 'voyage'];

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

function checkWorld({ map, history }: NonNullable<GameData['world']>, errs: string[]): void {
  const regions = new Map(map.regions.map((r) => [r.id, r]));
  for (const id of regions.keys()) if (!history.regions[id]) errs.push(`world history: no entries for "${id}"`);
  for (const [id, rows] of Object.entries(history.regions)) {
    const region = regions.get(id);
    if (!region) {
      errs.push(`world history: unknown region "${id}"`);
      continue;
    }
    rows.forEach((e, i) => {
      const at = `world history ${id}[${i}]`;
      if (!(e.power in history.powers)) errs.push(`${at}: unknown power "${e.power}"`);
      if (e.to !== undefined && e.from > e.to) errs.push(`${at}: from > to`);
      if (e.by !== undefined && e.to === undefined) errs.push(`${at}: by needs to`);
      if (region.tradeOnly && e.level === 'colony') errs.push(`${at}: trade-only region cannot have a colony`);
    });
  }
}

function checkEventWorld(ev: GameEvent, d: GameData, at: string, errs: string[]): void {
  const w = ev.when?.world;
  if (!w) {
    // 世界地図のない君主に出ると、海への効果が空振りする
    if (ev.choices.some((c) => c.effect.world)) errs.push(`${at}: effect.world needs when.world`);
    return;
  }
  const regions = new Map(d.world?.map.regions.map((r) => [r.id, r]));
  const opened = ev.choices.flatMap((c) => c.effect.world?.routes ?? []);
  for (const id of [...(w.holds ?? []), ...(w.colonyIn ?? []), ...(w.unopened ?? []), ...opened]) {
    if (!regions.has(id)) errs.push(`${at}: unknown world region "${id}"`);
  }
  for (const id of w.colonyIn ?? []) {
    if (regions.get(id)?.tradeOnly) errs.push(`${at}: trade-only region "${id}" can never be a colony`);
  }
  for (const k of ['colonies', 'posts', 'unrest'] as const) {
    const r = w[k];
    if (r && r[0] > r[1]) errs.push(`${at}: world.${k} min > max`);
  }
}

function checkEventLand(ev: GameEvent, d: GameData, at: string, errs: string[]): void {
  const lose = ev.choices.flatMap((c) => c.effect.land?.lose ?? []);
  const own = ev.when?.land?.own;
  if (lose.length > 0 && !own) errs.push(`${at}: effect.land needs when.land`);
  const ids = [...lose, ...(own ?? [])];
  if (ids.length === 0) return;
  if (!ev.dynasties) errs.push(`${at}: provinces need dynasties`);
  for (const dy of ev.dynasties ?? []) {
    const provinces = d.maps[d.territories[dy]?.map]?.provinces ?? [];
    for (const id of new Set(ids)) if (!provinces.some((p) => p.id === id)) errs.push(`${at}: unknown province "${id}" for ${dy}`);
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
    if (dy.power !== undefined && !(d.world && dy.power in d.world.history.powers)) {
      errs.push(`dynasty ${dy.id}: unknown power "${dy.power}"`);
    }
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
      if (p.mortality !== undefined && !(p.mortality > 0)) errs.push(`${at}: mortality must be > 0 (${p.mortality})`);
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
    for (const id of [...(ev.dynasties ?? []), ...(ev.notDynasties ?? [])]) {
      if (!dynastyIds.has(id)) errs.push(`${at}: unknown dynasty "${id}"`);
    }
    if (ev.minYear !== undefined && ev.maxYear !== undefined && ev.minYear > ev.maxYear) {
      errs.push(`${at}: minYear > maxYear`);
    }
    if (ev.riskKey !== undefined && !RISK_KEYS.includes(ev.riskKey)) {
      errs.push(`${at}: unknown riskKey "${String(ev.riskKey)}"`);
    }
    for (const tag of ev.periodTags ?? []) {
      if (!periodTags.has(tag)) errs.push(`${at}: periodTag "${tag}" is not used by any period`);
    }
    checkEventWorld(ev, d, at, errs);
    checkEventLand(ev, d, at, errs);
  }

  if (d.world) checkWorld(d.world, errs);

  const policyIds = new Set<string>();
  for (const po of d.policies) {
    const at = `policy ${po.id}`;
    if (policyIds.has(po.id)) errs.push(`${at}: duplicate id`);
    policyIds.add(po.id);
    checkPolicy(po, at, dynastyIds, periodTags, errs);
  }
  return errs;
}

const POLICY_CATEGORIES: PolicyCategory[] = ['war', 'holdings', 'build', 'domestic', 'diplomacy', 'court'];
const REGIONS: Region[] = ['china', 'korea', 'japan', 'west'];
// 治世が終わりうる施策は名前で予告する
const ENDING_MARKS = ['（命がけ）', '（退位）'];

function checkPolicy(po: Policy, at: string, dynastyIds: Set<string>, periodTags: Set<string>, errs: string[]): void {
  if (!po.id) errs.push(`${at}: id is empty`);
  if (!po.label) errs.push(`${at}: label is empty`);
  if (!po.description) errs.push(`${at}: description is empty`);
  if (!POLICY_CATEGORIES.includes(po.category)) errs.push(`${at}: unknown category "${String(po.category)}"`);
  if (!(typeof po.cost === 'number' && Number.isInteger(po.cost) && po.cost >= 0 && po.cost <= 100)) {
    errs.push(`${at}: cost must be an integer in [0, 100] (${String(po.cost)})`);
  }
  if (!(Number.isInteger(po.cooldown) && po.cooldown >= 1)) {
    errs.push(`${at}: cooldown must be an integer >= 1 (${String(po.cooldown)})`);
  }
  for (const r of po.regions ?? []) if (!REGIONS.includes(r)) errs.push(`${at}: unknown region "${r}"`);
  for (const id of po.dynasties ?? []) if (!dynastyIds.has(id)) errs.push(`${at}: unknown dynasty "${id}"`);
  for (const tag of po.periodTags ?? []) {
    if (!periodTags.has(tag)) errs.push(`${at}: periodTag "${tag}" is not used by any period`);
  }
  if (po.minYear !== undefined && po.maxYear !== undefined && po.minYear > po.maxYear) {
    errs.push(`${at}: minYear > maxYear`);
  }
  const c = po.chance;
  if (c !== undefined && c !== 'military' && !(typeof c === 'number' && c > 0 && c < 1)) {
    errs.push(`${at}: chance must be 'military' or in (0, 1) (${String(c)})`);
  }
  if (c !== undefined && !po.failure) errs.push(`${at}: failure is required when chance is set`);
  if (c === undefined && po.failure) errs.push(`${at}: failure without chance is never used`);
  const outcomes: [string, PolicyOutcome | undefined][] = [
    ['success', po.success],
    ['failure', po.failure],
  ];
  for (const [name, o] of outcomes) {
    if (!o) continue;
    const oat = `${at} ${name}`;
    if (!o.text) errs.push(`${oat}: text is empty`);
    const fx = o.effect ?? {};
    for (const [k, v] of Object.entries(fx.params ?? {})) {
      if (!PARAM_KEYS.includes(k as ParamKey)) errs.push(`${oat}: unknown param "${k}"`);
      if (!(typeof v === 'number' && Math.abs(v) <= 25)) errs.push(`${oat}: params.${k} must be within ±25 (${String(v)})`);
    }
    for (const [k, v] of Object.entries(fx.deeds ?? {})) {
      if (!DEED_KEYS.includes(k)) errs.push(`${oat}: unknown deed "${k}"`);
      if (!(typeof v === 'number' && v >= 0 && v <= 15)) errs.push(`${oat}: deeds.${k} must be 0-15 (${String(v)})`);
    }
    for (const k of ['tyranny', 'misrule'] as const) {
      const v = fx[k];
      if (v !== undefined && !(v >= 0 && v <= 30)) errs.push(`${oat}: ${k} must be 0-30 (${v})`);
    }
    if (fx.holdings !== undefined && !(Number.isInteger(fx.holdings) && Math.abs(fx.holdings) <= 3)) {
      errs.push(`${oat}: holdings must be an integer within ±3 (${fx.holdings})`);
    }
    for (const r of fx.risk ?? []) {
      if (!RISK_KEYS.includes(r.key)) errs.push(`${oat}: unknown risk "${String(r.key)}"`);
      if (!(r.mult > 0 && r.years >= 1)) errs.push(`${oat}: risk ${r.key} needs mult > 0 and years >= 1`);
    }
    if (fx.ending && !ENDING_MARKS.some((m) => po.label.includes(m))) {
      errs.push(`${at}: can end the reign, so the label must include ${ENDING_MARKS.join(' or ')}`);
    }
  }
}
