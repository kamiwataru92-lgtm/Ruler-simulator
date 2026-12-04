import crownData from './crowns.json';

// アイコンの冠（ドット絵 16×16）。種類を増やすときは crowns.json に足す
export interface Crown {
  id: string;
  label: string;
  bg: string;
  palette: Record<string, string>;
  grid: string[];
}

export const CROWNS: Crown[] = crownData as unknown as Crown[];
const DEFAULT_ID = 'crown';
const KEY = 'king-sim:icon';

export function crownSvg(id: string): string {
  const c = CROWNS.find((x) => x.id === id) ?? CROWNS[0];
  const rects: string[] = [];
  c.grid.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = c.palette[ch];
      if (color) rects.push(`<rect x="${x + 2}" y="${y + 2}" width="1" height="1" fill="${color}"/>`);
    });
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" shape-rendering="crispEdges">` +
    `<rect width="20" height="20" rx="3" fill="${c.bg}"/>${rects.join('')}</svg>`
  );
}

export function loadIconChoice(): string {
  try {
    const v = localStorage.getItem(KEY);
    return v && CROWNS.some((c) => c.id === v) ? v : DEFAULT_ID;
  } catch {
    return DEFAULT_ID;
  }
}

export function saveIconChoice(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // 保存できなくてもアイコンの切り替えはできる
  }
}

function setLink(rel: string, href: string, type?: string): void {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  if (type) link.type = type;
  link.href = href;
}

// タブのアイコンを替える。ホーム画面用（iPhone）は PNG が必要なので、描けるときだけ canvas で作る
export function applyIcon(id: string): void {
  const svg = crownSvg(id);
  setLink('icon', `data:image/svg+xml,${encodeURIComponent(svg)}`, 'image/svg+xml');
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = 180;
      canvas.height = 180;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, 180, 180);
      setLink('apple-touch-icon', canvas.toDataURL('image/png'));
    };
    img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  } catch {
    // canvas が使えない環境では、タブのアイコンだけ替える
  }
}
