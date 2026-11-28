import type { NamePool } from './data';
import type { Accession, Dynasty, Rng } from './types';

function pick<T>(items: T[], rng: Rng, what: string): T {
  if (items.length === 0) throw new Error(`names: ${what} が空です`);
  return items[rng.int(0, items.length - 1)];
}

// 2字の名は given2 があればそこから、無ければ given から重複なしで2つ選ぶ
function twoCharGiven(pool: NamePool, rng: Rng): string {
  if (pool.given2 && pool.given2.length > 0) return pick(pool.given2, rng, 'given2');
  if (pool.given.length < 2) throw new Error('names: given が2字未満です');
  const a = rng.int(0, pool.given.length - 1);
  let b = rng.int(0, pool.given.length - 2);
  if (b >= a) b++;
  return pool.given[a] + pool.given[b];
}

// 実在の君主と同じ名前にならないよう、realNames に当たったら作り直す
const MAX_NAME_ATTEMPTS = 50;

export function generateRegnalName(d: Dynasty, pool: NamePool, acc: Accession, rng: Rng): string {
  const real = new Set(pool.realNames ?? []);
  let name = buildRegnalName(d, pool, acc, rng);
  for (let i = 1; i < MAX_NAME_ATTEMPTS && real.has(name); i++) name = buildRegnalName(d, pool, acc, rng);
  if (real.has(name)) throw new Error(`names: ${d.id} の名前の素材が実在の君主名しか作れません`);
  return name;
}

function buildRegnalName(d: Dynasty, pool: NamePool, _acc: Accession, rng: Rng): string {
  switch (d.region) {
    case 'west': {
      const name = pick(pool.westNames ?? [], rng, 'westNames');
      return `${name}${1 + rng.int(0, 3)}世`;
    }
    case 'japan':
      return `${pick(pool.given, rng, 'given')}仁`;
    default: {
      const surname = d.surname ?? '';
      const given = rng.next() < 0.5 ? pick(pool.given, rng, 'given') : twoCharGiven(pool, rng);
      return surname + given;
    }
  }
}

export function generateEraName(
  pool: NamePool,
  rng: Rng,
  avoid: string[] = [],
): string | undefined {
  const chars = pool.eraChars;
  if (!chars || chars.length < 2) return undefined;
  const taken = new Set(avoid);
  const n = chars.length;
  for (let i = 0; i < 20; i++) {
    const a = rng.int(0, n - 1);
    let b = rng.int(0, n - 2);
    if (b >= a) b++;
    const name = chars[a] + chars[b];
    if (!taken.has(name)) return name;
  }
  // 乱数で見つからなければ全組み合わせを順に走査（有限）
  for (let a = n - 1; a >= 0; a--) {
    for (let b = n - 1; b >= 0; b--) {
      if (a === b) continue;
      const name = chars[a] + chars[b];
      if (!taken.has(name)) return name;
    }
  }
  return undefined;
}
