import type { GameData } from './data';
import { applyEffect, whenMatches } from './events';
import { currentPeriod } from './game';
import { syncPolicyLand } from './land';
import { restoreRng } from './rng';
import { fillTemplate, reword } from './text';
import type { GameState, Policy } from './types';

export type { Policy, PolicyCategory, PolicyOutcome } from './types';

export interface PolicyOption {
  policy: Policy;
  usable: boolean;
  reason?: string;
}

// 戦争の勝率：軍事力 0 で 1 割、100 で 9 割
export function warChance(s: GameState): number {
  const m = Math.min(100, Math.max(0, s.params.military));
  return 0.1 + 0.8 * (m / 100);
}

// 時代・地域・when の条件を満たす施策だけを返す。使えないものは理由つき
export function availablePolicies(s: GameState, data: GameData): PolicyOption[] {
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId);
  if (!d) throw new Error(`unknown dynasty: ${s.accession.dynastyId}`);
  const p = currentPeriod(s, data);
  const out: PolicyOption[] = [];
  for (const policy of data.policies) {
    if (policy.regions && !policy.regions.includes(d.region)) continue;
    if (policy.dynasties && !policy.dynasties.includes(d.id)) continue;
    if (policy.periodTags && !policy.periodTags.some((t) => p.tags.includes(t))) continue;
    if (policy.minYear !== undefined && s.year < policy.minYear) continue;
    if (policy.maxYear !== undefined && s.year > policy.maxYear) continue;
    if (!whenMatches(s, policy.when)) continue;
    // 属領を手放す施策は、手放せる属領があるときだけ
    const give = policy.success.effect.holdings ?? 0;
    if (give < 0 && (s.holdings ?? 0) < -give) continue;
    const reason = unusableReason(s, policy);
    out.push(reason ? { policy, usable: false, reason } : { policy, usable: true });
  }
  return out;
}

// policyCooldowns[id] はその年（在位年）まで使えないという意味
function unusableReason(s: GameState, policy: Policy): string | undefined {
  const until = s.policyCooldowns?.[policy.id];
  if (until !== undefined && s.reignYear <= until) return `あと ${until - s.reignYear + 1} 年は使えません`;
  if (s.params.treasury < policy.cost) return 'お金が足りません';
  return undefined;
}

export function applyPolicy(s: GameState, data: GameData, policyId: string): GameState {
  if (s.ending) throw new Error('the reign has already ended');
  const opt = availablePolicies(s, data).find((o) => o.policy.id === policyId);
  if (!opt) throw new Error(`policy not available: ${policyId}`);
  if (!opt.usable) throw new Error(`policy not usable: ${policyId}（${opt.reason}）`);
  const policy = opt.policy;
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;

  const n: GameState = structuredClone(s);
  n.params.treasury = Math.max(0, n.params.treasury - policy.cost);

  let outcome = policy.success;
  if (policy.chance !== undefined) {
    const rng = restoreRng(s.rngState);
    const chance = policy.chance === 'military' ? warChance(s) : policy.chance;
    if (rng.next() >= chance && policy.failure) outcome = policy.failure;
    n.rngState = rng.state();
  }

  const fx = outcome.effect;
  applyEffect(n, fx, s.reignYear);
  let landNote = '';
  if (fx.holdings) {
    n.holdings = Math.max(0, (s.holdings ?? 0) + fx.holdings);
    const names = syncPolicyLand(n, data, fx.holdings, policy.land);
    if (names.length > 0) {
      const what = fx.holdings < 0 ? 'が国を離れた' : policy.land === 'own' ? 'が直轄領になった' : 'が属国になった';
      landNote = `（${names.join('・')}${what}）`;
    }
  }

  const text = fillTemplate(outcome.text, s, d) + landNote;
  n.log.push({ reignYear: s.reignYear, year: s.year, text: `${reword(d, policy.label)}：${text}`, kind: 'event' });
  n.policyCooldowns = { ...(s.policyCooldowns ?? {}), [policy.id]: s.reignYear + policy.cooldown - 1 };
  if (fx.ending) n.ending = { kind: fx.ending, year: s.year, age: s.age, text };
  return n;
}
