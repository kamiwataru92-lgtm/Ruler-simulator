import type { GameData } from './data';
import { drawAccession } from './draw';
import { selectEvents } from './events';
import { rollFate } from './fate';
import { generateEraName, generateRegnalName } from './names';
import { createRng, restoreRng } from './rng';
import { milestoneStat } from './stats';
import type { Dynasty, EndingKind, GameState, Period } from './types';


const ENDING_TEXT: Record<EndingKind, string> = {
  natural: '寿命を全うした。歴史書は「在位中、特筆すべきことなし」と、半ば褒め言葉のように記した。',
  illness: '病に倒れた。名医は十人呼ばれ、十通りの診断を下し、全員が報酬を受け取った。',
  battle: '戦場に散った。総大将が前線にいる意味について、後世の軍学者は今も議論している。',
  assassinated: '暗殺された。警備の者たちは全員、その夜に限って別の持ち場にいたという。',
  deposed: '廃位された。昨日までの臣下が、今日は新しい主人の前で同じ笑顔を浮かべている。',
  fall: '国が滅びた。最後の君主という肩書きは、誰も望まないのに必ず誰かに回ってくる。',
  abdicated: '位を譲り、退いた。「自らの意志で」と記録されたが、周囲の意志については書かれていない。',
};

export function currentPeriod(s: GameState, data: GameData): Period {
  const d = findDynasty(s, data);
  const ps = d.periods;
  const hit = ps.find((p) => s.year >= p.from && s.year <= p.to);
  if (hit) return hit;
  return s.year > ps[ps.length - 1].to ? ps[ps.length - 1] : ps[0];
}

function findDynasty(s: GameState, data: GameData): Dynasty {
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId);
  if (!d) throw new Error(`unknown dynasty: ${s.accession.dynastyId}`);
  return d;
}

export function newGame(data: GameData, seed: number, opts?: { dynastyId?: string }): GameState {
  const rng = createRng(seed);
  const acc = drawAccession(data.dynasties, rng, opts);
  const dynasty = data.dynasties.find((d) => d.id === acc.dynastyId)!;
  const period = dynasty.periods.find((p) => p.id === acc.periodId)!;
  const pool = data.names[dynasty.namesFile];
  const regnalName = generateRegnalName(dynasty, pool, acc, rng);
  const eraName = generateEraName(pool, rng);
  const s: GameState = {
    version: 1,
    seed,
    rngState: 0,
    accession: acc,
    regnalName,
    ...(eraName !== undefined ? { eraName } : {}),
    year: acc.year,
    reignYear: 1,
    age: acc.age,
    params: { ...period.startParams },
    hidden: {
      deeds: { martial: 0, civil: 0, reform: 0, diplomacy: 0, building: 0 },
      tyranny: 0,
      misrule: 0,
    },
    flags: acc.age < 15 ? ['regent'] : [],
    risks: [],
    usedEvents: [],
    pending: [],
    log: [
      {
        reignYear: 1,
        year: acc.year,
        kind: 'accession',
        text: `${dynasty.name}の第${acc.ordinal}代君主として即位した。`,
      },
    ],
  };
  s.rngState = rng.state();
  return s;
}

export function advanceYear(s: GameState, data: GameData): GameState {
  if (s.ending || s.pending.length > 0) return s;
  const n = structuredClone(s);
  const rng = restoreRng(n.rngState);
  n.year += 1;
  n.reignYear += 1;
  n.age += 1;
  n.risks = n.risks.filter((r) => r.untilReignYear >= n.reignYear);
  if (n.age >= 15) n.flags = n.flags.filter((f) => f !== 'regent');

  const dynasty = findDynasty(n, data);
  if (n.flags.includes('kaigen')) {
    n.flags = n.flags.filter((f) => f !== 'kaigen');
    if (n.eraName !== undefined) {
      n.eraName = generateEraName(data.names[dynasty.namesFile], rng, [n.eraName]);
    }
  }

  const p = currentPeriod(n, data);
  const kind = rollFate(n, p, rng);
  if (kind) {
    const text = ENDING_TEXT[kind];
    n.ending = { kind, year: n.year, age: n.age, text };
    n.log.push({ reignYear: n.reignYear, year: n.year, kind: 'ending', text });
  } else {
    const evs = selectEvents(n, data.events, dynasty, p, rng);
    n.pending = evs.map((e) => e.id);
    if (evs.length === 0) {
      n.log.push({ reignYear: n.reignYear, year: n.year, kind: 'quiet', text: '（何事もない一年が過ぎた）' });
    }
  }
  const stat = milestoneStat(n, p);
  if (stat !== null) n.log.push({ reignYear: n.reignYear, year: n.year, kind: 'stat', text: stat });
  n.rngState = rng.state();
  return n;
}

export function fastForward(s: GameState, data: GameData, maxYears: number): GameState {
  let cur = s;
  for (let i = 0; i < maxYears; i++) {
    if (cur.ending || cur.pending.length > 0) break;
    cur = advanceYear(cur, data);
  }
  return cur;
}
