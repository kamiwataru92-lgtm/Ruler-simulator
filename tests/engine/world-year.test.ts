import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { advanceYear, fastForward, newGame, skipYears } from '../../src/engine/game';
import { landSummary, rankOf, landOf } from '../../src/engine/land';
import { overseasScore, rivalsIn, worldOf, worldOptions, worldTotals } from '../../src/engine/world';
import { advanceWorld, autoGovern, hasNewTrouble, worldSummary } from '../../src/engine/world-year';
import type { Fleet, GameState, Holding, Period, PowerId, WorldState } from '../../src/engine/types';
import { makeState } from '../helpers';

const real = loadGameData();
const france = real.dynasties.find((d) => d.id === 'france')!;
const POWERS: PowerId[] = ['spain', 'portugal', 'netherlands', 'england', 'france'];
const data: GameData = { ...real, events: [], dynasties: [...real.dynasties, ...POWERS.map((power) => ({ ...france, id: `sea-${power}`, power }))] };
const P = { treasury: 60, military: 60, popularity: 60, court: 50, health: 60, heir: 50 };
const bourbon = france.periods[2];
const peace: Period = { ...bourbon, annual: { ...bourbon.annual, war: 0 } };
const colony: Holding = { level: 'colony' };

const world = (o: Partial<WorldState> = {}): WorldState => ({ routes: [], held: {}, rule: 'normal', unrest: 0, victims: 0, owners: {}, ...o });
const sea = (power: PowerId, year: number, w?: Partial<WorldState>, o: Partial<GameState> = {}): GameState =>
  makeState({
    year, reignYear: 5, params: { ...P }, accession: { ...makeState().accession, dynastyId: `sea-${power}`, periodId: 'bourbon', year: year - 4 },
    ...(w ? { world: world(w) } : {}), ...o,
  });
const fleet = (target: string, goal: Fleet['goal'], wins = 0, losses = 0): Fleet => ({ target, goal, wins, losses });

// 条件に合う結果が出る seed を探す
function next(s: GameState, ok: (n: GameState) => boolean, p: Period = peace): GameState {
  for (let seed = 1; seed < 800; seed++) {
    const n = structuredClone({ ...s, seed });
    advanceWorld(n, data, p);
    if (ok(n)) return n;
  }
  throw new Error('no seed gives the wanted outcome');
}
const once = (s: GameState, p: Period = peace): GameState => {
  const n = structuredClone(s);
  advanceWorld(n, data, p);
  return n;
};
const lastText = (n: GameState): string => n.log.map((l) => l.text).join('\n');

describe('世界地図のない国', () => {
  it('何も変わらない', () => {
    const s = makeState();
    expect(once(s)).toEqual(s);
    const young = sea('england', 1550);
    expect(once(young)).toEqual(young);
  });

  it('開く年が来ると、治世の途中でも世界地図が開いて知らせが出る', () => {
    const n = once(sea('england', 1600));
    expect(n.world!.held).toEqual({});
    expect(lastText(n)).toContain('世界地図');
    // 開いたあとに即位した君主には、知らせは出ない
    expect(lastText(once(sea('england', 1620)))).not.toContain('世界地図');
  });
});

describe('船団', () => {
  it('探検に成功すると航路が開く。ヨーロッパで初めてなら名声も高まる', () => {
    const s = sea('portugal', 1440, { routes: ['canary'], fleet: fleet('senegal', 'explore') });
    const first = next(s, (n) => n.world!.routes.includes('senegal'));
    expect(first.world!.fleet).toBeUndefined();
    expect(first.params.popularity).toBe(64);
    expect(first.hidden.deeds.diplomacy).toBe(6);
    const later = next({ ...s, year: 1450 }, (n) => n.world!.routes.includes('senegal'));
    expect(later.params.popularity).toBe(60);
    expect(later.hidden.deeds.diplomacy).toBe(3);
  });

  it('探検に失敗すると船を失う', () => {
    const n = next(sea('portugal', 1440, { routes: ['canary'], fleet: fleet('senegal', 'explore') }), (x) => !x.world!.routes.includes('senegal'));
    expect(n.world!.fleet).toBeUndefined();
    expect(n.params).toMatchObject({ popularity: 58, military: 59 });
  });

  it('商館は1年で決まる', () => {
    const s = sea('netherlands', 1650, { fleet: fleet('madagascar', 'post') });
    expect(next(s, (n) => !!n.world!.held.madagascar).world!.held.madagascar).toEqual({ level: 'post' });
    expect(next(s, (n) => !n.world!.held.madagascar).world!.fleet).toBeUndefined();
  });

  it('植民地は現地の国の強さの数だけ勝つと手に入り、財宝と、犠牲と悪名が残る', () => {
    const s = sea('spain', 1525, { fleet: fleet('mexico', 'colony', 1) });
    const mid = next(s, (n) => n.world!.fleet?.wins === 2);
    expect(mid.world!.held.mexico).toBeUndefined();
    const won = next({ ...s, world: { ...s.world!, fleet: fleet('mexico', 'colony', 2) } }, (n) => !!n.world!.held.mexico);
    expect(won.world!.held.mexico).toEqual({ level: 'colony' });
    expect(won.params.treasury).toBeGreaterThan(P.treasury);
    expect(won.hidden.tyranny).toBeGreaterThanOrEqual(10);
    expect(won.world!.victims).toBeGreaterThanOrEqual(6);
    expect(lastText(won)).toContain('アステカ帝国');
  });

  it('無人の島への入植では、犠牲も悪名も出ない', () => {
    const n = next(sea('portugal', 1425, { routes: ['azores'], fleet: fleet('azores', 'colony') }), (x) => !!x.world!.held.azores);
    expect(n.hidden.tyranny).toBe(0);
    expect(n.world!.victims).toBe(0);
  });

  it('3回負けると船団は壊滅する', () => {
    const n = next(sea('spain', 1525, { fleet: fleet('mexico', 'colony', 1, 2) }), (x) => !x.world!.fleet && !x.world!.held.mexico);
    expect(n.hidden.misrule).toBeGreaterThanOrEqual(6);
  });

  it('国庫が尽きると引き返す', () => {
    const n = once(sea('spain', 1525, { fleet: fleet('mexico', 'colony', 2) }, { params: { ...P, treasury: 2 } }));
    expect(n.world!.fleet).toBeUndefined();
    expect(lastText(n)).toContain('国庫が尽き');
  });

  it('ほかの国に先を越されたら引き返す', () => {
    const n = once(sea('england', 1608, { fleet: fleet('canada', 'colony', 1) }));
    expect(n.world!.fleet).toBeUndefined();
    expect(n.world!.held.canada).toBeUndefined();
    expect(lastText(n)).toContain('フランス');
  });

  it('奪った植民地は自分のものになり、年表の元の持ち主は消える', () => {
    const s = sea('netherlands', 1630, { fleet: fleet('malacca', 'attack') });
    const n = next(s, (x) => !!x.world!.held.malacca);
    expect(n.world!.owners.malacca).toEqual({ since: 1630 });
    expect(n.hidden.deeds.martial).toBeGreaterThan(0);
  });

  it('船団が出ている間に君主が死んでも、結果の記録は残せる', () => {
    const s = sea('spain', 1525, { fleet: fleet('mexico', 'colony', 1) }, { ending: { kind: 'natural', year: 1525, age: 60, text: '' } });
    expect(worldSummary(s, data)).toMatchObject({ gained: [] });
    expect(worldOptions(s, data, 'mexico')).toEqual([]);
  });
});

describe('収入と不満', () => {
  const held = { mexico: colony, peru: colony, cuba: colony, granada: colony };
  const calm = (n: GameState): boolean => Object.values(n.world!.held).every((h) => !h.trouble);

  it('毎年の収入が国庫に入る', () => {
    const s = sea('spain', 1600, { held });
    expect(next(s, calm).params.treasury).toBe(60 + worldTotals(s, data).income);
  });

  it('しぼり取ると不満と悪名がたまり、ゆるめると早く収まる', () => {
    const after = (rule: WorldState['rule']) => next(sea('spain', 1600, { held, rule, unrest: 30 }), calm);
    const [hard, plain, soft] = [after('squeeze'), after('normal'), after('loose')];
    expect(hard.world!.unrest).toBeGreaterThan(30);
    expect(plain.world!.unrest).toBeLessThan(30);
    expect(soft.world!.unrest).toBeLessThan(plain.world!.unrest);
    expect(hard.hidden.tyranny).toBeGreaterThan(0);
    expect(plain.hidden.tyranny).toBe(0);
  });

  it('守れる数を大きく超えると、不満が増え、本国の民心も下がる', () => {
    const many = Object.fromEntries(['mexico', 'peru', 'cuba', 'granada', 'chile', 'laplata', 'florida', 'centralam', 'philippines', 'canary'].map((id) => [id, colony]));
    const s = sea('spain', 1600, { held: many }, { params: { ...P, military: 5 } });
    expect(worldTotals(s, data).over).toBeGreaterThan(3);
    const n = next(s, calm);
    expect(n.params.popularity).toBe(59);
    expect(n.world!.unrest).toBeGreaterThan(0);
  });
});

describe('反乱と独立', () => {
  it('不満が高いほど反乱が起きやすい。自治領と商館では起きない', () => {
    const count = (w: Partial<WorldState>): number => {
      let c = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const n = structuredClone(sea('spain', 1600, w, { seed }));
        advanceWorld(n, data, peace);
        if (Object.values(n.world!.held).some((h) => h.trouble?.kind === 'revolt')) c++;
      }
      return c;
    };
    const held = { mexico: colony, peru: colony, cuba: colony, granada: colony, chile: colony };
    expect(count({ held, unrest: 90 })).toBeGreaterThan(2 * count({ held, unrest: 10 }));
    const quiet = { mexico: { ...colony, self: true as const }, malabar: { level: 'post' as const } };
    expect(count({ held: quiet, unrest: 100 })).toBe(0);
  });

  it('放っておくと、2年目からは独立されることがある', () => {
    const revolt = (since: number) => sea('spain', 1600, { held: { mexico: { ...colony, trouble: { kind: 'revolt', since, strength: 3 } } } });
    for (let seed = 1; seed < 200; seed++) {
      const n = structuredClone({ ...revolt(4), seed });
      advanceWorld(n, data, peace);
      expect(n.world!.held.mexico).toBeDefined();
    }
    const n = next(revolt(3), (x) => !x.world!.held.mexico);
    expect(n.world!.owners.mexico).toEqual({ since: 1600, free: true });
    expect(n.params.court).toBeLessThan(P.court);
  });
});

describe('歴史の流れ', () => {
  it('史実で失った年に攻撃が始まる。即位した年には起こらない', () => {
    const s = sea('portugal', 1641);
    s.accession.year = 1640;
    const n = once(s);
    expect(n.world!.held.malacca.trouble).toMatchObject({ kind: 'siege', by: 'netherlands' });
    expect(n.world!.held.kongo.trouble).toMatchObject({ kind: 'siege', by: 'netherlands' });
    // 1641年に即位したオランダは、もうマラッカを持っている
    const dutch = sea('netherlands', 1642);
    dutch.accession.year = 1641;
    expect(worldOf(dutch, data)!.held.malacca).toEqual({ level: 'colony' });
  });

  it('防ぎきれば、その後も持ち続ける。防げなければ相手のものになる', () => {
    const s = sea('portugal', 1643, { held: { malacca: { ...colony, trouble: { kind: 'siege', since: 3, strength: 4, by: 'netherlands' } } }, owners: { malacca: { since: 1641 } } });
    const kept = next(s, (n) => !!n.world!.held.malacca && !n.world!.held.malacca.trouble);
    expect(next({ ...kept, year: 1650, reignYear: 12 }, () => true).world!.held.malacca.trouble).toBeUndefined();
    const lost = next(s, (n) => !n.world!.held.malacca);
    expect(lost.world!.owners.malacca).toEqual({ since: 1643, power: 'netherlands' });
  });

  it('1776年、北アメリカの入植地が独立を求める。自治を認めてあれば起きない', () => {
    const s = sea('england', 1776);
    s.accession.year = 1760;
    const n = once(s);
    for (const id of ['newengland', 'hudson', 'virginia']) expect(n.world!.held[id].trouble?.kind, id).toBe('revolt');
    const free = structuredClone(s);
    free.world = { ...worldOf(s, data)!, held: { virginia: { ...colony, self: true } } };
    expect(once(free).world!.held.virginia.trouble).toBeUndefined();
  });

  it('自分が先に作った植民地には、史実でそこへ来た国が攻めてくる', () => {
    const n = once(sea('england', 1619, { held: { java: colony } }));
    expect(n.world!.held.java.trouble).toMatchObject({ kind: 'siege', by: 'netherlands' });
    expect(once(sea('england', 1619, { held: { java: { level: 'post' } } })).world!.held.java.trouble).toBeUndefined();
  });

  it('自分の商館が攻められても、同じ地域にあるほかの国の植民地は消えない', () => {
    const n = once(sea('france', 1713, { held: { newfoundland: { level: 'post' } } }));
    expect(n.world!.held.newfoundland.trouble).toMatchObject({ kind: 'siege', by: 'england' });
    expect(rivalsIn(n, data, 'newfoundland')).toContainEqual({ power: 'england', level: 'colony' });
  });

  it('自分の植民地へ史実で来るはずだった国は、攻めてこなかった年でも、持ち主には数えない', () => {
    // 同じ王をいただくあいだは攻めてこない
    const union = once(sea('spain', 1597, { held: { ceylon: colony } }));
    expect(union.world!.held.ceylon).toEqual(colony);
    expect(rivalsIn(union, data, 'ceylon')).toEqual([]);
    // ほかの争いが続いているあいだも攻めてこない
    const revolt: Holding = { ...colony, trouble: { kind: 'revolt', since: 5, strength: 9 } };
    const busy = next(sea('england', 1619, { held: { java: revolt } }), (x) => x.world!.held.java?.trouble?.kind === 'revolt');
    expect(rivalsIn(busy, data, 'java').filter((x) => x.level === 'colony')).toEqual([]);
  });

  it('日本が国を閉ざすと、許された国のほかは、商館がその年になくなる', () => {
    for (const power of ['portugal', 'england', 'france'] as const) {
      const n = once(sea(power, 1639, { held: { japan: { level: 'post' } } }));
      expect(n.world!.held.japan, power).toBeUndefined();
      expect(lastText(n)).toContain('日本が国を閉ざした');
    }
    expect(once(sea('netherlands', 1639, { held: { japan: { level: 'post' } } })).world!.held.japan).toEqual({ level: 'post' });
  });

  it('戦争の多い時代ほど、ほかの国が攻めてくる', () => {
    const war: Period = { ...bourbon, annual: { ...bourbon.annual, war: 0.5 } };
    const n = next(sea('france', 1700), (x) => Object.values(x.world!.held).some((h) => h.trouble?.kind === 'siege'), war);
    const h = Object.values(n.world!.held).find((x) => x.trouble)!;
    expect(h.trouble!.by).not.toBe('france');
  });
});

describe('治世の進み方とのつながり', () => {
  it('海の向こうの抽選は、本国の抽選の並びを変えない', () => {
    const s = sea('france', 1700);
    expect(once(s).rngState).toBe(s.rngState);
    const plain: GameData = { ...data, world: undefined };
    for (let seed = 1; seed <= 30; seed++) {
      const g = newGame(data, seed, { dynastyId: 'sea-france' });
      expect(advanceYear(g, data).rngState).toBe(advanceYear(g, plain).rngState);
    }
  });

  it('早送りは、海の向こうで新しい反乱や攻撃が起きた年で止まる', () => {
    const s = sea('portugal', 1638);
    s.accession.year = 1638;
    const n = fastForward({ ...s, params: { ...P, health: 100, court: 100 } }, data, 10);
    expect(n.ending ? 1641 : n.year).toBeLessThanOrEqual(1641);
    const calmYear = sea('portugal', 1641, { held: { malacca: colony } });
    const siege = { ...calmYear, world: { ...calmYear.world!, held: { malacca: { ...colony, trouble: { kind: 'siege' as const, since: 5, strength: 3, by: 'netherlands' as const } } } } };
    expect(hasNewTrouble(calmYear, siege)).toBe(true);
    expect(hasNewTrouble(siege, siege)).toBe(false);
    // 片づいた年に、同じ地域でまた始まったとき
    const again = structuredClone(siege);
    again.world.held.malacca.trouble!.since = 7;
    expect(hasNewTrouble(siege, again)).toBe(true);
  });

  it('おまかせでは、余裕があれば兵を送る', () => {
    const trouble = { kind: 'revolt' as const, since: 4, strength: 3 };
    const s = sea('spain', 1600, { held: { mexico: { ...colony, trouble } } });
    expect(autoGovern(s, data).params.treasury).toBe(54);
    const poor = sea('spain', 1600, { held: { mexico: { ...colony, trouble } } }, { params: { ...P, treasury: 10 } });
    expect(autoGovern(poor, data)).toBe(poor);
    expect(() => skipYears(newGame(data, 3, { dynastyId: 'sea-spain' }), data, 10)).not.toThrow();
  });

  it('海外の広さが国の格に入り、結果に得た土地と失った土地が出る', () => {
    const s = sea('france', 1700);
    s.accession.year = 1700;
    const w = structuredClone(worldOf(s, data)!);
    delete w.held.canada;
    w.held.madagascar = { level: 'colony' };
    w.held.malabar = { level: 'colony' };
    const n = { ...s, world: { ...w, victims: 12 } };
    const sum = worldSummary(n, data)!;
    expect(sum.gained).toEqual(['マダガスカル', 'インド西岸']);
    expect(sum.lost).toEqual(['カナダ']);
    expect(sum.start).toEqual({ colonies: 5, posts: 5 });
    expect(sum.end).toEqual({ colonies: 6, posts: 4 });
    expect(sum.victims).toBe(2);
    expect(worldSummary(makeState(), data)).toBeUndefined();
    const map = data.maps.west;
    expect(rankOf(landOf(s, data), map, 20)).toBe('覇権国');
    expect(overseasScore(s, data)).toBeGreaterThan(0);
  });

  it('即位したときの国の格にも、海外が入る', () => {
    const withSea: GameData = { ...data, territories: { ...data.territories, 'sea-england': data.territories.england } };
    const s = sea('england', 1700, undefined, { ending: { kind: 'natural', year: 1700, age: 60, text: '' } });
    expect(landSummary(s, withSea)!.startRank).toBe('大国');
  });
});
