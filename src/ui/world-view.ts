import type { GameData } from '../engine/data';
import { isIndependent } from '../engine/history';
import type { Fleet, GameState, Holding, PowerId, WorldMap, WorldRegion, WorldRule, WorldState } from '../engine/types';
import {
  isCharted, placeName, powerName, powerOf, resistance, rivalHolder, rivalsIn, routeOpen, worldOf, worldOptions, worldStatus, worldTotals,
  type WorldOption, type WorldTotals,
} from '../engine/world';

// 世界地図の画面に渡す情報。どの地域をどう塗り、何と書くかをここで決める

export type Tone = 'colony' | 'self' | 'post' | 'trouble' | 'rival' | 'free' | 'unknown';

export interface RegionView {
  region: WorldRegion;
  name: string;
  label: string; // 地図の上の字
  tone: Tone;
  status: string;
  held?: Holding;
  holder?: PowerId; // tone が rival のとき、植民地にしている国
  flags: PowerId[]; // 同じ地域に拠点を持つ、ほかの国
  reachable: boolean; // 航路はまだないが、となりの海までは来ている
  fleet: boolean; // 船団が向かっている
}

interface Point {
  x: number;
  y: number;
}

export interface WorldView {
  status: 'closed' | 'open';
  opensIn: number; // 何もしなくても世界地図が開く年
  map: WorldMap;
  home: Point;
  regions: RegionView[]; // 閉じているあいだは空
  troubled: string[]; // 反乱か攻撃を受けている地域
  path: Point[]; // 船団が通る道すじ
  fleet?: Fleet & { need: number }; // need は勝つ必要のある数
  totals: WorldTotals;
  rule: WorldRule;
  unrest: number;
  powerName: (p: PowerId) => string;
  options: (id: string) => WorldOption[];
}

function heldStatus(h: Holding, name: (p: PowerId) => string): Pick<RegionView, 'tone' | 'status'> {
  if (h.trouble) return { tone: 'trouble', status: h.trouble.kind === 'siege' ? `${name(h.trouble.by!)}が攻撃中` : '反乱' };
  if (h.self) return { tone: 'self', status: '自治領' };
  return h.level === 'colony' ? { tone: 'colony', status: '自国の植民地' } : { tone: 'post', status: '自国の商館' };
}

// 本国から target まで、開いた航路だけをたどる、いちばん短い道
function fleetPath(s: GameState, map: WorldMap, home: Point, cur: WorldState): Point[] {
  const target = cur.fleet?.target;
  if (!target) return [];
  const byId = new Map(map.regions.map((r) => [r.id, r]));
  const from = new Map<string, string>(); // 地域 → 1つ手前の地域
  const queue = map.regions.filter((r) => r.links.includes('home')).map((r) => r.id);
  for (const id of queue) from.set(id, 'home');
  for (const id of queue) {
    if (id === target) break;
    const r = byId.get(id)!;
    if (!routeOpen(s, cur, r)) continue;
    for (const next of r.links) {
      if (next === 'home' || from.has(next)) continue;
      from.set(next, id);
      queue.push(next);
    }
  }
  if (!from.has(target)) return [];
  const out: Point[] = [];
  for (let id = target; id !== 'home'; id = from.get(id)!) out.unshift({ x: byId.get(id)!.x, y: byId.get(id)!.y });
  return [home, ...out];
}

export function worldView(s: GameState, data: GameData): WorldView | undefined {
  const status = worldStatus(s, data);
  const me = powerOf(s, data);
  const w = data.world;
  if (status === 'none' || !me || !w) return undefined;
  const nameOf = (p: PowerId): string => powerName(w, p, s.year);
  const cur = worldOf(s, data);
  const home = w.map.homes[me];
  const base = {
    status, opensIn: w.history.powers[me].auto, map: w.map, home, totals: worldTotals(s, data),
    powerName: nameOf, options: (id: string) => worldOptions(s, data, id),
  };
  if (!cur) return { ...base, regions: [], troubled: [], path: [], rule: 'normal', unrest: 0 };

  const regions = w.map.regions.map((r): RegionView => {
    const held = cur.held[r.id];
    const open = routeOpen(s, cur, r);
    const holder = rivalHolder(s, data, r);
    const near = r.links.some((l) => l === 'home' || routeOpen(s, cur, w.map.regions.find((x) => x.id === l)!));
    const seen = {
      region: r,
      name: placeName(s, cur, r),
      label: isCharted(s, cur, r) ? r.label.text : '？',
      held,
      reachable: !open && near,
      fleet: cur.fleet?.target === r.id,
      flags: [...new Set(rivalsIn(s, data, r.id).map((x) => x.power))].filter((p) => held || p !== holder),
    };
    if (held) return { ...seen, ...heldStatus(held, nameOf) };
    if (holder) return { ...seen, tone: 'rival', holder, status: `${nameOf(holder)}の植民地` };
    if (!open) return { ...seen, tone: 'unknown', status: '航路なし' };
    const free = isIndependent(w, r.id, s.year, cur.owners[r.id]) ? '独立した国' : r.people ? '現地の人びとの土地' : '無人の島';
    return { ...seen, tone: 'free', status: free };
  });

  const f = cur.fleet;
  const fighting = f && (f.goal === 'colony' || f.goal === 'attack');
  const target = f && w.map.regions.find((r) => r.id === f.target)!;
  return {
    ...base,
    regions,
    troubled: regions.filter((r) => r.held?.trouble).map((r) => r.region.id),
    path: fleetPath(s, w.map, home, cur),
    fleet: f && { ...f, need: fighting ? resistance(s, data, target!, f.goal as 'colony' | 'attack') : 1 },
    rule: cur.rule,
    unrest: cur.unrest,
  };
}
