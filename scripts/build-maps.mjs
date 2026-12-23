// 地図データ src/data/maps/*.json を作り直す。
//   npm i --no-save world-atlas topojson-client && node scripts/build-maps.mjs
// 海岸線は Natural Earth（パブリックドメイン、world-atlas の land-50m）
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { MAPS } from './map-sources.mjs';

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
const merc = (l) => (Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) * 180) / Math.PI;
const inv = (m) => ((Math.atan(Math.exp((m * Math.PI) / 180)) * 2 - Math.PI / 2) * 180) / Math.PI;

const W = 112;
for (const [id, m] of Object.entries(MAPS)) {
  const [l0, l1, b0, b1] = m.box;
  const sc = (l1 - l0) / W;
  const H = Math.round((merc(b1) - merc(b0)) / sc);
  const near = polys.filter((p) => {
    const xs = p[0].map((c) => c[0]);
    const ys = p[0].map((c) => c[1]);
    const lo = (a) => a.reduce((x, y) => Math.min(x, y));
    const hi = (a) => a.reduce((x, y) => Math.max(x, y));
    return lo(xs) < l1 && hi(xs) > l0 && lo(ys) < b1 && hi(ys) > b0;
  });
  const isLand = (x, y) => near.some((p) => inRing(p[0], x, y) && !p.slice(1).some((h) => inRing(h, x, y)));
  const ids = Object.keys(m.provinces);
  const ch = (i) => String.fromCharCode(97 + i);
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const lon = l0 + (x + 0.5) * sc;
      const lat = inv(merc(b1) - (y + 0.5) * sc);
      if (!isLand(lon, lat)) {
        row += '~';
        continue;
      }
      let best = -1;
      let bd = m.max ** 2;
      ids.forEach((pid, i) => {
        for (const [plon, plat] of m.provinces[pid].slice(2)) {
          const d = ((lon - plon) * Math.cos((lat * Math.PI) / 180)) ** 2 + (lat - plat) ** 2;
          if (d < bd) [bd, best] = [d, i];
        }
      });
      row += best < 0 ? '.' : ch(best);
    }
    rows.push(row);
  }
  const adj = new Map(ids.map((p) => [p, new Set()]));
  const link = (a, b) => {
    adj.get(a).add(b);
    adj.get(b).add(a);
  };
  const at = (x, y) => (rows[y]?.[x] >= 'a' ? ids[rows[y].charCodeAt(x) - 97] : undefined);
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
  const missing = provinces.filter((p) => !rows.some((r) => r.includes(p.ch)));
  if (missing.length) throw new Error(`${id}: no cells for ${missing.map((p) => p.id)}`);
  writeFileSync(
    new URL(`../src/data/maps/${id}.json`, import.meta.url),
    `${JSON.stringify({ id, name: m.name, width: W, height: H, scale: m.scale, rows, provinces }, null, 1)}\n`,
  );
  console.log(id, W, H, provinces.map((p) => `${p.name}:${p.adj.length}`).join(' '));
}
