// 地図データ src/data/maps/*.json と src/data/world/map.json を作り直す。
//   npm i --no-save world-atlas topojson-client && node scripts/build-maps.mjs
// 海岸線は Natural Earth（パブリックドメイン、world-atlas の land-50m）
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { MAPS } from './map-sources.mjs';
import { WORLD } from './world-source.mjs';

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/land-50m.json'), 'utf8'));
const polys = feature(topo, 'land').features.flatMap((f) =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
);
const inRing = (r, x, y) => {
  let k = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i];
    const [c, d] = r[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) k = !k;
  }
  return k;
};
const landIn = (l0, l1, b0, b1) => {
  const near = polys
    .map((p) => {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, y] of p[0]) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      return { p, x0, x1, y0, y1 };
    })
    .filter((b) => b.x0 < l1 && b.x1 > l0 && b.y0 < b1 && b.y1 > b0);
  return (x, y) =>
    near.some(
      (b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && inRing(b.p[0], x, y) && !b.p.slice(1).some((h) => inRing(h, x, y)),
    );
};
// 州・地域の文字。27番目からは大文字
const ch = (i) => String.fromCharCode(i < 26 ? 97 + i : 65 + i - 26);
const indexOf = (c) => (c >= 'a' ? c.charCodeAt(0) - 97 : c >= 'A' && c <= 'Z' ? c.charCodeAt(0) - 65 + 26 : -1);

// マスごとに、陸なら max 度以内でいちばん近い中心点の番号の文字を置く。areas: { at: 中心点たち, max, clip? }[]
function paint(W, H, lonAt, latAt, isLand, areas, isBlank = () => false) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const lon = lonAt(x + 0.5);
      const lat = latAt(y + 0.5);
      if (!isLand(lon, lat)) {
        row += '~';
        continue;
      }
      if (isBlank(lon, lat)) {
        row += '.';
        continue;
      }
      let best = -1;
      let bd = Infinity;
      areas.forEach(({ at, max, clip }, i) => {
        if (clip && !clip.some(([w, e, s, n]) => lon >= w && lon < e && lat >= s && lat < n)) return;
        for (const [plon, plat] of at) {
          const d = ((lon - plon) * Math.cos((lat * Math.PI) / 180)) ** 2 + (lat - plat) ** 2;
          if (d < bd && d < max ** 2) [bd, best] = [d, i];
        }
      });
      row += best < 0 ? '.' : ch(best);
    }
    rows.push(row);
  }
  return rows;
}
const checkCells = (id, items, rows) => {
  const missing = items.filter((p) => !rows.some((r) => r.includes(p.ch)));
  if (missing.length) throw new Error(`${id}: no cells for ${missing.map((p) => p.id)}`);
};

// ---- 地域の地図（メルカトル図法） ----
const merc = (l) => (Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) * 180) / Math.PI;
const inv = (m) => ((Math.atan(Math.exp((m * Math.PI) / 180)) * 2 - Math.PI / 2) * 180) / Math.PI;

const W = 112;
for (const [id, m] of Object.entries(MAPS)) {
  const [l0, l1, b0, b1] = m.box;
  const sc = (l1 - l0) / W;
  const H = Math.round((merc(b1) - merc(b0)) / sc);
  const ids = Object.keys(m.provinces);
  const land = landIn(l0, l1, b0, b1);
  const inBox = (boxes, x, y) => (boxes ?? []).some(([w, e, s, n]) => x >= w && x < e && y >= s && y < n);
  const rows = paint(
    W, H, (x) => l0 + x * sc, (y) => inv(merc(b1) - y * sc), (x, y) => land(x, y) && !inBox(m.water, x, y),
    ids.map((p) => ({ at: m.provinces[p].slice(2), max: m.maxes?.[p] ?? m.max })), (x, y) => inBox(m.blank, x, y),
  );
  const adj = new Map(ids.map((p) => [p, new Set()]));
  const link = (a, b) => {
    adj.get(a).add(b);
    adj.get(b).add(a);
  };
  const at = (x, y) => ids[indexOf(rows[y]?.[x] ?? '~')];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = at(x, y);
      for (const b of [at(x + 1, y), at(x, y + 1)]) if (a && b && a !== b) link(a, b);
    }
  for (const [a, b] of m.sea) link(a, b);
  const provinces = ids.map((pid, i) => {
    const [name, defense, [lon, lat]] = m.provinces[pid];
    const [label, llon, llat] = m.labels?.[pid] ?? [name, lon, lat];
    const px = (l) => Math.round((l - l0) / sc);
    const py = (l) => Math.round((merc(b1) - merc(l)) / sc);
    return {
      id: pid, ch: ch(i), name, defense,
      x: px(lon), y: py(lat), label: { text: label, x: px(llon), y: py(llat) },
      adj: [...adj.get(pid)].sort(),
    };
  });
  checkCells(id, provinces, rows);
  writeFileSync(
    new URL(`../src/data/maps/${id}.json`, import.meta.url),
    `${JSON.stringify({ id, name: m.name, width: W, height: H, scale: m.scale, rows, provinces }, null, 1)}\n`,
  );
  console.log(id, W, H, provinces.map((p) => `${p.name}:${p.adj.length}`).join(' '));
}

// ---- 世界地図（区間ごとに広さを変えた、おおまかな図法） ----
{
  // 度 ⇔ 広さ。spans は [端の度数, 1度あたりの広さ]
  const axis = ({ from, spans }) => {
    const seg = [];
    let deg = from;
    let pos = 0;
    for (const [end, k] of spans) {
      const len = Math.abs(end - deg) * k;
      seg.push({ deg, end, pos, len });
      deg = end;
      pos += len;
    }
    const pick = (f) => seg.find(f) ?? seg[seg.length - 1];
    return {
      total: pos,
      toPos: (d) => {
        const s = pick((x) => (d - x.deg) * (d - x.end) <= 0);
        return s.pos + ((d - s.deg) / (s.end - s.deg)) * s.len;
      },
      toDeg: (p) => {
        const s = pick((x) => p <= x.pos + x.len);
        return s.deg + ((p - s.pos) / s.len) * (s.end - s.deg);
      },
    };
  };
  const lon = axis(WORLD.lon);
  const lat = axis(WORLD.lat);
  const k = WORLD.width / lon.total;
  const height = Math.round(lat.total * k);
  const px = (l) => Math.round(lon.toPos(l) * k);
  const py = (l) => Math.round(lat.toPos(l) * k);
  const ids = Object.keys(WORLD.regions);
  const rows = paint(
    WORLD.width, height, (x) => lon.toDeg(x / k), (y) => lat.toDeg(y / k), landIn(-180, 180, -60, 80),
    ids.map((r) => ({ at: [], max: WORLD.max, ...WORLD.regions[r] })),
  ).map((r) => [...r]);
  // 小さな島は 2×2 の点で描く
  ids.forEach((r, i) => {
    for (const [a, b] of WORLD.regions[r].dots ?? [])
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const [x, y] = [px(a) + dx - 1, py(b) + dy - 1];
        if (rows[y]?.[x] === '~' || rows[y]?.[x] === '.') rows[y][x] = ch(i);
      }
  });
  const links = new Map(ids.map((r) => [r, new Set()]));
  for (const r of ids)
    for (const to of WORLD.regions[r].links) {
      if (to !== 'home' && !links.has(to)) throw new Error(`world: unknown link ${r} -> ${to}`);
      links.get(r).add(to);
      if (to !== 'home') links.get(to).add(r);
    }
  const regions = ids.map((id, i) => {
    const { name, label, at = [], dots = [], links: _links, max: _max, clip: _clip, ...rest } = WORLD.regions[id];
    const [x, y] = (at[0] ?? dots[0]) && [px((at[0] ?? dots[0])[0]), py((at[0] ?? dots[0])[1])];
    return { id, ch: ch(i), name, label: { text: label[0], x: px(label[1]), y: py(label[2]) }, x, y, links: [...links.get(id)].sort(), ...rest };
  });
  const lines = rows.map((r) => r.join(''));
  checkCells('world', regions, lines);
  const homes = Object.fromEntries(Object.entries(WORLD.homes).map(([p, [a, b]]) => [p, { x: px(a), y: py(b) }]));
  const out = { width: WORLD.width, height, rows: lines, homes, regions };
  writeFileSync(new URL('../src/data/world/map.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
  console.log('world', WORLD.width, height, regions.map((r) => `${r.name}:${lines.join('').split(r.ch).length - 1}`).join(' '));
}
