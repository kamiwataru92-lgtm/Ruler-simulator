import { riskMult } from './fate';
import { mark } from './land';
import type { Dynasty, Effect, GameEvent, GameState, ParamKey, Period, Rng, WorldState, WorldWhen } from './types';

const clamp100 = (x: number): number => Math.min(100, Math.max(0, x));

const within = (v: number, r?: [number, number]): boolean => !r || (v >= r[0] && v <= r[1]);

// 海の向こうの条件。世界地図が開いていない君主には、決して当てはまらない
function worldMatches(w: WorldState | undefined, c: WorldWhen): boolean {
  if (!w) return false;
  const held = Object.values(w.held);
  const colonies = held.filter((h) => h.level === 'colony').length;
  return (
    within(colonies, c.colonies) &&
    within(held.length - colonies, c.posts) &&
    within(w.unrest, c.unrest) &&
    (!c.holds || c.holds.some((id) => id in w.held)) &&
    (!c.colonyIn || c.colonyIn.some((id) => w.held[id]?.level === 'colony' && !w.held[id].self)) &&
    !c.unopened?.some((id) => w.routes.includes(id))
  );
}

// 出来事・施策の when 条件（params の範囲・在位年数・年齢・フラグ・領土・海の向こう）
export function whenMatches(s: GameState, w: GameEvent['when']): boolean {
  if (!w) return true;
  if (w.params) {
    for (const k of Object.keys(w.params) as ParamKey[]) {
      if (!within(s.params[k], w.params[k])) return false;
    }
  }
  if (w.minReignYear !== undefined && s.reignYear < w.minReignYear) return false;
  if (w.minAge !== undefined && s.age < w.minAge) return false;
  if (w.maxAge !== undefined && s.age > w.maxAge) return false;
  if (w.flags && !w.flags.every((f) => s.flags.includes(f))) return false;
  if (w.notFlags && w.notFlags.some((f) => s.flags.includes(f))) return false;
  if (w.land && !w.land.own.every((id) => s.land?.[id]?.status === 'own')) return false;
  if (w.world && !worldMatches(s.world, w.world)) return false;
  return true;
}

export function eligibleEvents(s: GameState, pool: GameEvent[], d: Dynasty, p: Period): GameEvent[] {
  return pool.filter((e) => {
    if (e.regions && !e.regions.includes(d.region)) return false;
    if (e.dynasties && !e.dynasties.includes(d.id)) return false;
    if (e.notDynasties?.includes(d.id)) return false;
    if (e.minYear !== undefined && s.year < e.minYear) return false;
    if (e.maxYear !== undefined && s.year > e.maxYear) return false;
    if (e.periodTags && !e.periodTags.some((t) => p.tags.includes(t))) return false;
    if (!e.repeatable && s.usedEvents.includes(e.id)) return false;
    if (s.pending.includes(e.id)) return false;
    // 年号のない君主（朝鮮・大化以前の日本など）には、年号を前提にした出来事を出さない
    if (e.text.includes('{era}') && !s.eraName) return false;
    return whenMatches(s, e.when);
  });
}

export function selectEvents(s: GameState, pool: GameEvent[], d: Dynasty, p: Period, rng: Rng): GameEvent[] {
  const roll = rng.next();
  const count = roll < 0.15 ? 0 : roll < 0.7 ? 1 : 2;
  const weight = (e: GameEvent): number =>
    e.weight * (e.riskKey ? p.annual[e.riskKey] * riskMult(s, e.riskKey) * 10 : 1);
  const left = eligibleEvents(s, pool, d, p).filter((e) => weight(e) > 0);
  const picked: GameEvent[] = [];
  while (picked.length < count && left.length > 0) {
    const e = rng.pickWeighted(left, weight);
    picked.push(e);
    left.splice(left.indexOf(e), 1);
  }
  return picked;
}

// 効果を n に書き込む（n は呼び出し側で複製済みのもの）。出来事の選択肢と施策で共通
export function applyEffect(n: GameState, fx: Effect, reignYear: number): void {
  for (const k of Object.keys(fx.params ?? {}) as ParamKey[]) {
    n.params[k] = clamp100(n.params[k] + (fx.params?.[k] ?? 0));
  }
  for (const k of Object.keys(fx.deeds ?? {}) as (keyof GameState['hidden']['deeds'])[]) {
    n.hidden.deeds[k] = Math.max(0, n.hidden.deeds[k] + (fx.deeds?.[k] ?? 0));
  }
  // 暴虐・失政は上限なしで積み上げる（長い治世は posthumous.ts で年数に応じて換算する）
  if (fx.tyranny) n.hidden.tyranny = Math.max(0, n.hidden.tyranny + fx.tyranny);
  if (fx.misrule) n.hidden.misrule = Math.max(0, n.hidden.misrule + fx.misrule);
  for (const r of fx.risk ?? []) {
    n.risks.push({ key: r.key, mult: r.mult, untilReignYear: reignYear + r.years });
  }
  for (const f of fx.setFlags ?? []) if (!n.flags.includes(f)) n.flags.push(f);
  if (fx.clearFlags) n.flags = n.flags.filter((f) => !fx.clearFlags!.includes(f));
  if (fx.world && n.world) {
    n.world.unrest = clamp100(n.world.unrest + (fx.world.unrest ?? 0));
    n.world.victims = Math.max(0, n.world.victims + (fx.world.victims ?? 0));
    n.world.routes = [...new Set([...n.world.routes, ...(fx.world.routes ?? [])])];
  }
  for (const id of fx.land?.lose ?? []) {
    if (!n.land?.[id]) continue;
    delete n.land[id];
    mark(n, id);
  }
}

export function applyChoice(s: GameState, ev: GameEvent, choiceId: string): GameState {
  const choice = ev.choices.find((c) => c.id === choiceId);
  if (!choice) throw new Error(`unknown choice: ${ev.id}/${choiceId}`);
  const n: GameState = structuredClone(s);
  applyEffect(n, choice.effect, s.reignYear);

  if (!n.usedEvents.includes(ev.id)) n.usedEvents.push(ev.id);
  n.pending = n.pending.filter((id) => id !== ev.id);
  n.log.push({ reignYear: s.reignYear, year: s.year, text: choice.result, kind: 'event' });
  if (choice.effect.ending) n.ending = { kind: choice.effect.ending, year: s.year, age: s.age, text: choice.result };
  return n;
}
