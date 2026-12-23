import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { newGame } from '../../src/engine/game';
import type { GameState } from '../../src/engine/types';
import { startWorld } from '../../src/engine/world';
import { worldView, type RegionView, type WorldView } from '../../src/ui/world-view';

const data = loadGameData();

function reign(dynastyId: string, year: number, o: Partial<GameState> = {}): GameState {
  const base = newGame(data, 3, { dynastyId });
  return { ...base, accession: { ...base.accession, year }, year, age: 30, pending: [], flags: [], ...o };
}
const view = (s: GameState): WorldView => worldView(s, data)!;
const at = (v: WorldView, id: string): RegionView => v.regions.find((r) => r.region.id === id)!;

describe('worldView', () => {
  it('海へ出られない君主には、世界地図の情報がない', () => {
    expect(worldView(reign('tang', 700), data)).toBeUndefined();
    expect(worldView(reign('england', 1450), data)).toBeUndefined();
    expect(worldView(reign('portugal', 1300), data)).toBeUndefined();
  });

  it('船団を整える前は閉じている。放っておいても開く年が分かる', () => {
    const v = view(reign('england', 1550));
    expect(v.status).toBe('closed');
    expect(v.opensIn).toBe(1600);
    expect(v.regions).toEqual([]);
  });

  it('自国の植民地・商館、ほかの国の植民地と商館、だれのものでもない地域を分ける', () => {
    const v = view(reign('portugal', 1550));
    expect(v.status).toBe('open');
    expect(at(v, 'malabar')).toMatchObject({ tone: 'colony', status: '自国の植民地', label: 'インド西岸' });
    expect(at(v, 'japan')).toMatchObject({ tone: 'post', status: '自国の商館' });
    expect(at(v, 'mexico')).toMatchObject({ tone: 'rival', holder: 'spain', status: 'スペインの植民地' });
    const nl = view(reign('netherlands', 1660));
    expect(at(nl, 'malabar').tone).toBe('post');
    // 並んで拠点を持てる地域では、ほかの国の拠点は旗で示す
    expect(at(nl, 'malabar').flags).toEqual(expect.arrayContaining(['portugal', 'england']));
    expect(at(nl, 'antilles').flags).toEqual(expect.arrayContaining(['england', 'france']));
    expect(at(nl, 'cape').flags).toEqual([]);
    expect(at(nl, 'malacca').flags).toEqual([]); // 1641年にポルトガルから取った後
    expect(at(view(reign('england', 1700)), 'hudson').flags).toEqual([]);
  });

  it('航路のない地域は塗り分け、海図にもない海は名前を出さない。となりまで来ていれば探検できると分かる', () => {
    const v = view(reign('portugal', 1430));
    expect(at(v, 'senegal')).toMatchObject({ tone: 'unknown', name: '海図のない海', label: '？', status: '航路なし', reachable: true });
    expect(at(v, 'japan')).toMatchObject({ tone: 'unknown', label: '？', reachable: false });
    // ほかの国が行ったことのある所は、航路がなくても名前が分かる
    const e = view(reign('england', 1600));
    expect(at(e, 'peru')).toMatchObject({ name: 'ペルー', tone: 'rival', holder: 'spain' });
  });

  it('自治領、反乱、攻撃、船団の行き先が分かる', () => {
    const s = reign('spain', 1600);
    const w = startWorld(s, data)!;
    w.held.cuba = { level: 'colony', self: true };
    w.held.chile = { level: 'colony', trouble: { kind: 'revolt', since: 1, strength: 2 } };
    w.held.philippines = { level: 'colony', trouble: { kind: 'siege', since: 1, strength: 2, by: 'netherlands' } };
    w.fleet = { target: 'virginia', goal: 'colony', wins: 1, losses: 0 };
    const v = view({ ...s, world: w });
    expect(at(v, 'cuba')).toMatchObject({ tone: 'self', status: '自治領' });
    expect(at(v, 'chile')).toMatchObject({ tone: 'trouble', status: '反乱' });
    expect(at(v, 'philippines')).toMatchObject({ tone: 'trouble', status: 'オランダが攻撃中' });
    expect(at(v, 'virginia').fleet).toBe(true);
    expect(v.troubled).toEqual(['philippines', 'chile'].sort((a, b) => v.regions.findIndex((r) => r.region.id === a) - v.regions.findIndex((r) => r.region.id === b)));
  });

  it('船団の道すじは、本国から開いた航路だけを通って行き先に着く', () => {
    const s = reign('portugal', 1500);
    const w = startWorld(s, data)!;
    w.fleet = { target: 'ceylon', goal: 'explore', wins: 0, losses: 0 };
    const v = view({ ...s, world: w });
    expect(v.path[0]).toEqual(data.world!.map.homes.portugal);
    const ids = v.path.slice(1).map((p) => v.regions.find((r) => r.region.x === p.x && r.region.y === p.y)!.region.id);
    expect(ids.at(-1)).toBe('ceylon');
    expect(ids).toContain('cape'); // アフリカの南を回る
    for (const id of ids.slice(0, -1)) expect(at(v, id).tone, id).not.toBe('unknown');
    expect(view(reign('portugal', 1500)).path).toEqual([]);
  });

  it('独立した国と無人の島は、そうと書く', () => {
    const v = view(reign('netherlands-kingdom', 1850));
    expect(at(v, 'mexico')).toMatchObject({ tone: 'free', status: '独立した国' });
    const p = view(reign('portugal', 1520));
    expect(at(p, 'mascarene').status).toBe(at(p, 'mascarene').tone === 'unknown' ? '航路なし' : '無人の島');
    expect(at(view(reign('netherlands', 1620)), 'java').status).toBe('自国の植民地');
  });
});
