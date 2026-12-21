// Small DOM + formatting helpers shared by every view.

type Child = Node | string | number | null | undefined | false;

export interface ElProps {
  class?: string;
  text?: string;
  html?: string;
  dataset?: Record<string, string>;
  [key: string]: unknown;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: ElProps | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = String(value);
      else if (key === 'text') el.textContent = String(value);
      else if (key === 'html') el.innerHTML = String(value);
      else if (key === 'dataset') Object.assign(el.dataset, value as Record<string, string>);
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value as EventListener);
      else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function svgIcon(path: string, size = 18): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  svg.appendChild(p);
  return svg;
}

export const ICON_BACK = 'M15 18l-6-6 6-6';
export const ICON_COPY = 'M9 9h10v10H9zM5 15V5h10';
export const ICON_PRINT = 'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z';
export const ICON_CHECK = 'M20 6L9 17l-5-5';

/** Short labels for the six regional panel surfaces. Full official names stay in `title`. */
const MODEL_SHORT: Record<string, string> = {
  'openai/gpt-6-luna': 'GPT-6 Luna',
  'anthropic/claude-haiku-5.5': 'Claude Haiku',
  'google/gemini-3.5-flash-lite': 'Gemini 3.5',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
  'serpapi/naver-ai-mode': '네이버 AI탭',
};

export function modelShort(id: string, name: string): string {
  return MODEL_SHORT[id] ?? name;
}

export const CITATION_TYPE_KO: Record<string, string> = {
  portal: '포털·블로그',
  social: '영상·소셜',
  community: '커뮤니티',
  directory: '목록·예약',
  shopping: '쇼핑',
  media: '언론',
  reference: '참고자료',
  public: '공공기관',
  other: '일반 사이트',
};

export const INTENT_KO: Record<string, string> = {
  best: '추천',
  compare: '비교',
  choose: '선택',
  transactional: '가격·예약',
};

export function fmtPct(rate: number | null): string {
  if (rate === null) return '–';
  return `${Math.round(rate * 100)}%`;
}

export function fmtRank(rank: number | null): string {
  return rank === null ? '–' : `${rank}위`;
}

export function fmtNum(n: number | null): string {
  return n === null ? '–' : String(n);
}

export function deltaLabel(delta: number | null): string {
  if (delta === null) return '비교 자료 없음';
  if (delta > 0) return `+${delta}곳`;
  if (delta < 0) return `${delta}곳`;
  return '변동 없음';
}

export function weekRangeText(weekStart: string, weekEnd: string): string {
  const e = weekEnd.slice(5).replace('-', '.');
  const s = weekStart.slice(5).replace('-', '.');
  return `${s} ~ ${e}`;
}

export function hostOf(url: string | null): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Today's date in KST as YYYY-MM-DD. */
export function todayKst(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function isStale(weekEnd: string): boolean {
  return todayKst() > weekEnd;
}

export function toast(message: string): void {
  const node = h('div', { class: 'toast', role: 'status', text: message });
  document.body.appendChild(node);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => node.remove(), 250);
  }, 2400);
}
