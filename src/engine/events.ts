import { riskMult } from './fate';
import type { Dynasty, GameEvent, GameState, ParamKey, Period, Rng } from './types';

const clamp100 = (x: number): number => Math.min(100, Math.max(0, x));

export function eligibleEvents(s: GameState, pool: GameEvent[], d: Dynasty, p: Period): GameEvent[] {
  return pool.filter((e) => {
    if (e.regions && !e.regions.includes(d.region)) return false;
    if (e.dynasties && !e.dynasties.includes(d.id)) return false;
    if (e.periodTags && !e.periodTags.some((t) => p.tags.includes(t))) return false;
    if (!e.repeatable && s.usedEvents.includes(e.id)) return false;
    if (s.pending.includes(e.id)) return false;
    // 年号のない君主（朝鮮・大化以前の日本など）には、年号を前提にした出来事を出さない
    if (e.text.includes('{era}') && !s.eraName) return false;
    const w = e.when;
    if (!w) return true;
    if (w.params) {
      for (const k of Object.keys(w.params) as ParamKey[]) {
        const r = w.params[k];
        if (r && (s.params[k] < r[0] || s.params[k] > r[1])) return false;
      }
    }
    if (w.minReignYear !== undefined && s.reignYear < w.minReignYear) return false;
    if (w.minAge !== undefined && s.age < w.minAge) return false;
    if (w.maxAge !== undefined && s.age > w.maxAge) return false;
    if (w.flags && !w.flags.every((f) => s.flags.includes(f))) return false;
    if (w.notFlags && w.notFlags.some((f) => s.flags.includes(f))) return false;
    return true;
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

export function applyChoice(s: GameState, ev: GameEvent, choiceId: string): GameState {
  const choice = ev.choices.find((c) => c.id === choiceId);
  if (!choice) throw new Error(`unknown choice: ${ev.id}/${choiceId}`);
  const fx = choice.effect;
  const n: GameState = structuredClone(s);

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
    n.risks.push({ key: r.key, mult: r.mult, untilReignYear: s.reignYear + r.years });
  }
  for (const f of fx.setFlags ?? []) if (!n.flags.includes(f)) n.flags.push(f);
  if (fx.clearFlags) n.flags = n.flags.filter((f) => !fx.clearFlags!.includes(f));

  if (!n.usedEvents.includes(ev.id)) n.usedEvents.push(ev.id);
  n.pending = n.pending.filter((id) => id !== ev.id);
  n.log.push({ reignYear: s.reignYear, year: s.year, text: choice.result, kind: 'event' });
  if (fx.ending) n.ending = { kind: fx.ending, year: s.year, age: s.age, text: choice.result };
  return n;
}
