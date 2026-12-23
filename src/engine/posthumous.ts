import type { GameData, NamePool } from './data';
import { restoreRng } from './rng';
import type { DeedKey, Dynasty, GameState, PosthumousTitle, Rng } from './types';
import { worldSummary } from './world-year';

type Verdict = PosthumousTitle['verdict'];

const DEED_ORDER: DeedKey[] = ['martial', 'civil', 'reform', 'diplomacy', 'building'];
const MIN_ADULT_AGE = 20;

function merit(s: GameState): number {
  return DEED_ORDER.reduce((sum, k) => sum + s.hidden.deeds[k], 0);
}

function dominantDeed(s: GameState): DeedKey {
  let best = DEED_ORDER[0];
  for (const k of DEED_ORDER) if (s.hidden.deeds[k] > s.hidden.deeds[best]) best = k;
  return best;
}

function deathAge(s: GameState): number {
  return s.ending?.age ?? s.age;
}

// 暴虐・失政は治世のあいだ積み上がるので、長い治世ほど不利になる。
// 15年を超える治世は「15年あたりの量」に換算して、在位の長さだけで暴君にならないようにする
export const REPUTATION_WINDOW_YEARS = 15;

function badScores(s: GameState): { tyranny: number; misrule: number } {
  const years = Math.max(1, (s.ending?.year ?? s.year) - s.accession.year);
  const k = Math.min(1, REPUTATION_WINDOW_YEARS / years);
  return { tyranny: s.hidden.tyranny * k, misrule: s.hidden.misrule * k };
}

export function judgeVerdict(s: GameState): Verdict {
  const { tyranny, misrule } = badScores(s);
  const kind = s.ending?.kind;
  if (kind === 'deposed' || tyranny >= 80) return 'demoted';
  if (tyranny >= 50) return 'tyrant';
  if (kind === 'fall' || kind === 'assassinated' || kind === 'battle' || deathAge(s) < MIN_ADULT_AGE) {
    return 'tragic';
  }
  if (merit(s) >= 60 && tyranny + misrule < 30) return 'great';
  return 'ordinary';
}

function pick<T>(items: T[], rng: Rng): T | undefined {
  return items.length === 0 ? undefined : items[rng.int(0, items.length - 1)];
}

function pickByogo(s: GameState, verdict: Verdict, pool: NamePool, rng: Rng): string | undefined {
  const b = pool.byogo;
  if (!b || verdict === 'demoted' || verdict === 'tyrant') return undefined;
  if (s.accession.route === 'founder') return pick(b.founder ?? [], rng);
  if (s.ending?.kind === 'fall' && b.fall?.length) return pick(b.fall, rng);
  const notFounder = (x: string) => x !== '太祖' && x !== '高祖';
  let list: string[];
  if (verdict === 'great') {
    const src = dominantDeed(s) === 'reform' && b.reform?.length ? b.reform : (b.great ?? []);
    list = src.filter((x) => notFounder(x) && (x !== '太宗' || s.accession.ordinal === 2));
    if (list.length === 0) list = (b.ordinary ?? []).filter(notFounder);
  } else {
    list = (b[verdict] ?? []).filter(notFounder);
  }
  return pick(list, rng);
}

function pickShigo(s: GameState, verdict: Verdict, pool: NamePool, rng: Rng): string | undefined {
  const sh = pool.shigo;
  if (!sh || verdict === 'demoted') return undefined;
  if (verdict === 'tragic' && deathAge(s) < MIN_ADULT_AGE) return '殤';
  if (verdict === 'great') return pick(sh[dominantDeed(s)] ?? sh.ordinary ?? [], rng);
  return pick(sh[verdict] ?? [], rng);
}

function longShigo(s: GameState, d: Dynasty, pool: NamePool, rng: Rng): { full: string; length: number } | undefined {
  const chars = [...new Set(pool.beautyChars ?? [])];
  if (d.shigoBaseLength === undefined || chars.length === 0) return undefined;
  const want = d.shigoBaseLength + Math.floor(merit(s) / 10) - 2;
  const n = Math.max(0, Math.min(want, chars.length));
  for (let i = 0; i < n; i++) {
    const j = rng.int(i, chars.length - 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return { full: chars.slice(0, n).join('') + '皇帝', length: n + 2 };
}

function demotedCall(s: GameState, d: Dynasty, pool: NamePool, rng: Rng): string {
  const place = pick(pool.places ?? [], rng) ?? d.name;
  switch (d.convention) {
    case 'korea':
      return `${place}君`;
    case 'japan':
      return `${place}廃帝`;
    default: {
      if (rng.next() < 0.5) return `${d.name}の${rng.next() < 0.5 ? '廃帝' : '少帝'}`;
      const rank = badScores(s).tyranny >= 80 ? '侯' : rng.next() < 0.5 ? '王' : '公';
      return `${place}${rank}`;
    }
  }
}

// 日本の天皇は一つの系統なので同じ名を二度使わない。実在の同名の天皇より後に即位したなら「後」を付ける
// （後醍醐・後一条と同じ）。「後〇〇」も先に実在するなら、その名は使わずに別の名を選ぶ
function japanCall(s: GameState, verdict: Verdict, shigo: string | undefined, pool: NamePool, rng: Rng): string {
  const years = pool.realEmperorYears ?? {};
  const acceded = s.accession.year;
  const resolve = (base: string): string | undefined => {
    const real = years[base];
    if (real === undefined || acceded <= real) return base;
    const go = `後${base}`;
    const realGo = years[go];
    return realGo !== undefined && acceded > realGo ? undefined : go;
  };
  // 候補を乱数の位置から一巡して、最初に使えるものを返す
  const firstUsable = (bases: string[]): string | undefined => {
    if (bases.length === 0) return undefined;
    const start = rng.int(0, bases.length - 1);
    for (let i = 0; i < bases.length; i++) {
      const name = resolve(bases[(start + i) % bases.length]);
      if (name) return name;
    }
    return undefined;
  };

  if (verdict === 'great' && shigo) {
    const sh = pool.shigo ?? {};
    const others = [...new Set([...(sh.ordinary ?? []), ...DEED_ORDER.flatMap((k) => sh[k] ?? [])])].filter((c) => c !== shigo);
    const name = firstUsable(others.map((c) => `${shigo}${c}`));
    if (name) return `${name}天皇`;
  }
  const name = firstUsable(pool.japanTsuigo ?? pool.given);
  return `${name ?? s.regnalName}天皇`;
}

// 治世のあいだに海外をこれだけ広げた君主には、「航海王」なども候補に入る
export const VOYAGES_FOR_NAME = 3;

function westEpithet(s: GameState, verdict: Verdict, pool: NamePool, rng: Rng, voyages: number): string | undefined {
  const e = pool.epithets;
  if (!e) return undefined;
  const usual = (verdict === 'great' ? (e[dominantDeed(s)] ?? e.great) : e[verdict]) ?? [];
  const praised = verdict === 'great' || verdict === 'ordinary';
  return pick(praised && voyages >= VOYAGES_FOR_NAME ? [...usual, ...(e.voyage ?? [])] : usual, rng);
}

// voyages は治世のあいだに海外で広げた地域の数
export function posthumousTitle(s: GameState, d: Dynasty, pool: NamePool, rng: Rng, voyages = 0): PosthumousTitle {
  const verdict = judgeVerdict(s);
  const demoted = verdict === 'demoted';

  if (d.convention === 'rome') {
    const romanFate = verdict === 'great' ? 'deified' : verdict === 'tyrant' || demoted ? 'damnatio' : 'none';
    const callName = romanFate === 'deified' ? `神君${s.regnalName}` : s.regnalName;
    return { callName, demoted, verdict, romanFate };
  }

  if (d.convention === 'west') {
    const epithet = westEpithet(s, verdict, pool, rng, voyages);
    return { callName: epithet ? `${s.regnalName} ${epithet}` : s.regnalName, epithet, demoted, verdict };
  }

  const usesByogo = d.convention === 'china_byogo' || d.convention === 'china_byogo_or_era' || d.convention === 'korea';
  const byogo = usesByogo ? pickByogo(s, verdict, pool, rng) : undefined;
  const shigo = pickShigo(s, verdict, pool, rng);
  const isLongConv = d.convention === 'china_byogo' || d.convention === 'china_byogo_or_era';
  const long = isLongConv && verdict !== 'tyrant' && !demoted ? longShigo(s, d, pool, rng) : undefined;

  let callName: string;
  if (demoted || (d.convention === 'korea' && verdict === 'tyrant')) {
    callName = demotedCall(s, d, pool, rng);
  } else {
    switch (d.convention) {
      case 'china_shigo':
        callName = `${d.name}の${shigo ?? ''}帝`;
        break;
      case 'korea':
        callName = `${d.name}の${byogo ?? ''}`;
        break;
      case 'japan':
        callName = japanCall(s, verdict, shigo, pool, rng);
        break;
      default: {
        const base = verdict === 'tyrant' ? `${d.name}の${shigo ?? ''}帝` : `${d.name}の${byogo ?? ''}`;
        callName = d.convention === 'china_byogo_or_era' && s.eraName ? `${base}（${s.eraName}帝）` : base;
      }
    }
  }
  return {
    callName,
    fullShigo: long?.full,
    shigoLength: long?.length,
    byogo,
    shigo,
    demoted,
    verdict,
  };
}

// 終わった治世の呼び名。同じ治世なら、いつ開いても同じ名前になる
export function titleOf(s: GameState, data: GameData): PosthumousTitle {
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId);
  if (!d) throw new Error(`unknown dynasty: ${s.accession.dynastyId}`);
  return posthumousTitle(s, d, data.names[d.namesFile], restoreRng(s.rngState), worldSummary(s, data)?.gained.length);
}
