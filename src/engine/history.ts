import type { GameData } from './data';
import type { Holding, OverseasLevel, PowerId, WorldState } from './types';

// 植民地の年表（data/world/history.json）を読む純粋関数。
// me は自分の国。自分の国の行はプレイヤーが決めることなので、ほかの国の動きには数えない

export type World = NonNullable<GameData['world']>;
export type Owner = WorldState['owners'][string];
export interface Rival {
  power: PowerId;
  level: OverseasLevel;
}

const rowsOf = (w: World, region: string) => w.history.regions[region] ?? [];

// 独立した国には植民地を作れない。自分の国から独立したときは owner.free
export function isIndependent(w: World, region: string, year: number, owner?: Owner): boolean {
  return owner?.free === true || rowsOf(w, region).some((e) => e.by === 'independence' && e.to! < year);
}

// その年にその地域に拠点を持つ、ほかの国。start は即位の年で、それより前のことは年表どおりに起きている
export function rivalsAt(w: World, region: string, year: number, me: PowerId, owner?: Owner, start = 0): Rival[] {
  if (isIndependent(w, region, year, owner)) return [];
  const rows = rowsOf(w, region).filter((e) => e.power !== me && e.level !== 'route');
  const comes = (after: number): boolean => rows.some((e) => e.level === 'colony' && e.from > after && e.from <= year);
  const out: Rival[] = rows
    .filter((e) => {
      if (e.from > year) return false;
      if (owner && e.level === 'colony' && e.from <= owner.since) return false;
      // 自分の国に取られて終わるはずだった行は、自分で取らない限り、次の国が来るまで続く
      return year <= (e.to ?? Infinity) || (e.by === me && e.to! >= start && !comes(e.from));
    })
    .map(({ power, level }) => ({ power, level: level as OverseasLevel }));
  if (owner?.power && !comes(owner.since)) out.push({ power: owner.power, level: 'colony' });
  return out;
}

export function historicHoldings(w: World, me: PowerId, year: number): Record<string, Holding> {
  const out: Record<string, Holding> = {};
  for (const { id } of w.map.regions) {
    const e = rowsOf(w, id).find((x) => x.power === me && x.level !== 'route' && x.from <= year && year <= (x.to ?? Infinity));
    if (e) out[id] = { level: e.level as OverseasLevel };
  }
  return out;
}

// 自分の国の船が行ったことのある地域
export function historicRoutes(w: World, me: PowerId, year: number): string[] {
  return w.map.regions.filter((r) => rowsOf(w, r.id).some((e) => e.power === me && e.from <= year)).map((r) => r.id);
}

// 海での強さ。海に出る前は 0
export function strengthOf(w: World, power: PowerId, year: number): number {
  let cur = 0;
  for (const [from, v] of w.history.powers[power].strength) if (from <= year) cur = v;
  return cur;
}

// 同じ王をいただく国どうしは争わない
export function inUnion(w: World, a: PowerId, b: PowerId, year: number): boolean {
  return w.history.unions.some((u) => u.powers.includes(a) && u.powers.includes(b) && u.from <= year && year <= u.to);
}

export interface Loss {
  region: string;
  by: PowerId | 'native' | 'independence';
}

// 自分の国が史実で失った年に、その地域と相手を返す。自分から引き払ったものは入れない
export function lossesAt(w: World, me: PowerId, year: number): Loss[] {
  return w.map.regions.flatMap(({ id }) =>
    rowsOf(w, id).flatMap((e) =>
      e.power === me && e.level !== 'route' && e.to === year - 1 && e.by && e.by !== 'left' ? [{ region: id, by: e.by }] : [],
    ),
  );
}

// ほかの国が植民地を作り始める年。並んで持てる地域は入れない
export function claimsAt(w: World, me: PowerId, year: number): { region: string; by: PowerId }[] {
  return w.map.regions.flatMap(({ id, shared }) =>
    shared ? [] : rowsOf(w, id).flatMap((e) => (e.power !== me && e.level === 'colony' && e.from === year ? [{ region: id, by: e.power }] : [])),
  );
}
