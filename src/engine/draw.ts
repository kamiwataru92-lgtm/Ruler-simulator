import type { Accession, AccessionRoute, Dynasty, Period, Rng } from './types';

// mean を最頻値の目安にした三角分布（平均 = (min+max+mode)/3 となる mode を使う）
function triangular(rng: Rng, min: number, max: number, mean: number): number {
  if (max <= min) return min;
  const mode = Math.min(max, Math.max(min, 3 * mean - min - max));
  const u = rng.next();
  const f = (mode - min) / (max - min);
  return u < f
    ? min + Math.sqrt(u * (max - min) * (mode - min))
    : max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}

function drawRoute(period: Period, rng: Rng): AccessionRoute {
  const entries = (Object.entries(period.routes) as [AccessionRoute, number][]).filter(
    ([k, w]) => k !== 'founder' && w > 0,
  );
  if (entries.length === 0) return 'hereditary';
  return rng.pickWeighted(entries, ([, w]) => w)[0];
}

export function drawAccession(
  dynasties: Dynasty[],
  rng: Rng,
  opts?: { dynastyId?: string },
): Accession {
  let pool = dynasties;
  if (opts?.dynastyId !== undefined) {
    pool = dynasties.filter((d) => d.id === opts.dynastyId);
    if (pool.length === 0) throw new Error(`unknown dynastyId: ${opts.dynastyId}`);
  }
  const candidates = pool.flatMap((dynasty) => dynasty.periods.map((period) => ({ dynasty, period })));
  const { dynasty, period } = rng.pickWeighted(candidates, (c) => c.period.rulerCount);

  const year = rng.int(period.from, period.to);
  const { min, max, mean } = period.accessionAge;
  const age = Math.min(max, Math.max(min, Math.round(triangular(rng, min, max, mean))));

  const before = dynasty.periods
    .slice(0, dynasty.periods.indexOf(period))
    .reduce((sum, p) => sum + p.rulerCount, 0);
  const span = period.to - period.from + 1;
  const pos = Math.min(
    period.rulerCount - 1,
    Math.floor(((year - period.from) / span) * period.rulerCount),
  );
  const ordinal =
    period.ordinalStart !== undefined
      ? period.ordinalStart + pos
      : (dynasty.ordinalOffset ?? 0) + before + pos + 1;

  const route: AccessionRoute = ordinal === 1 ? 'founder' : drawRoute(period, rng);
  return { dynastyId: dynasty.id, periodId: period.id, year, age, route, ordinal };
}
