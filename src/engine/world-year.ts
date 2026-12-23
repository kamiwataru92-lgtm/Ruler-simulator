import { add, clamp, pick, write } from './change';
import type { GameData } from './data';
import { riskMult } from './fate';
import { claimsAt, inUnion, isIndependent, lossesAt, strengthOf, type World } from './history';
import { createRng } from './rng';
import type { GameState, OverseasLevel, Period, PowerId, Rng, WorldRegion, WorldState } from './types';
import {
  addUnrest, applyWorldAction, fleetChance, FLEET_YEAR, isClosed, placeName, powerName, powerOf, regionOf, resistance,
  rivalHolder, rivalsIn, startWorld, worldOf, worldTotals,
} from './world';

// 海の向こうの1年分の動き。乱数は seed と年から作るので、本国の抽選の並びには影響しない

const INDEPENDENCE_YEAR = 1776; // この年から、入植者の多い植民地は独立を求めやすくなる
const RAID = 0.6; // 時代の戦争の起こりやすさのうち、海の向こうで攻められる割合

interface Sea {
  n: GameState;
  data: GameData;
  w: World;
  me: PowerId;
  cur: WorldState;
  rng: Rng;
}

function worldRng(s: GameState): Rng {
  const rng = createRng((Math.imul(s.seed ^ 0x27d4eb2f, 0x9e3779b1) + Math.imul(s.year + 7000, 0x85ebca6b)) >>> 0);
  rng.next();
  return rng;
}

const military = (n: GameState): number => n.params.military / 100;

function gain({ n, data, cur }: Sea, r: WorldRegion, level: OverseasLevel): void {
  const before = worldTotals(n, data).over;
  cur.held[r.id] = { level };
  if (before === 0 && worldTotals(n, data).over > 0) write(n, '海の向こうは、守れる数を超えた。旗は立てたが、番をする兵がいない。');
}

// power に取られたか、power がなければ独立した
function lose({ n, cur }: Sea, r: WorldRegion, power?: PowerId): void {
  const { level } = cur.held[r.id];
  delete cur.held[r.id];
  if (level === 'colony' && !r.shared) cur.owners[r.id] = power ? { since: n.year, power } : { since: n.year, free: true };
}

function explore({ n, data, cur, rng }: Sea, r: WorldRegion, place: string): void {
  const first = n.year < r.known;
  if (rng.next() >= fleetChance(n, data, r, 'explore')) {
    add(n, 'popularity', -2);
    add(n, 'military', -1);
    n.hidden.misrule += 1;
    write(
      n,
      pick(rng, [
        `${place}へ向かった船団は帰らなかった。後援者たちは、次の航海の計画書だけを受け取った。`,
        `${place}へ向かった船団は、嵐に遭って引き返した。船長の日誌は、嵐の三日前から白いままである。`,
      ]),
    );
    return;
  }
  cur.routes.push(r.id);
  add(n, 'treasury', 3);
  n.hidden.deeds.diplomacy += first ? 6 : 3;
  if (!first) {
    write(n, `${r.name}への航路が開いた。持ち帰った海図は国の秘密とされ、翌週には市場で売られていた。`);
    return;
  }
  add(n, 'popularity', 4);
  add(n, 'court', 2);
  write(
    n,
    r.people
      ? `船団が${r.name}に着いた。ヨーロッパの船では初めてである。そこに住む人びとは、自分たちが「発見」されたと聞かされた。`
      : `船団が${r.name}に着いた。誰もいない島だった。名前だけが先に付けられた。`,
  );
}

function trade({ n, data, rng }: Sea, r: WorldRegion): boolean {
  if (rng.next() >= fleetChance(n, data, r, 'post')) {
    n.hidden.misrule += 1;
    write(n, `${r.name}では商館を断られた。贈り物の鏡と帽子は、向こうの倉庫にも山ほどあった。`);
    return false;
  }
  n.hidden.deeds.diplomacy += 4;
  write(n, `${r.name}に商館を置いた。${r.goods}の最初の荷が届いた。秤の針は、こちらの得になる方へ少しだけ傾いている。`);
  return true;
}

function conquered({ n, cur, rng }: Sea, r: WorldRegion, from?: string): void {
  if (from) {
    cur.owners[r.id] = { since: n.year };
    add(n, 'treasury', r.wealth * 3);
    n.hidden.deeds.martial += 12;
    n.hidden.tyranny += 2;
    addUnrest(cur, 5);
    write(n, `${from}から${r.name}を奪った。住民は、来月から別の国に税を払うと知らされた。`);
  } else if (!r.people) {
    n.hidden.deeds.building += 5;
    write(n, `${r.name}に入植した。最初の船で着いたのは、農夫と山羊、それに本国に居場所のない人びとだった。`);
  } else {
    add(n, 'treasury', r.wealth * 5); // 奪った財宝
    n.hidden.deeds.martial += 4 + 3 * r.native;
    n.hidden.tyranny += 5 * r.native;
    cur.victims += r.native * (r.epidemic ? 4 : 2);
    addUnrest(cur, 4 * r.native);
    write(
      n,
      r.epidemic
        ? `${r.people}は敗れ、${r.name}は植民地になった。戦のあとに船が持ち込んだ病が広がり、多くの村から人の声が消えた。`
        : pick(rng, [
            `${r.people}は敗れ、${r.name}は植民地になった。この戦の記録は、勝った側のものだけが本国に届いた。`,
            `${r.people}は敗れ、${r.name}は植民地になった。土地の台帳が作られ、元の持ち主の欄は設けられなかった。`,
          ]),
    );
  }
  add(n, 'popularity', 3);
  add(n, 'court', 3);
}

function advanceFleet(c: Sea): void {
  const { n, data, w, me, cur, rng } = c;
  const f = cur.fleet;
  if (!f) return;
  const r = regionOf(w, f.target);
  const place = placeName(n, cur, r);
  if (f.goal === 'explore') {
    delete cur.fleet;
    explore(c, r, place);
    return;
  }

  // 船が着くまでに、向こうの事情が変わっていたとき
  const rival = rivalHolder(n, data, r);
  let turned: string | undefined;
  if (f.goal === 'attack') {
    if (!rival) turned = `${r.name}は、もう攻める相手のものではなかった。`;
    else if (inUnion(w, me, rival, n.year)) turned = `${powerName(w, rival, n.year)}とは、同じ王をいただくことになった。`;
  } else if (rival) {
    turned = `${r.name}には、先に${powerName(w, rival, n.year)}の旗が立っていた。`;
  } else if (isClosed(n, r, me)) {
    turned = `${r.name}は、国を閉ざしていた。`;
  } else if (f.goal === 'colony' && isIndependent(w, r.id, n.year, cur.owners[r.id])) {
    turned = `${r.name}は、もう独立した国になっていた。`;
  }
  if (turned) {
    delete cur.fleet;
    add(n, 'treasury', 4); // 使わなかった荷を売り戻す
    write(n, `${turned}船団は、荷を積んだまま引き返した。`);
    return;
  }

  if (f.goal === 'post') {
    delete cur.fleet;
    if (trade(c, r)) gain(c, r, 'post');
    return;
  }

  const empty = f.goal === 'colony' && !r.people;
  if (!empty) {
    if (n.params.treasury < FLEET_YEAR.treasury) {
      delete cur.fleet;
      add(n, 'court', -4);
      n.hidden.misrule += 4;
      write(n, `国庫が尽き、${r.name}への船団は引き返した。船乗りの給金は、次の君主の代に払われる予定である。`);
      return;
    }
    add(n, 'treasury', -FLEET_YEAR.treasury);
    add(n, 'military', -FLEET_YEAR.military);
  }
  if (rng.next() < fleetChance(n, data, r, f.goal)) {
    f.wins += 1;
    const left = resistance(n, data, r, f.goal) - f.wins;
    if (left > 0) {
      write(
        n,
        pick(rng, [
          `${r.name}で勝った。あと${left}勝で片がつくと、隊長は書き送ってきた。残っている兵の数は書かれていない。`,
          `${r.name}で砦を一つ落とした。残る要所はあと${left}つ。相手も、同じ数を数えている。`,
        ]),
      );
      return;
    }
    delete cur.fleet;
    conquered(c, r, f.goal === 'attack' ? powerName(w, rival!, n.year) : undefined);
    gain(c, r, 'colony');
    return;
  }
  f.losses += 1;
  add(n, 'military', -4);
  add(n, 'popularity', -2);
  n.hidden.misrule += 2;
  if (f.losses >= FLEET_YEAR.maxLosses) {
    delete cur.fleet;
    add(n, 'court', -5);
    n.hidden.misrule += 6;
    write(n, `${r.name}へ向かった船団は壊滅した。帰ってきたのは一隻だけで、船長は報告書を三通りに書き直した。`);
    return;
  }
  write(
    n,
    empty
      ? `${r.name}への入植は失敗した。種は芽を出さず、山羊だけが増えた。`
      : pick(rng, [
          `${r.name}で敗れた。敗因は熱病と雨季、それに地図の間違いだと報告された。`,
          `${r.name}で退けられた。相手は、こちらが上陸する日を前から知っていた。`,
        ]),
  );
}

function advanceTroubles(c: Sea): void {
  const { n, data, w, cur, rng } = c;
  const { over } = worldTotals(n, data);
  for (const id of Object.keys(cur.held)) {
    const h = cur.held[id];
    const t = h.trouble;
    if (!t) continue;
    const r = regionOf(w, id);
    const age = n.reignYear - t.since;
    if (t.kind === 'siege') {
      const by = powerName(w, t.by!, n.year);
      const hold = clamp(0.25 + 0.5 * military(n) + (2 - t.strength) * 0.12 - 0.04 * (r.far - 1) - 0.03 * over, 0.05, 0.85);
      if (rng.next() < hold) {
        delete h.trouble;
        n.hidden.deeds.martial += 4;
        write(n, `${r.name}は、${by}の攻撃をしのぎきった。総督は勲章を求め、兵たちは給金を求めた。`);
      } else if (age >= 2) {
        lose(c, r, t.by);
        add(n, 'popularity', -2);
        add(n, 'court', -3);
        n.hidden.misrule += 3;
        write(n, `${r.name}が${by}の手に落ちた。本国の地図が描き直されるまでに、二か月かかった。`);
      } else {
        add(n, 'treasury', -1);
      }
      continue;
    }
    const guard = clamp(0.1 + 0.35 * military(n) + (2 - t.strength) * 0.08, 0.05, 0.6);
    if (rng.next() < guard) {
      delete h.trouble;
      cur.victims += 1;
      write(n, `${r.name}の反乱は、現地の兵が鎮めた。鎮めた側も鎮められた側も、同じ土地の出身だった。`);
    } else if (h.level === 'post' ? rng.next() < 0.5 : age >= 2 && rng.next() < 0.35) {
      lose(c, r);
      n.hidden.misrule += 3;
      if (h.level === 'post') {
        write(n, `${r.name}の商館は焼かれ、商人たちは船で逃げ帰った。帳簿だけは持ち出していた。`);
      } else {
        add(n, 'popularity', -2);
        add(n, 'court', -3);
        write(n, `${r.name}が独立した。新しい国の最初の祝日は、総督が船に乗った日に決まった。`);
      }
    } else {
      add(n, 'treasury', -1);
    }
  }
}

// 国を閉ざした地域からは、許された国のほかは追い出される
function closePorts({ n, w, me, cur }: Sea): void {
  for (const id of Object.keys(cur.held)) {
    const r = regionOf(w, id);
    if (!isClosed(n, r, me)) continue;
    delete cur.held[id];
    write(n, `${r.name}が国を閉ざした。商館は取り壊され、商人たちは最後の船に乗せられた。`);
  }
}

// 史実で失った年・ほかの国が来た年に、強い反乱や攻撃が始まる
function startHistory(c: Sea): void {
  const { n, w, me, cur } = c;
  const claims = claimsAt(w, me, n.year).filter((x) => cur.held[x.region]?.level === 'colony');
  for (const { region, by } of [...lossesAt(w, me, n.year), ...claims]) {
    const h = cur.held[region];
    if (!h) continue;
    const r = regionOf(w, region);
    const local = by === 'native' || by === 'independence';
    // 植民地を持っているかぎり、年表でこの年に来る国は持ち主にならない
    if (!local && h.level === 'colony' && !r.shared) cur.owners[region] = { since: n.year };
    if (h.trouble) continue;
    if (local) {
      if (h.self) continue;
      h.trouble = { kind: 'revolt', since: n.reignYear, strength: by === 'independence' ? 4 : Math.min(4, r.native + 1) };
      write(
        n,
        by === 'independence'
          ? `${r.name}が独立を宣言した。宣言の文章は立派で、本国の学者まで書き写している。`
          : `${r.name}の${h.level === 'post' ? '商館' : '砦'}が、現地の軍に囲まれた。商人たちは、贈り物の残りを数えている。`,
      );
      continue;
    }
    if (inUnion(w, me, by, n.year)) continue;
    h.trouble = { kind: 'siege', since: n.reignYear, strength: Math.min(4, strengthOf(w, by, n.year) + 1), by };
    write(n, `${powerName(w, by, n.year)}が、${r.name}を奪うために大船団を送ってきた。こちらの砦の壁は、報告書の上でだけ厚くなっていた。`);
  }
}

function startRaid({ n, data, w, me, cur, rng }: Sea, p: Period): void {
  const targets = Object.keys(cur.held).filter((id) => !cur.held[id].trouble);
  const chance = clamp(p.annual.war * riskMult(n, 'war') * RAID * (1 + 0.25 * worldTotals(n, data).over), 0, 0.5);
  if (rng.next() >= chance || targets.length === 0) return;
  const strength = (x: PowerId): number => strengthOf(w, x, n.year);
  const rivals = (Object.keys(w.history.powers) as PowerId[]).filter((x) => x !== me && strength(x) > 0 && !inUnion(w, me, x, n.year));
  if (rivals.length === 0) return;
  const by = rng.pickWeighted(rivals, strength);
  // その国の拠点が近くにある地域ほど狙われる
  const near = (id: string): boolean =>
    [id, ...regionOf(w, id).links].some((l) => l !== 'home' && rivalsIn(n, data, l).some((x) => x.power === by));
  const id = rng.pickWeighted(targets, (t) => (near(t) ? 4 : 1));
  cur.held[id].trouble = { kind: 'siege', since: n.reignYear, strength: strength(by), by };
  write(n, `${powerName(w, by, n.year)}の船団が${regionOf(w, id).name}を囲んだ。助けを求める手紙は、三通りの船で送り出された。`);
}

function startRevolt({ n, w, cur, rng }: Sea): void {
  const restless = (r: WorldRegion): boolean => r.settler === true && n.year >= INDEPENDENCE_YEAR;
  const targets = Object.keys(cur.held)
    .filter((id) => cur.held[id].level === 'colony' && !cur.held[id].self && !cur.held[id].trouble)
    .map((id) => regionOf(w, id))
    .filter((r) => r.people);
  const chance = (0.02 + (0.25 * cur.unrest) / 100) * clamp(targets.length / 5, 0.3, 1.5) * (targets.some(restless) ? 1.5 : 1);
  if (rng.next() >= chance || targets.length === 0) return;
  const r = rng.pickWeighted(targets, (x) => x.native * (restless(x) ? 3 : 1));
  cur.held[r.id].trouble = { kind: 'revolt', since: n.reignYear, strength: restless(r) ? 3 : r.native };
  write(
    n,
    restless(r)
      ? `${r.name}の入植者たちが、代表のいない議会で決めた税は払わないと言い出した。積み荷の茶が、海に捨てられた。`
      : cur.rule === 'squeeze'
        ? `${r.name}で反乱が起きた。しぼり取られる側の我慢には、帳簿に載らない限りがあった。`
        : `${r.name}で反乱が起きた。総督は原因を「不明」と報告し、税の台帳を添えた。`,
  );
}

const UNREST: Record<WorldState['rule'], number> = { squeeze: 5, normal: -1, loose: -4 };

function settle({ n, data, cur }: Sea): void {
  const t = worldTotals(n, data);
  add(n, 'treasury', t.income);
  addUnrest(cur, UNREST[cur.rule] + Math.min(8, 2 * Math.ceil(t.over)) + (n.params.treasury === 0 ? 3 : 0));
  if (t.over > 3) add(n, 'popularity', -1);
  if (cur.rule === 'squeeze') {
    const ruled = Object.values(cur.held).filter((h) => h.level === 'colony' && !h.self).length;
    n.hidden.tyranny += 0.25 * ruled;
    cur.victims += 0.25 * ruled;
  }
}

// 1年分の動き。advanceYear で領土の後に、君主が生きているときだけ呼ぶ。n を書き換える
export function advanceWorld(n: GameState, data: GameData, p: Period): void {
  const me = powerOf(n, data);
  const start = worldOf(n, data);
  if (!me || !start) return;
  const w = data.world!;
  const { auto } = w.history.powers[me];
  if (!n.world && n.accession.year < auto && n.year === auto) {
    write(n, '遠い海の話が、宮廷でも語られるようになった。世界地図が開いた。');
  }
  const cur = structuredClone(start);
  n.world = cur;
  const c: Sea = { n, data, w, me, cur, rng: worldRng(n) };
  advanceFleet(c);
  closePorts(c);
  advanceTroubles(c);
  startHistory(c);
  startRaid(c, p);
  startRevolt(c);
  settle(c);
}

export function hasNewTrouble(prev: GameState, cur: GameState): boolean {
  return Object.entries(cur.world?.held ?? {}).some(([id, h]) => h.trouble && h.trouble.since !== prev.world?.held[id]?.trouble?.since);
}

// おまかせ：国庫と軍に余裕があれば、反乱か攻撃を受けている地域の1つに兵を送る
export function autoGovern(s: GameState, data: GameData): GameState {
  const held = s.world?.held ?? {};
  const id = Object.keys(held).find((x) => held[x].trouble);
  if (!id || s.ending || s.params.treasury < 20 || s.params.military < 25) return s;
  return applyWorldAction(s, data, id, held[id].trouble!.kind === 'siege' ? 'relief' : 'suppress');
}

export interface WorldSummary {
  start: { colonies: number; posts: number };
  end: { colonies: number; posts: number };
  gained: string[];
  lost: string[];
  victims: 0 | 1 | 2 | 3; // 現地の犠牲の大きさ
}

export function worldSummary(s: GameState, data: GameData): WorldSummary | undefined {
  const end = worldOf(s, data)?.held;
  if (!end) return undefined;
  const start = startWorld(s, data)?.held ?? {};
  const count = (held: WorldState['held']) => {
    const colonies = Object.values(held).filter((h) => h.level === 'colony').length;
    return { colonies, posts: Object.keys(held).length - colonies };
  };
  const names = (ok: (id: string) => boolean): string[] =>
    data.world!.map.regions.filter((r) => ok(r.id)).map((r) => ((end[r.id] ?? start[r.id]).level === 'post' ? `${r.name}（商館）` : r.name));
  const v = s.world?.victims ?? 0;
  return {
    start: count(start),
    end: count(end),
    gained: names((id) => end[id] !== undefined && (!start[id] || (start[id].level === 'post' && end[id].level === 'colony'))),
    lost: names((id) => start[id] !== undefined && !end[id]),
    victims: v < 1 ? 0 : v < 10 ? 1 : v < 30 ? 2 : 3,
  };
}
