import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { claimsAt, historicHoldings, historicRoutes, inUnion, isIndependent, lossesAt, rivalsAt, strengthOf } from '../../src/engine/history';
import type { OverseasLevel, PowerId } from '../../src/engine/types';

const w = loadGameData().world!;
const holds = (me: PowerId, year: number, level: OverseasLevel): string[] =>
  Object.entries(historicHoldings(w, me, year)).filter(([, h]) => h.level === level).map(([id]) => id).sort();
const colony = (region: string, year: number, me: PowerId, owner?: Parameters<typeof rivalsAt>[4]): PowerId[] =>
  rivalsAt(w, region, year, me, owner).filter((r) => r.level === 'colony').map((r) => r.power);

describe('即位した年の海の向こう', () => {
  it('ポルトガル1550年・スペイン1600年・オランダ1660年', () => {
    expect(holds('portugal', 1550, 'colony')).toEqual(['azores', 'brazil_ne', 'brazil_s', 'hormuz', 'malabar', 'malacca', 'moluccas', 'mozambique']);
    expect(holds('portugal', 1550, 'post')).toEqual(['ceylon', 'coromandel', 'goldcoast', 'indochina', 'japan', 'kongo', 'maghreb', 'senegal']);
    expect(holds('spain', 1600, 'colony')).toEqual([
      'canary', 'centralam', 'chile', 'cuba', 'florida', 'granada', 'hispaniola', 'laplata', 'mexico', 'peru', 'philippines',
    ]);
    expect(holds('netherlands', 1660, 'colony')).toEqual(['antilles', 'cape', 'ceylon', 'hudson', 'java', 'malacca', 'mascarene', 'moluccas', 'taiwan']);
  });

  it('フランス1700年・イングランド1700年。1600年のイングランドは何も持たない', () => {
    expect(holds('france', 1700, 'colony')).toEqual(['antilles', 'canada', 'guiana', 'hispaniola', 'louisiana']);
    expect(holds('england', 1700, 'colony')).toEqual(['antilles', 'hudson', 'newengland', 'newfoundland', 'virginia']);
    expect(historicHoldings(w, 'england', 1600)).toEqual({});
    expect(historicRoutes(w, 'england', 1600).sort()).toEqual(['antilles', 'canary', 'newfoundland', 'senegal', 'virginia']);
    expect(historicRoutes(w, 'england', 1550)).toEqual(['newfoundland']);
  });
});

describe('ほかの国の動き', () => {
  it('自分の国が奪うはずだった土地は、奪わなければ元の国のもの', () => {
    expect(colony('malacca', 1650, 'netherlands')).toEqual(['portugal']);
    expect(colony('malacca', 1650, 'england')).toEqual(['netherlands']);
    // のちに別の国が来れば、その国のものになる
    expect(colony('malacca', 1800, 'netherlands')).toEqual(['england']);
  });

  it('即位より前に自分の国が取った土地に、前の持ち主は残っていない', () => {
    const at = (region: string, year: number, me: PowerId, start: number): PowerId[] =>
      rivalsAt(w, region, year, me, undefined, start).map((r) => r.power);
    expect(at('hudson', 1700, 'england', 1700)).not.toContain('netherlands');
    expect(at('goldcoast', 1660, 'netherlands', 1650)).toEqual([]);
    expect(at('malacca', 1660, 'netherlands', 1650)).toEqual([]);
    // 取る前に即位したのなら、自分で取るまではそのまま
    expect(at('malacca', 1660, 'netherlands', 1630)).toEqual(['portugal']);
  });

  it('自分の国の行は数えない。商館は並んでいてよい', () => {
    expect(rivalsAt(w, 'mexico', 1600, 'spain')).toEqual([]);
    expect(rivalsAt(w, 'macau', 1750, 'england').map((r) => r.power).sort()).toEqual(['france', 'netherlands', 'portugal']);
  });

  it('自分が奪った土地・奪われた土地は、年表より優先する', () => {
    expect(colony('malacca', 1640, 'netherlands', { since: 1625 })).toEqual([]);
    expect(colony('java', 1650, 'netherlands', { since: 1640, power: 'england' })).toEqual(['england']);
    // その後に年表で新しい国が来れば、年表に戻る
    expect(colony('malacca', 1800, 'netherlands', { since: 1625 })).toEqual(['england']);
    expect(colony('malacca', 1800, 'netherlands', { since: 1700, power: 'france' })).toEqual(['england']);
  });

  it('独立した国には、だれの植民地もない', () => {
    expect(isIndependent(w, 'virginia', 1775)).toBe(false);
    expect(isIndependent(w, 'virginia', 1776)).toBe(true);
    expect(colony('mexico', 1830, 'france')).toEqual([]);
    expect(isIndependent(w, 'cuba', 1850)).toBe(false);
    expect(isIndependent(w, 'java', 1700, { since: 1690, free: true })).toBe(true);
    // 奪わなかった土地も、独立の年が来れば独立する
    expect(colony('hudson', 1770, 'england')).toEqual(['netherlands']);
    expect(colony('hudson', 1780, 'england')).toEqual([]);
  });
});

describe('歴史の流れ', () => {
  it('自国が史実で失った年と、その相手が分かる', () => {
    expect(lossesAt(w, 'portugal', 1641)).toEqual([
      { region: 'kongo', by: 'netherlands' },
      { region: 'malacca', by: 'netherlands' },
    ]);
    expect(lossesAt(w, 'england', 1776).map((x) => x.region)).toEqual(['newengland', 'hudson', 'virginia']);
    expect(lossesAt(w, 'portugal', 1640)).toEqual([]);
    // 自分から引き払った年は数えない
    expect(lossesAt(w, 'england', 1684)).toEqual([]);
  });

  it('ほかの国が植民地を作り始める年が分かる', () => {
    expect(claimsAt(w, 'portugal', 1605)).toEqual([{ region: 'moluccas', by: 'netherlands' }]);
    expect(claimsAt(w, 'netherlands', 1605)).toEqual([]);
  });

  it('海での強さは年とともに変わる', () => {
    expect([1450, 1479, 1600, 1700].map((y) => strengthOf(w, 'spain', y))).toEqual([0, 2, 3, 2]);
    expect(strengthOf(w, 'netherlands', 1650)).toBe(3);
  });

  it('同じ王をいただく年', () => {
    expect([1579, 1580, 1639, 1640].map((y) => inUnion(w, 'spain', 'portugal', y))).toEqual([false, true, true, false]);
    expect(inUnion(w, 'portugal', 'spain', 1600)).toBe(true);
    expect(inUnion(w, 'spain', 'france', 1600)).toBe(false);
  });
});
