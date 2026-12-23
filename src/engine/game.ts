import type { GameData } from './data';
import { drawAccession } from './draw';
import { confirmEra } from './era';
import { applyChoice, selectEvents } from './events';
import { rollFate } from './fate';
import { advanceLand, autoSuppress, hasNewRevolt } from './land';
import { applyYearlyLifestyle } from './lifestyle';
import { generateEraName, generateRegnalName } from './names';
import { createRng, restoreRng } from './rng';
import { milestoneStat } from './stats';
import type { Dynasty, EndingKind, GameState, NamingConvention, Period } from './types';
import { advanceWorld, autoGovern, hasNewTrouble } from './world-year';

const ENDING_TEXT: Record<EndingKind, string> = {
  natural: '天寿を全うした。史官はその最期を一行で記し、残りの紙幅を次の君主への期待に充てた。',
  illness: '病に倒れた。名医は十人呼ばれ、十通りの診断を下し、全員が報酬を受け取った。',
  battle: '戦場に散った。総大将が前線にいる意味について、後世の軍学者は今も議論している。',
  assassinated: '暗殺された。警備の者たちは全員、その夜に限って別の持ち場にいたという。',
  deposed: '廃位された。昨日までの臣下が、今日は新しい主人の前で同じ笑顔を浮かべている。',
  fall: '国が滅びた。最後の君主という肩書きは、誰も望まないのに必ず誰かに回ってくる。',
  abdicated: '位を譲り、退いた。「自らの意志で」と記録されたが、周囲の意志については書かれていない。',
};

// 年号を使うのは中国の王朝と、大化（645年）以降の日本だけ。朝鮮・西洋には年号を付けない
const ERA_CONVENTIONS: NamingConvention[] = ['china_shigo', 'china_byogo', 'china_byogo_or_era'];
const JAPAN_FIRST_ERA_YEAR = 645;

function usesEra(d: Dynasty, year: number): boolean {
  if (ERA_CONVENTIONS.includes(d.convention)) return true;
  return d.convention === 'japan' && year >= JAPAN_FIRST_ERA_YEAR;
}

export function currentPeriod(s: GameState, data: GameData): Period {
  const d = findDynasty(s, data);
  const ps = d.periods;
  // 始まっている期間のうち最も新しいもの（空白の年は直前の期間を引き継ぐ）
  let cur = ps[0];
  for (const p of ps) if (p.from <= s.year && p.from >= cur.from) cur = p;
  return cur;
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
  const eraName = usesEra(dynasty, acc.year) ? generateEraName(pool, rng) : undefined;
  const s: GameState = {
    version: 1,
    seed,
    rngState: 0,
    accession: acc,
    regnalName,
    ...(eraName !== undefined ? { eraName, eraPrompt: { reason: 'accession', suggestion: eraName } } : {}),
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

// 毎年、国庫に入る基本の税収（点）
export const BASE_INCOME = 2;

export function advanceYear(s: GameState, data: GameData): GameState {
  if (s.ending || s.pending.length > 0) return s;
  const aged = structuredClone(s);
  aged.year += 1;
  aged.reignYear += 1;
  aged.age += 1;
  aged.landChanged = [];
  aged.worldChanged = [];
  // 暮らし方・ストレス・属領の1年分は、運命判定の前に反映する
  const n = applyYearlyLifestyle(aged);
  // 毎年の基本の税収。国庫が 0 に張り付いたままにならないように
  n.params.treasury = Math.min(100, n.params.treasury + BASE_INCOME);
  const rng = restoreRng(n.rngState);
  n.risks = n.risks.filter((r) => r.untilReignYear >= n.reignYear);
  if (n.age >= 15) n.flags = n.flags.filter((f) => f !== 'regent');

  const dynasty = findDynasty(n, data);
  if (n.flags.includes('kaigen')) {
    n.flags = n.flags.filter((f) => f !== 'kaigen');
    if (usesEra(dynasty, n.year)) {
      // 新しい元号はプレイヤーが決める。ここでは入力欄の初期値になる案だけを作る
      const era = generateEraName(data.names[dynasty.namesFile], rng, n.eraName ? [n.eraName] : []);
      if (era !== undefined) n.eraPrompt = { reason: 'kaigen', suggestion: era };
    }
  }

  const p = currentPeriod(n, data);
  const kind = rollFate(n, p, rng);
  if (kind) {
    const text = ENDING_TEXT[kind];
    n.ending = { kind, year: n.year, age: n.age, text };
    n.log.push({ reignYear: n.reignYear, year: n.year, kind: 'ending', text });
  } else {
    advanceLand(n, data, p);
    if (!n.ending) advanceWorld(n, data, p);
  }
  // 反乱で国が滅んだ年には、出来事は起こらない
  if (!n.ending) {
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
    const prev = cur;
    cur = advanceYear(cur, data);
    // 改元の入力待ちが新しく出たら、そこで早送りを止める
    if (cur.eraPrompt && !prev.eraPrompt) break;
    // 新しい反乱や攻撃も、君主が手を打てるように止める
    if (hasNewRevolt(prev, cur) || hasNewTrouble(prev, cur)) break;
  }
  return cur;
}

// 10年早送り：指定の年数を一気に進める。途中の出来事は王がランダムに選び（その場で治世が
// 終わる選択肢は、ほかに選択肢がある限り選ばない）、改元は学者の案をそのまま採用する。崩御したら止まる
export function skipYears(s: GameState, data: GameData, years: number): GameState {
  let cur = s;
  let advanced = 0;
  for (;;) {
    if (cur.ending) break;
    if (cur.eraPrompt) {
      cur = confirmEra(cur, cur.eraPrompt.suggestion);
      continue;
    }
    if (cur.pending.length > 0) {
      cur = chooseAtRandom(cur, data);
      continue;
    }
    if (advanced >= years) break;
    cur = autoGovern(autoSuppress(cur, data), data);
    cur = advanceYear(cur, data);
    advanced++;
  }
  return cur;
}

function chooseAtRandom(s: GameState, data: GameData): GameState {
  const ev = data.events.find((e) => e.id === s.pending[0]);
  if (!ev) return { ...s, pending: s.pending.slice(1) };
  const safe = ev.choices.filter((c) => !c.effect.ending);
  const options = safe.length > 0 ? safe : ev.choices;
  const rng = restoreRng(s.rngState);
  const choice = options[rng.int(0, options.length - 1)];
  const logged: GameState = {
    ...s,
    rngState: rng.state(),
    log: [...s.log, { reignYear: s.reignYear, year: s.year, kind: 'event', text: `${ev.text}\n→「${choice.label}」（おまかせ）` }],
  };
  return applyChoice(logged, ev, choice.id);
}
