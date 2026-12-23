import type { GameData } from './data';
import { riskMult } from './fate';
import { capitalAt } from './place';
import { createRng, restoreRng } from './rng';
import type { GameState, Land, LogEntry, MapData, Period, Province, Rng, Territory } from './types';

// 領土の地図。遠征・反乱・属国を動かす純粋関数。
// 毎年の動きの乱数は seed と年から作るので、出来事や運命の抽選の並びには影響しない

export const CAMPAIGN = { treasury: 10, military: 3, yearTreasury: 3, yearMilitary: 2, yearPopularity: 1, maxLosses: 3, spoils: 10 };
export const SUPPRESS = { treasury: 6, military: 4 };
export const APPEASE = { treasury: 12, chance: 0.7 };
export const ANNEX = { treasury: 10, chance: 0.6 };

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const add = (n: GameState, key: keyof GameState['params'], v: number): void => {
  n.params[key] = clamp(n.params[key] + v, 0, 100);
};
const write = (n: GameState, text: string, kind: LogEntry['kind'] = 'event'): void => {
  n.log.push({ reignYear: n.reignYear, year: n.year, text, kind });
};

export interface LandInfo {
  map: MapData;
  territory: Territory;
}

// 領土データのない王朝では undefined（地図を出さず、領土も動かさない）
export function landInfo(s: GameState, data: GameData): LandInfo | undefined {
  const territory = data.territories[s.accession.dynastyId];
  const map = territory && data.maps[territory.map];
  return map ? { map, territory } : undefined;
}

export function startLand(s: GameState, data: GameData): Land {
  const info = landInfo(s, data);
  if (!info) return {};
  const { starts } = info.territory;
  let cur = starts[0];
  for (const x of starts) if (x.from <= s.accession.year) cur = x;
  const land: Land = {};
  for (const id of cur.own) land[id] = { status: 'own' };
  for (const id of cur.vassal) land[id] = { status: 'vassal' };
  return land;
}

export function landOf(s: GameState, data: GameData): Land {
  return s.land ?? startLand(s, data);
}

const provinceOf = (map: MapData, id: string): Province => {
  const p = map.provinces.find((x) => x.id === id);
  if (!p) throw new Error(`unknown province: ${map.id}/${id}`);
  return p;
};

const held = (land: Land): string[] => Object.keys(land).filter((id) => land[id].status !== 'vassal');

// 都のある州。史実の都の州を持っていなければ、残っている領土の最初の州に朝廷がある
export function capitalProvince(s: GameState, data: GameData): string | undefined {
  const info = landInfo(s, data);
  if (!info) return undefined;
  const land = landOf(s, data);
  const dynasty = data.dynasties.find((d) => d.id === s.accession.dynastyId);
  const name = dynasty && capitalAt(dynasty, s.year)?.name;
  const home = name ? info.territory.capitals[name] : undefined;
  if (home && land[home] && land[home].status !== 'vassal') return home;
  const mine = held(land);
  return mine.find((id) => land[id].status === 'own') ?? mine[0];
}

export const RANKS = ['小国', '中堅国', '大国', '覇権国'] as const;
export type Rank = (typeof RANKS)[number];

export function rankOf(land: Land, map: MapData): Rank {
  const n = Object.values(land).reduce((a, x) => a + (x.status === 'vassal' ? 0.5 : 1), 0) * map.scale;
  return RANKS[n < 3 ? 0 : n < 8 ? 1 : n < 14 ? 2 : 3];
}

// 遠征の1年ごとの勝つ見込み
export function battleChance(s: GameState, p: Province): number {
  return clamp(0.15 + 0.7 * (s.params.military / 100) + (2 - p.defense) * 0.1, 0.1, 0.9);
}

export function suppressChance(s: GameState): number {
  return clamp(0.2 + 0.7 * (s.params.military / 100), 0.2, 0.9);
}

export type LandAction = 'campaign' | 'peace' | 'withdraw' | 'suppress' | 'appease' | 'annex' | 'release';
export interface LandOption {
  action: LandAction;
  label: string;
  detail: string;
  reason?: string; // あれば今は使えない
}

const tenths = (x: number): string => `${Math.round(x * 10)}割`;

// その州に対してできること
export function landOptions(s: GameState, data: GameData, id: string): LandOption[] {
  const info = landInfo(s, data);
  if (!info || s.ending) return [];
  const land = landOf(s, data);
  const p = provinceOf(info.map, id);
  const poor = (cost: number): string | undefined => (s.params.treasury < cost ? 'お金が足りません' : undefined);
  const c = s.campaign;
  if (c?.target === id) {
    return [
      {
        action: 'peace',
        label: '属国になるなら許す',
        detail: '遠征を終え、属国にする',
        reason: c.wins < 1 ? '一度も勝っていないので、相手が応じません' : undefined,
      },
      { action: 'withdraw', label: '兵を引く', detail: '臣下の支持 −3・失政 +2' },
    ];
  }
  const status = land[id]?.status;
  if (status === 'revolt') {
    return [
      {
        action: 'suppress',
        label: '兵で鎮める',
        detail: `国庫 −${SUPPRESS.treasury}・軍事力 −${SUPPRESS.military}。見込み ${tenths(suppressChance(s))}`,
        reason: poor(SUPPRESS.treasury),
      },
      {
        action: 'appease',
        label: '税を免じてなだめる',
        detail: `国庫 −${APPEASE.treasury}・民心 +3。見込み ${tenths(APPEASE.chance)}`,
        reason: poor(APPEASE.treasury),
      },
    ];
  }
  if (status === 'vassal') {
    return [
      {
        action: 'annex',
        label: '直轄領に組み込む',
        detail: `国庫 −${ANNEX.treasury}。見込み ${tenths(ANNEX.chance)}。失敗すると離反する`,
        reason: poor(ANNEX.treasury),
      },
      { action: 'release', label: '自治を許す', detail: '国を離れる。民心 +2・外交 +4' },
    ];
  }
  if (status === 'own') return [];
  let reason = poor(CAMPAIGN.treasury);
  if (c) reason = `${provinceOf(info.map, c.target).name}への遠征が終わっていません`;
  if (!p.adj.some((a) => land[a])) reason = '国境を接していません';
  return [
    {
      action: 'campaign',
      label: '遠征する',
      detail: `国庫 −${CAMPAIGN.treasury}、毎年 国庫 −${CAMPAIGN.yearTreasury}・軍事力 −${CAMPAIGN.yearMilitary}。${p.defense}勝で直轄領になり、国庫 +${CAMPAIGN.spoils}。1年の勝つ見込み ${tenths(battleChance(s, p))}`,
      reason,
    },
  ];
}

const pick = (rng: Rng, xs: string[]): string => xs[rng.int(0, xs.length - 1)];

function gain(n: GameState, land: Land, id: string, status: 'own' | 'vassal'): void {
  land[id] = { status };
  n.holdings = (n.holdings ?? 0) + 1;
  mark(n, id);
}

function lose(n: GameState, land: Land, id: string): void {
  delete land[id];
  n.holdings = Math.max(0, (n.holdings ?? 0) - 1);
  mark(n, id);
}

function mark(n: GameState, id: string): void {
  n.landChanged = [...new Set([...(n.landChanged ?? []), id])];
}

export function applyLandAction(s: GameState, data: GameData, id: string, action: LandAction): GameState {
  const opt = landOptions(s, data, id).find((o) => o.action === action);
  if (!opt) throw new Error(`land action not available: ${id}/${action}`);
  if (opt.reason) throw new Error(`land action not usable: ${id}/${action}（${opt.reason}）`);
  if (s.pending.length > 0 || s.eraPrompt) throw new Error('resolve the pending event first');
  const n = structuredClone(s);
  const land = structuredClone(landOf(s, data));
  n.land = land;
  const { name } = provinceOf(landInfo(s, data)!.map, id);
  const rng = restoreRng(s.rngState);

  switch (action) {
    case 'campaign':
      add(n, 'treasury', -CAMPAIGN.treasury);
      add(n, 'military', -CAMPAIGN.military);
      n.campaign = { target: id, wins: 0, losses: 0 };
      mark(n, id);
      write(n, `${name}への遠征を命じた。出陣式は盛大で、帰還の日取りだけが議題に上らなかった。`);
      break;
    case 'peace':
      delete n.campaign;
      gain(n, land, id, 'vassal');
      n.hidden.deeds.diplomacy += 8;
      write(n, `${name}は頭を下げ、属国となった。頭を下げる角度については、三か月の交渉を要した。`);
      break;
    case 'withdraw':
      delete n.campaign;
      mark(n, id);
      add(n, 'court', -3);
      n.hidden.misrule += 2;
      write(n, `${name}から兵を引いた。公式の記録では「転進」とされている。`);
      break;
    case 'suppress':
      add(n, 'treasury', -SUPPRESS.treasury);
      add(n, 'military', -SUPPRESS.military);
      if (rng.next() < suppressChance(s)) {
        land[id] = { status: 'own' };
        mark(n, id);
        n.hidden.deeds.martial += 3;
        write(n, `${name}の反乱を兵で鎮めた。静かになった理由を、わざわざ尋ねる者はいない。`);
      } else {
        write(n, `${name}に送った兵は敗れた。一部はそのまま反乱軍の側に就職した。`);
      }
      break;
    case 'appease':
      add(n, 'treasury', -APPEASE.treasury);
      add(n, 'popularity', 3);
      if (rng.next() < APPEASE.chance) {
        land[id] = { status: 'own' };
        mark(n, id);
        n.hidden.deeds.civil += 3;
        write(n, `${name}の税を免じると、反乱は解散した。首謀者は故郷で人気者になっている。`);
      } else {
        write(n, `${name}の税を免じたが、反乱は収まらない。払わなくてよい税が一つ減っただけだった。`);
      }
      break;
    case 'annex':
      add(n, 'treasury', -ANNEX.treasury);
      if (rng.next() < ANNEX.chance) {
        land[id] = { status: 'own' };
        mark(n, id);
        n.hidden.deeds.reform += 5;
        write(n, `${name}を直轄領に組み込んだ。現地の王には、立派な肩書きと狭い屋敷が与えられた。`);
      } else {
        lose(n, land, id);
        write(n, `${name}は併合を拒み、離反した。長年の忠誠は、使者の一言で終わった。`);
      }
      break;
    case 'release':
      lose(n, land, id);
      add(n, 'popularity', 2);
      n.hidden.deeds.diplomacy += 4;
      write(n, `${name}に自治を許した。現地では祝日が一つ増えた。`);
      break;
  }
  if (action === 'suppress' || action === 'appease' || action === 'annex') n.rngState = rng.state();
  return n;
}

// 施策で属領が増減したとき、地図の州も変える。n を書き換え、変わった州の名前を返す
export function syncPolicyLand(n: GameState, data: GameData, delta: number, status?: 'own' | 'vassal'): string[] {
  const info = landInfo(n, data);
  if (!info || (delta > 0 && !status)) return [];
  const land = structuredClone(landOf(n, data));
  const names: string[] = [];
  for (let i = 0; i < Math.abs(delta); i++) {
    let target: Province | undefined;
    if (delta > 0) {
      // 遠征中の州は遠征の結果に任せる。守りの弱い州から
      target = info.map.provinces
        .filter((p) => !land[p.id] && p.id !== n.campaign?.target && p.adj.some((a) => land[a]))
        .sort((a, b) => a.defense - b.defense)[0];
      if (target) land[target.id] = { status: status! };
    } else {
      target = info.map.provinces.find((p) => land[p.id]?.status === 'vassal');
      if (target) delete land[target.id];
    }
    if (!target) break;
    mark(n, target.id);
    names.push(target.name);
  }
  if (names.length > 0) n.land = land;
  return names;
}

function yearRng(s: GameState): Rng {
  const rng = createRng((Math.imul(s.seed ^ 0x5bd1e995, 0x9e3779b1) + Math.imul(s.year + 5000, 0x85ebca6b)) >>> 0);
  rng.next();
  return rng;
}

function advanceCampaign(n: GameState, land: Land, map: MapData, rng: Rng): void {
  const c = n.campaign;
  if (!c) return;
  const p = provinceOf(map, c.target);
  // 遠征している間に、施策などで先に手に入ったとき
  if (land[p.id]) {
    delete n.campaign;
    return;
  }
  if (n.params.treasury < CAMPAIGN.yearTreasury) {
    delete n.campaign;
    mark(n, p.id);
    add(n, 'court', -5);
    n.hidden.misrule += 5;
    write(n, `${p.name}への遠征は、国庫が尽きて撤退に終わった。敵より先に、帳簿に負けた。`);
    return;
  }
  const win = rng.next() < battleChance(n, p);
  add(n, 'treasury', -CAMPAIGN.yearTreasury);
  add(n, 'military', -CAMPAIGN.yearMilitary);
  add(n, 'popularity', -CAMPAIGN.yearPopularity);
  mark(n, p.id);
  if (win) {
    c.wins += 1;
    if (c.wins < p.defense) {
      write(
        n,
        pick(rng, [
          `${p.name}で勝利した。あと${p.defense - c.wins}勝で落ちると、将軍たちは地図の上で請け合った。`,
          `${p.name}の要所を落とした。残る要所はあと${p.defense - c.wins}つ、残る兵糧の数は誰も言わない。`,
        ]),
      );
      return;
    }
    delete n.campaign;
    gain(n, land, p.id, 'own');
    add(n, 'treasury', CAMPAIGN.spoils); // 戦利品
    n.hidden.deeds.martial += 12;
    add(n, 'popularity', 5);
    add(n, 'court', 3);
    write(
      n,
      pick(rng, [
        `${p.name}を征服した。地図職人が呼ばれ、塗り直しの見積もりを出した。`,
        `${p.name}が領土に加わった。住民には、昨日から忠実な臣民であったと通知された。`,
      ]),
    );
    return;
  }
  c.losses += 1;
  add(n, 'military', -5);
  add(n, 'popularity', -3);
  n.hidden.misrule += 2;
  if (c.losses >= CAMPAIGN.maxLosses) {
    delete n.campaign;
    add(n, 'court', -6);
    n.hidden.misrule += 8;
    write(n, `${p.name}への遠征軍は崩壊した。帰ってきた兵より、帰ってきた言い訳の方が多かった。`);
    return;
  }
  write(
    n,
    pick(rng, [
      `${p.name}で敗れた。敗因は天候、地形、そして敵がいたことだと報告された。`,
      `${p.name}で退けられた。将軍は「想定内」と書き送り、増援を三倍求めてきた。`,
    ]),
  );
}

const rel = (start: number, now: number, half: number): number => 2 ** ((start - now) / half);

// 反乱の年あたりの確率。史実の開始状態で、その時代の基礎確率と同じになる
export function revoltChance(s: GameState, p: Period): number {
  return clamp(p.annual.rebellion * rel(p.startParams.popularity, s.params.popularity, 25) * riskMult(s, 'rebellion'), 0, 0.6);
}

function advanceRevolts(n: GameState, data: GameData, land: Land, map: MapData, p: Period, rng: Rng): void {
  const capital = capitalProvince({ ...n, land }, data);
  const unrest = rel(p.startParams.popularity, n.params.popularity, 25);
  const guard = clamp(0.45 * rel(n.params.military, p.startParams.military, 50), 0.1, 0.85);
  const revolts = Object.keys(land).filter((id) => land[id].status === 'revolt');
  for (const id of revolts) {
    const prov = provinceOf(map, id);
    const age = n.reignYear - (land[id].since ?? n.reignYear);
    if (rng.next() < guard) {
      land[id] = { status: 'own' };
      mark(n, id);
      write(n, `${prov.name}の反乱は、地元の軍が鎮めた。都に届いた報告書は、費用の欄だけが詳しかった。`);
      continue;
    }
    if (id === capital) {
      // 都の反乱は、2年続けて鎮められなければ国の終わりにつながる
      if (age >= 2 && rng.next() < 0.5) {
        n.ending = {
          kind: 'fall',
          year: n.year,
          age: n.age,
          text: `反乱は都まで広がり、国が滅びた。${prov.name}の門は、内側から丁寧に開けられていた。`,
        };
        write(n, n.ending.text, 'ending');
        return;
      }
      continue;
    }
    if (age >= 2 && rng.next() < 0.35) {
      lose(n, land, id);
      add(n, 'treasury', -3);
      add(n, 'court', -3);
      n.hidden.misrule += 4;
      write(n, `${prov.name}が国を離れた。新しい旗はすでに用意されていたらしい。`);
      continue;
    }
    if (rng.next() < clamp(0.2 * unrest, 0.05, 0.7)) {
      const next = prov.adj.filter((a) => land[a]?.status === 'own' && (a !== capital || age >= 1));
      if (next.length > 0) startRevolt(n, land, map, pick(rng, next), `反乱が${prov.name}から`);
    }
  }
  if (revolts.length > 0) add(n, 'treasury', -Math.min(3, revolts.length));

  if (rng.next() >= revoltChance(n, p)) return;
  const start = startLand(n, data);
  // 都から離れた新しい領土と属国ほど背きやすい。州が都の1つだけなら起こらない
  const candidates = Object.keys(land).filter((id) => id !== capital && land[id].status !== 'revolt');
  if (candidates.length === 0) return;
  const id = rng.pickWeighted(candidates, (c) => (land[c].status === 'vassal' ? 2 : start[c] ? 1 : 3));
  if (land[id].status === 'vassal') {
    lose(n, land, id);
    write(n, `${provinceOf(map, id).name}が離反した。最後の貢ぎ物には、丁寧な別れの手紙が添えられていた。`);
  } else {
    startRevolt(n, land, map, id);
  }
}

function startRevolt(n: GameState, land: Land, map: MapData, id: string, from?: string): void {
  land[id] = { status: 'revolt', since: n.reignYear };
  mark(n, id);
  const { name } = provinceOf(map, id);
  write(n, from ? `${from}${name}へ広がった。噂は軍より足が速い。` : `${name}で反乱が起きた。役所が最初に焼け、税の台帳が最もよく燃えた。`);
}

// 1年分の領土の動き。advanceYear の最後に、君主が生きているときだけ呼ぶ。n を書き換える
export function advanceLand(n: GameState, data: GameData, p: Period): void {
  const info = landInfo(n, data);
  if (!info) return;
  const land = structuredClone(landOf(n, data));
  n.land = land;
  const rng = yearRng(n);
  advanceCampaign(n, land, info.map, rng);
  advanceRevolts(n, data, land, info.map, p, rng);
}

export function hasNewRevolt(prev: GameState, cur: GameState): boolean {
  return Object.entries(cur.land ?? {}).some(([id, x]) => x.status === 'revolt' && prev.land?.[id]?.status !== 'revolt');
}

// おまかせ：国庫と軍に余裕があれば、反乱を1つ兵で鎮める
export function autoSuppress(s: GameState, data: GameData): GameState {
  const land = landOf(s, data);
  const id = Object.keys(land).find((x) => land[x].status === 'revolt');
  if (!id || s.ending || s.params.treasury < 20 || s.params.military < 25) return s;
  return applyLandAction(s, data, id, 'suppress');
}

export interface LandSummary {
  startRank: Rank;
  endRank: Rank;
  gained: string[];
  lost: string[];
}

export function landSummary(s: GameState, data: GameData): LandSummary | undefined {
  const info = landInfo(s, data);
  if (!info) return undefined;
  const start = startLand(s, data);
  const end = landOf(s, data);
  const names = (a: Land, b: Land): string[] => info.map.provinces.filter((p) => a[p.id] && !b[p.id]).map((p) => p.name);
  return { startRank: rankOf(start, info.map), endRank: rankOf(end, info.map), gained: names(end, start), lost: names(start, end) };
}
