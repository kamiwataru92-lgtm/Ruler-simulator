import { capitalAt, capitalLabel } from './place';
import { reignLength } from './stats';
import { reword } from './text';
import type { AccessionRoute, Dynasty, EndingKind, GameState, ParamKey, Params, Period } from './types';

export interface InfoRow {
  label: string;
  value: string;
}

const rewordRows = (d: Dynasty, rows: InfoRow[]): InfoRow[] =>
  rows.map((r) => ({ label: reword(d, r.label), value: reword(d, r.value) }));

const ROUTE_LABELS: Record<AccessionRoute, string> = {
  founder: '建国',
  hereditary: '世襲',
  brother: '兄から継承',
  installed: '擁立',
  usurped: '簒奪',
};

export function heirText(heir: number): string {
  if (heir < 20) return '後継者なし';
  if (heir < 45) return '幼い後継者がいる';
  if (heir < 70) return '後継者がいる';
  return '有力な後継者がいる';
}

export function rulerInfo(s: GameState, d: Dynasty, p: Period): InfoRow[] {
  const rows: InfoRow[] = [{ label: '名前', value: s.regnalName }];
  if (s.eraName) rows.push({ label: '元号', value: s.eraName });
  rows.push(
    { label: '代', value: `第${s.accession.ordinal}代` },
    { label: '即位', value: `${ROUTE_LABELS[s.accession.route]}・${s.accession.age}歳で即位` },
  );
  if (s.flags.includes('regent')) rows.push({ label: '摂政', value: '幼少のため、摂政が政務を執っている' });
  rows.push(
    { label: '在位', value: `${s.reignYear}年目（この時代の平均 ${p.avgReign}年）` },
    { label: '後継者', value: heirText(s.params.heir) },
  );
  return rewordRows(d, rows);
}

// overseas は海の向こうの拠点と収入。何も持たなければ渡さない
export function countryInfo(s: GameState, d: Dynasty, p: Period, overseas?: string): InfoRow[] {
  const c = capitalAt(d, s.year);
  return rewordRows(d, [
    { label: '王朝・時代', value: d.name === p.label ? d.name : `${d.name}・${p.label}` },
    { label: '都', value: c ? capitalLabel(c) : '不明' },
    ...(overseas ? [{ label: '海外', value: overseas }] : []),
    { label: 'この時代の君主', value: `${p.rulerCount}人・平均在位${p.avgReign}年` },
    { label: '暗殺・廃位', value: `暗殺${p.stats.assassinatedPct}%・廃位${p.stats.deposedPct}%` },
    { label: '国の状態', value: stateSummary(s.params) },
  ]);
}

type Level = 0 | 1 | 2 | 3; // 深刻・不安・普通・強い
const levelOf = (v: number): Level => (v < 25 ? 0 : v < 45 ? 1 : v < 75 ? 2 : 3);

// 低い項目の言い方。[連用形, 終止形] を水準ごとに
const LOW: Record<ParamKey, [string, string][]> = {
  treasury: [
    ['国庫は底をつき', '国庫は底をついている'],
    ['国庫は心もとなく', '国庫は心もとない'],
    ['国庫はまずまずで', '国庫はまずまずだ'],
    ['国庫は潤い', '国庫は潤っている'],
  ],
  military: [
    ['軍は崩れかけ', '軍は崩れかけている'],
    ['軍は頼りなく', '軍は頼りない'],
    ['軍はそれなりで', '軍はそれなりだ'],
    ['軍は精強で', '軍は精強だ'],
  ],
  popularity: [
    ['民心は離れ', '民心は離れている'],
    ['民心は揺らぎ', '民心は揺らいでいる'],
    ['民心はおおむね穏やかで', '民心はおおむね穏やかだ'],
    ['民は君主を慕い', '民は君主を慕っている'],
  ],
  court: [
    ['臣下は離反しかけ', '臣下は離反しかけている'],
    ['臣下は不満を抱え', '臣下は不満を抱えている'],
    ['臣下はおおむね従い', '臣下はおおむね従っている'],
    ['臣下は忠実で', '臣下は忠実だ'],
  ],
  health: [
    ['君主の体は限界に近く', '君主の体は限界に近い'],
    ['君主の体調はすぐれず', '君主の体調はすぐれない'],
    ['君主の体はまだもち', '君主の体はまだもっている'],
    ['君主の体は丈夫で', '君主の体は丈夫だ'],
  ],
  heir: [
    ['後継者の当てはなく', '後継者の当てはない'],
    ['後継者は心もとなく', '後継者は心もとない'],
    ['後継者はひとまずおり', '後継者はひとまずいる'],
    ['後継者は頼もしく', '後継者は頼もしい'],
  ],
};

// 最も高い項目の言い方。[主語, 強いときの述語]
const HIGH: Record<ParamKey, [string, string]> = {
  treasury: ['国庫', '潤っている'],
  military: ['軍', '精強だ'],
  popularity: ['民', '君主を慕っている'],
  court: ['臣下', '忠実だ'],
  health: ['体', '丈夫だ'],
  heir: ['後継者', '頼もしい'],
};

const KEYS: ParamKey[] = ['treasury', 'military', 'popularity', 'court', 'health', 'heir'];

// 最も低い2項目で1文、最も高い1項目で1文。同じ値なら KEYS の順
export function stateSummary(params: Params): string {
  const asc = [...KEYS].sort((a, b) => params[a] - params[b]);
  const [lo1, lo2] = asc;
  const hi = asc[asc.length - 1];
  const first = `${LOW[lo1][levelOf(params[lo1])][0]}、${LOW[lo2][levelOf(params[lo2])][1]}。`;
  const [topic, strong] = HIGH[hi];
  const hiLevel = levelOf(params[hi]);
  let second: string;
  if (hiLevel === 3) second = levelOf(params[lo2]) <= 1 ? `${topic}だけは${strong}。` : `${topic}は${strong}。`;
  else if (hiLevel === 2) second = `${topic}はまだ持ちこたえている。`;
  else second = `${topic}がまだましな方だ。`;
  return first + second;
}

const VERB: Record<EndingKind, string> = {
  natural: '崩御した',
  illness: '病に倒れた',
  assassinated: '暗殺された',
  deposed: '廃位された',
  battle: '戦死した',
  fall: '国とともに滅んだ',
  abdicated: '退位した',
};

export function endingHeadline(s: GameState, d: Dynasty): { title: string; sub: string } {
  if (!s.ending) throw new Error('endingHeadline: the reign has not ended');
  return {
    title: `${s.regnalName}は${reword(d, VERB[s.ending.kind])}`,
    sub: reword(d, `在位${reignLength(s)}年・享年${s.ending.age}歳`),
  };
}
