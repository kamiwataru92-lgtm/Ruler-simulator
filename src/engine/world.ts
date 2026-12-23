import { add, clamp, tenths, write } from './change';
import type { GameData } from './data';
import { historicHoldings, historicRoutes, inUnion, isIndependent, rivalsAt, strengthOf, type Rival, type World } from './history';
import { restoreRng } from './rng';
import type { FleetGoal, GameState, Holding, PowerId, WorldRegion, WorldRule, WorldState } from './types';

// 海の向こう：船団・商館・植民地の状態と、プレイヤーの命令。1年ごとの動きは world-year.ts

export const OPEN_COST = 8; // 開く年より前に、自分から外洋へ出るとき
export const CHART_YEARS = 100; // 船が初めて着いてからこの年数で、海図が出回り、どの国も行けるようになる
export const FLEET: Record<FleetGoal, { treasury: number; military: number }> = {
  explore: { treasury: 6, military: 0 },
  post: { treasury: 8, military: 0 },
  colony: { treasury: 12, military: 3 },
  attack: { treasury: 12, military: 3 },
};
export const FLEET_YEAR = { treasury: 3, military: 2, maxLosses: 3 }; // 戦う船団の1年ごとの費用
export const QUELL = { treasury: 6, military: 4 };
export const CONCEDE = { treasury: 8, chance: 0.7 };
export const RELIEF = { treasury: 8, military: 4 };
export const START_UNREST = 20;

export const RULES: { id: WorldRule; label: string; description: string }[] = [
  { id: 'squeeze', label: 'しぼり取る', description: '収入が増える。不満と悪名が毎年たまる' },
  { id: 'normal', label: 'ふつう', description: '不満は少しずつ収まる' },
  { id: 'loose', label: 'ゆるめる', description: '収入が減る。不満は早く収まる' },
];

export function powerOf(s: GameState, data: GameData): PowerId | undefined {
  return data.dynasties.find((d) => d.id === s.accession.dynastyId)?.power;
}

export type WorldStatus = 'none' | 'closed' | 'open';

// none: 海の向こうへは出られない。closed: 船団を整えれば出られる。open: 世界地図が開いている
export function worldStatus(s: GameState, data: GameData): WorldStatus {
  const me = powerOf(s, data);
  if (!me || !data.world) return 'none';
  if (s.world) return 'open';
  const { open, auto } = data.world.history.powers[me];
  return s.year >= auto ? 'open' : s.year >= open ? 'closed' : 'none';
}

const newWorld = (routes: string[], held: WorldState['held']): WorldState => ({
  routes, held, rule: 'normal', unrest: START_UNREST, victims: 0, owners: {},
});

// 即位したときの状態。地図が開く前に即位した君主は、何も持たずに自分で広げる
export function startWorld(s: GameState, data: GameData): WorldState | undefined {
  const me = powerOf(s, data);
  const w = data.world;
  if (!me || !w) return undefined;
  const { auto } = w.history.powers[me];
  const { year } = s.accession;
  return newWorld(historicRoutes(w, me, Math.max(year, auto)), year >= auto ? historicHoldings(w, me, year) : {});
}

export function worldOf(s: GameState, data: GameData): WorldState | undefined {
  return s.world ?? (worldStatus(s, data) === 'open' ? startWorld(s, data) : undefined);
}

const NO_MONEY = 'お金が足りません';

export function openWorld(s: GameState, data: GameData): GameState {
  if (s.ending || worldStatus(s, data) !== 'closed') throw new Error('the world map cannot be opened');
  if (s.pending.length > 0 || s.eraPrompt) throw new Error('resolve the pending event first');
  if (s.params.treasury < OPEN_COST) throw new Error(NO_MONEY);
  const n = structuredClone(s);
  add(n, 'treasury', -OPEN_COST);
  n.world = newWorld(historicRoutes(data.world!, powerOf(s, data)!, s.year), {});
  write(n, '外洋へ出る船団を整えた。船乗りたちは契約書を読み返し、「帰りの船」の項目がないことに気づいた。');
  return n;
}

export const regionOf = (w: World, id: string): WorldRegion => {
  const r = w.map.regions.find((x) => x.id === id);
  if (!r) throw new Error(`unknown region: ${id}`);
  return r;
};

export const routeOpen = (s: GameState, cur: WorldState, r: WorldRegion): boolean =>
  cur.routes.includes(r.id) || s.year >= r.known + CHART_YEARS;

// まだどの国の船も着いていない海は、名前も分からない
export const isCharted = (s: GameState, cur: WorldState, r: WorldRegion): boolean => s.year >= r.known || cur.routes.includes(r.id);
export const placeName = (s: GameState, cur: WorldState, r: WorldRegion): string => (isCharted(s, cur, r) ? r.name : '海図のない海');

export function powerName(w: World, p: PowerId, year: number): string {
  const { name, later } = w.history.powers[p];
  return later && year >= later.from ? later.name : name;
}

// 今その地域に拠点を持つ、ほかの国
export function rivalsIn(s: GameState, data: GameData, id: string): Rival[] {
  return rivalsAt(data.world!, id, s.year, powerOf(s, data)!, worldOf(s, data)?.owners[id], s.accession.year);
}

// その地域を植民地にしている、ほかの国。いくつもの国が並べる地域では、だれも独り占めしていない
export function rivalHolder(s: GameState, data: GameData, r: WorldRegion): PowerId | undefined {
  return r.shared ? undefined : rivalsIn(s, data, r.id).find((x) => x.level === 'colony')?.power;
}

export const isClosed = (s: GameState, r: WorldRegion, me: PowerId): boolean =>
  r.closed !== undefined && r.closed.from <= s.year && s.year <= r.closed.to && !r.closed.except.includes(me);

// 戦う相手の強さ。無人の島では 1（1回で入植できる）
export function resistance(s: GameState, data: GameData, r: WorldRegion, goal: 'colony' | 'attack'): number {
  const rival = goal === 'attack' ? rivalHolder(s, data, r) : undefined;
  return rival ? Math.max(1, strengthOf(data.world!, rival, s.year)) : r.people ? r.native : 1;
}

// 船団がうまくいく見込み（植民地と攻撃は1年ごと）
export function fleetChance(s: GameState, data: GameData, r: WorldRegion, goal: FleetGoal): number {
  const bonus = (flag: string, v: number): number => (s.flags.includes(flag) ? v : 0);
  if (goal === 'explore') return clamp(0.8 - 0.1 * (r.far - 1) - (s.year < r.known ? 0.1 : 0) + bonus('shipyard', 0.1), 0.1, 0.9);
  if (goal === 'post') return clamp(0.85 - 0.1 * (r.native - 1) - 0.05 * (r.far - 1) + bonus('company', 0.05), 0.1, 0.9);
  if (goal === 'colony' && !r.people) return 0.9;
  const foothold = worldOf(s, data)?.held[r.id] ? 0.1 : 0;
  return clamp(0.15 + 0.7 * (s.params.military / 100) + (2 - resistance(s, data, r, goal)) * 0.1 - 0.04 * (r.far - 1) + foothold, 0.1, 0.9);
}

export function quellChance(s: GameState, strength: number): number {
  return clamp(0.2 + 0.7 * (s.params.military / 100) + (2 - strength) * 0.1, 0.1, 0.9);
}

export function reliefChance(s: GameState, r: WorldRegion, strength: number): number {
  return clamp(0.25 + 0.6 * (s.params.military / 100) + (2 - strength) * 0.12 - 0.04 * (r.far - 1), 0.1, 0.9);
}

export type WorldAction = FleetGoal | 'recall' | 'suppress' | 'concede' | 'relief' | 'cede' | 'self' | 'leave';
export interface WorldOption {
  action: WorldAction;
  label: string;
  detail: string;
  reason?: string; // あれば今は使えない
}

const SELF: WorldOption = { action: 'self', label: '自治を認める', detail: 'この地域からの収入は半分になるが、もう背かない。臣下の支持 −2' };

// その地域に対してできること
export function worldOptions(s: GameState, data: GameData, id: string): WorldOption[] {
  const me = powerOf(s, data);
  const cur = worldOf(s, data);
  if (!me || !cur || s.ending) return [];
  const w = data.world!;
  const r = regionOf(w, id);
  const h = cur.held[id];
  const poor = (cost: number): string | undefined => (s.params.treasury < cost ? NO_MONEY : undefined);
  const colony = h?.level === 'colony';

  if (h?.trouble?.kind === 'siege') {
    const by = powerName(w, h.trouble.by!, s.year);
    return [
      {
        action: 'relief',
        label: '援軍を送る',
        detail: `国庫 −${RELIEF.treasury}・軍事力 −${RELIEF.military}。見込み ${tenths(reliefChance(s, r, h.trouble.strength))}`,
        reason: poor(RELIEF.treasury),
      },
      { action: 'cede', label: '譲って和を結ぶ', detail: `${by}のものになる。民心 −3。戦争は起きにくくなる` },
    ];
  }
  if (h?.trouble) {
    return [
      {
        action: 'suppress',
        label: '兵を送って鎮める',
        detail: `国庫 −${QUELL.treasury}・軍事力 −${QUELL.military}。見込み ${tenths(quellChance(s, h.trouble.strength))}。犠牲と悪名が残る`,
        reason: poor(QUELL.treasury),
      },
      {
        action: 'concede',
        label: '求めを受け入れる',
        detail: `国庫 −${CONCEDE.treasury}。見込み ${tenths(CONCEDE.chance)}。植民地の不満も下がる`,
        reason: poor(CONCEDE.treasury),
      },
      ...(colony ? [SELF] : []),
      colony
        ? { action: 'leave', label: '独立を認める', detail: 'この地域を失う。臣下の支持 −3・外交の功績になる' }
        : { action: 'leave', label: '商館を引き払う', detail: 'この地域の商館がなくなる' },
    ];
  }
  if (cur.fleet?.target === id) return [{ action: 'recall', label: '船団を呼び戻す', detail: '臣下の支持 −2・失政 +1' }];

  const busy = cur.fleet && `船団は${placeName(s, cur, regionOf(w, cur.fleet.target))}へ向かっています`;
  const sail = (action: FleetGoal, label: string, detail: string, reason?: string): WorldOption => ({
    action, label, detail, reason: reason ?? busy ?? poor(FLEET[action].treasury),
  });
  const chance = (goal: FleetGoal): string => tenths(fleetChance(s, data, r, goal));

  if (!routeOpen(s, cur, r)) {
    const near = r.links.some((l) => l === 'home' || routeOpen(s, cur, regionOf(w, l)));
    return [
      sail(
        'explore', '船団を出して探検する', `国庫 −${FLEET.explore.treasury}。見込み ${chance('explore')}。成功すると航路が開く`,
        near ? undefined : 'となりの海まで航路がありません',
      ),
    ];
  }
  const out: WorldOption[] = [];
  const rival = rivalHolder(s, data, r);
  if (!h && !rival) {
    out.push(
      sail(
        'post', '商館を置く', `国庫 −${FLEET.post.treasury}。見込み ${chance('post')}。争いは少ないが、もうけは小さい`,
        isClosed(s, r, me) ? 'この国は、外国との行き来を閉ざしています' : undefined,
      ),
    );
  }
  const war = (goal: 'colony' | 'attack', what: string): string =>
    `国庫 −${FLEET[goal].treasury}・軍事力 −${FLEET[goal].military}、毎年 国庫 −${FLEET_YEAR.treasury}・軍事力 −${FLEET_YEAR.military}。` +
    `${resistance(s, data, r, goal)}勝で${what}。1年の勝つ見込み ${chance(goal)}`;
  if (!colony && rival) {
    const name = powerName(w, rival, s.year);
    out.push(
      sail(
        'attack', `${name}から奪う`, `${war('attack', '手に入る')}。本国でも戦争が起きやすくなる`,
        inUnion(w, me, rival, s.year) ? `${name}とは、同じ王をいただいています` : undefined,
      ),
    );
  } else if (!colony && !r.tradeOnly && !isIndependent(w, id, s.year, cur.owners[id])) {
    out.push(
      r.people
        ? sail('colony', '征服して植民地にする', `${war('colony', '植民地になる')}。現地の人びとに犠牲が出る`)
        : sail('colony', '入植する', `国庫 −${FLEET.colony.treasury}・軍事力 −${FLEET.colony.military}。見込み ${chance('colony')}。無人の島なので争いはない`),
    );
  }
  if (colony && !h.self) out.push(SELF);
  if (h) {
    out.push(
      colony && r.people
        ? { action: 'leave', label: '独立を認める', detail: 'この地域を失う。臣下の支持 −3・外交の功績になる' }
        : { action: 'leave', label: colony ? '引き払う' : '商館を引き払う', detail: 'この地域の拠点がなくなる' },
    );
  }
  return out;
}

export const addUnrest = (w: WorldState, v: number): void => {
  w.unrest = clamp(w.unrest + v, 0, 100);
};

const SAIL_TEXT: Record<FleetGoal, (place: string, rival: string) => string> = {
  explore: (place) => `${place}へ探検の船団を出した。海図の先は白く、絵師が暇つぶしに怪物を描き足している。`,
  post: (place) => `${place}へ、商館を置く船団を出した。積み荷は布と鏡、それに値切るのが上手な男が三人。`,
  colony: (place) => `${place}を植民地にするため、兵を乗せた船団を出した。そこに住む人びとの同意は、議題に上らなかった。`,
  attack: (place, rival) => `${rival}から${place}を奪うため、船団を出した。宣戦布告の手紙は、船団より後に届く手はずである。`,
};

export function applyWorldAction(s: GameState, data: GameData, id: string, action: WorldAction): GameState {
  const opt = worldOptions(s, data, id).find((o) => o.action === action);
  if (!opt) throw new Error(`world action not available: ${id}/${action}`);
  if (opt.reason) throw new Error(`world action not usable: ${id}/${action}（${opt.reason}）`);
  if (s.pending.length > 0 || s.eraPrompt) throw new Error('resolve the pending event first');
  const w = data.world!;
  const r = regionOf(w, id);
  const n = structuredClone(s);
  const cur = structuredClone(worldOf(s, data)!);
  n.world = cur;
  const h = cur.held[id] as Holding | undefined;
  const rng = restoreRng(s.rngState);
  const lucky = (chance: number): boolean => {
    const ok = rng.next() < chance;
    n.rngState = rng.state();
    return ok;
  };

  switch (action) {
    case 'explore':
    case 'post':
    case 'colony':
    case 'attack': {
      const rival = rivalHolder(s, data, r);
      add(n, 'treasury', -FLEET[action].treasury);
      add(n, 'military', -FLEET[action].military);
      cur.fleet = { target: id, goal: action, wins: 0, losses: 0 };
      if (action === 'attack') n.risks.push({ key: 'war', mult: 1.4, untilReignYear: s.reignYear + 3 });
      const place = placeName(s, cur, r);
      write(
        n,
        action === 'colony' && !r.people
          ? `${place}へ入植者を送り出した。応募の理由は、信仰が一割、借金が九割だった。`
          : SAIL_TEXT[action](place, rival ? powerName(w, rival, s.year) : ''),
      );
      break;
    }
    case 'recall':
      delete cur.fleet;
      add(n, 'court', -2);
      n.hidden.misrule += 1;
      write(n, '船団を呼び戻した。船長たちは、もう少しで着くところだったと口をそろえた。');
      break;
    case 'suppress':
      add(n, 'treasury', -QUELL.treasury);
      add(n, 'military', -QUELL.military);
      n.hidden.tyranny += 3;
      cur.victims += 2;
      if (lucky(quellChance(s, h!.trouble!.strength))) {
        delete h!.trouble;
        write(n, `${r.name}の反乱を兵で鎮めた。焼けた村の数は、報告書の末尾に小さく書かれている。`);
      } else {
        write(n, `${r.name}へ送った兵は敗れた。援軍を求める手紙は、届くまでに三か月かかっていた。`);
      }
      break;
    case 'concede':
      add(n, 'treasury', -CONCEDE.treasury);
      if (lucky(CONCEDE.chance)) {
        delete h!.trouble;
        addUnrest(cur, -8);
        n.hidden.deeds.civil += 2;
        write(n, `${r.name}の求めを受け入れ、税を軽くした。反乱は終わり、総督は「予定になかった平和」と報告した。`);
      } else {
        write(n, `${r.name}の求めを受け入れたが、反乱は収まらない。本国の約束が守られた例を、誰も思い出せなかったという。`);
      }
      break;
    case 'self':
      cur.held[id] = { level: 'colony', self: true };
      addUnrest(cur, -5);
      add(n, 'court', -2);
      n.hidden.deeds.reform += 3;
      write(n, `${r.name}に自治を認めた。議会が開かれ、最初の議題は本国への不満だった。`);
      break;
    case 'leave':
      delete cur.held[id];
      if (h!.level === 'post') {
        write(n, `${r.name}の商館を引き払った。看板だけが残り、翌週には別の店になっていた。`);
      } else if (!r.people) {
        cur.owners[id] = { since: s.year };
        write(n, `${r.name}を引き払った。島は、もとの静けさを取り戻した。`);
      } else {
        if (!r.shared) cur.owners[id] = { since: s.year, free: true };
        add(n, 'court', -3);
        n.hidden.deeds.diplomacy += 5;
        write(n, `${r.name}の独立を認めた。式典は和やかで、借金の話だけが持ち越された。`);
      }
      break;
    case 'relief': {
      const by = powerName(w, h!.trouble!.by!, s.year);
      add(n, 'treasury', -RELIEF.treasury);
      add(n, 'military', -RELIEF.military);
      if (lucky(reliefChance(s, r, h!.trouble!.strength))) {
        delete h!.trouble;
        n.hidden.deeds.martial += 5;
        write(n, `援軍が着き、${r.name}から${by}の船団を追い払った。港の酒場では三日のあいだ、全員が英雄だった。`);
      } else {
        write(n, `${r.name}への援軍は、${by}の船団を破れなかった。囲みは続いている。`);
      }
      break;
    }
    case 'cede': {
      const power = h!.trouble!.by!;
      delete cur.held[id];
      if (h!.level === 'colony' && !r.shared) cur.owners[id] = { since: s.year, power };
      add(n, 'popularity', -3);
      n.hidden.deeds.diplomacy += 3;
      n.risks.push({ key: 'war', mult: 0.7, untilReignYear: s.reignYear + 3 });
      write(n, `${r.name}を${powerName(w, power, s.year)}に譲り、和を結んだ。条約の文章は、どちらの国でも勝利と読めるように書かれている。`);
      break;
    }
  }
  return n;
}

export function setWorldRule(s: GameState, data: GameData, rule: WorldRule): GameState {
  const cur = worldOf(s, data);
  if (!cur || cur.rule === rule || s.ending) return s;
  const entry = {
    reignYear: s.reignYear, year: s.year, kind: 'event' as const,
    text: `植民地の治め方を「${RULES.find((x) => x.id === rule)!.label}」にした。`,
  };
  // 同じ年に何度も切り替えたときは、最後の1行だけを残す
  const last = s.log.at(-1);
  const again = last !== undefined && last.year === s.year && last.text.startsWith('植民地の治め方を「');
  return { ...s, world: { ...cur, rule }, log: [...(again ? s.log.slice(0, -1) : s.log), entry] };
}

export interface WorldTotals {
  colonies: number;
  posts: number;
  load: number; // 守る手間。植民地 1、商館と自治領 0.5
  guard: number; // 守れる数
  over: number;
  income: number; // 国庫の点／年
}

// 1年の取り分（その地域の実り1あたり）と、守る手間1あたりの費用
const YIELD = { colony: 0.3, self: 0.15, post: 0.22, companyPost: 0.3 };
const UPKEEP = 0.25;
const RULE_RATE: Record<WorldRule, number> = { squeeze: 2, normal: 1, loose: 0.6 };

export function worldTotals(s: GameState, data: GameData): WorldTotals {
  const cur = worldOf(s, data);
  const t = { colonies: 0, posts: 0, load: 0, guard: 0, over: 0, income: 0 };
  if (!cur) return t;
  const post = s.flags.includes('company') ? YIELD.companyPost : YIELD.post;
  let yields = 0;
  for (const [id, h] of Object.entries(cur.held)) {
    const colony = h.level === 'colony';
    t[colony ? 'colonies' : 'posts'] += 1;
    t.load += colony && !h.self ? 1 : 0.5;
    if (h.trouble) continue;
    yields += regionOf(data.world!, id).wealth * (!colony ? post : h.self ? YIELD.self : YIELD.colony * RULE_RATE[cur.rule]);
  }
  t.guard = Math.floor(4 + s.params.military / 8) + (s.flags.includes('shipyard') ? 2 : 0);
  t.over = Math.max(0, t.load - t.guard);
  t.income = Math.round(yields - UPKEEP * t.load);
  return t;
}

// 国の格に足す、海の向こうの広さ
export const heldScore = (held: WorldState['held']): number =>
  Object.values(held).reduce((a, h) => a + (h.level === 'post' ? 0.2 : h.self ? 0.3 : 0.45), 0);

export function overseasScore(s: GameState, data: GameData): number {
  return heldScore(worldOf(s, data)?.held ?? {});
}
