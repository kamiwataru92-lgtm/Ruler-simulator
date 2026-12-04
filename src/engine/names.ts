import type { NamePool } from './data';
import type { Accession, Dynasty, Rng } from './types';

// 名前は漢字の素材から完全ランダムに組み立てる。
// 実在の君主と同じ名前・同じ諱（姓が違っても）になったら作り直す
const MAX_NAME_ATTEMPTS = 100;
const TWO_CHAR_GIVEN_RATE = 0.6;

export function generateRegnalName(d: Dynasty, pool: NamePool, _acc: Accession, rng: Rng): string {
  const realFull = new Set(pool.realNames ?? []);
  const realGiven = new Set(pool.realGivenNames ?? []);
  for (let i = 0; i < MAX_NAME_ATTEMPTS; i++) {
    const { name, given } = buildRegnalName(d, pool, rng);
    if (!realFull.has(name) && !realGiven.has(given)) return name;
  }
  throw new Error(`names: ${d.id} の名前の素材から実在の君主と違う名前を作れません`);
}

function buildRegnalName(d: Dynasty, pool: NamePool, rng: Rng): { name: string; given: string } {
  switch (d.region) {
    case 'west': {
      // ローマ皇帝は「〇世」と数えなかったので、個人名・家名で呼ぶ
      if (pool.romanPraenomina && pool.romanCognomina) {
        const name = `${pick(pool.romanPraenomina, rng, 'romanPraenomina')}・${pick(pool.romanCognomina, rng, 'romanCognomina')}`;
        return { name, given: name };
      }
      const name = `${pick(pool.westNames ?? [], rng, 'westNames')}${1 + rng.int(0, 3)}世`;
      return { name, given: name };
    }
    case 'japan': {
      // 平安以降に多い「〇仁」と、古代風の2字の名を半々にする
      const given = rng.next() < 0.5 ? `${pick(pool.given, rng, 'given')}仁` : twoCharGiven(pool, rng);
      return { name: given, given };
    }
    default: {
      const given = rng.next() < TWO_CHAR_GIVEN_RATE ? twoCharGiven(pool, rng) : pick(pool.given, rng, 'given');
      return { name: (d.surname ?? '') + given, given };
    }
  }
}

function pick<T>(items: T[], rng: Rng, what: string): T {
  if (items.length === 0) throw new Error(`names: ${what} が空です`);
  return items[rng.int(0, items.length - 1)];
}

// 素材から重複しない2字を選ぶ
function twoCharGiven(pool: NamePool, rng: Rng): string {
  if (pool.given.length < 2) throw new Error('names: given が2字未満です');
  const a = rng.int(0, pool.given.length - 1);
  let b = rng.int(0, pool.given.length - 2);
  if (b >= a) b++;
  return pool.given[a] + pool.given[b];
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
