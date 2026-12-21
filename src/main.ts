import './styles.css';
import { h } from './ui';
import { renderHome } from './views/home';
import { renderRegion } from './views/region';
import { renderCategory } from './views/category';
import { renderAbout } from './views/about';
import { errorView, loadingView, notFoundView } from './views/common';

const appEl = document.getElementById('app');
if (!appEl) throw new Error('#app not found');
const app: HTMLElement = appEl;

const DEFAULT_TITLE = '돌봄 선택 노트 — 우리 지역 요양·돌봄, AI 6곳이 같은 곳을 말하나';

type Route =
  | { name: 'home' }
  | { name: 'region'; category: string; slug: string }
  | { name: 'category'; key: string }
  | { name: 'about' }
  | { name: 'notfound' };

// 경로 기반 딥링크(예: /r/services-care-senior/seoul-gangnam)로 들어온 경우
// 해시 라우트(/#/r/...)로 옮겨 새로고침·공유 링크 모두 같은 화면을 연다.
function normalizePathRoute(): void {
  if (location.hash) return;
  const path = location.pathname.replace(/\/index\.html?$/, '');
  if (/^\/(r|c|about)(\/|$)/.test(path)) {
    history.replaceState(null, '', `/#${path}${location.search}`);
  }
}

function parseHash(): Route {
  const raw = location.hash.replace(/^#/, '') || '/';
  const parts = raw.split('?')[0].split('/').filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'r' && parts[1] && parts[2]) return { name: 'region', category: parts[1], slug: parts[2] };
  if (parts[0] === 'c' && parts[1]) return { name: 'category', key: parts[1] };
  if (parts[0] === 'about') return { name: 'about' };
  return { name: 'notfound' };
}

let renderToken = 0;
let firstRender = true;

async function render(): Promise<void> {
  const token = ++renderToken;
  const route = parseHash();
  const target = h('div', { class: 'view' });
  target.appendChild(loadingView());
  app.replaceChildren(target);

  try {
    if (route.name === 'home') await renderHome(target);
    else if (route.name === 'region') await renderRegion(target, route.category, route.slug);
    else if (route.name === 'category') await renderCategory(target, route.key);
    else if (route.name === 'about') await renderAbout(target);
    else target.replaceChildren(notFoundView());
  } catch (error) {
    const message = error instanceof Error ? error.message : '알 수 없는 오류';
    target.replaceChildren(errorView(`네트워크 상태를 확인하고 다시 시도해 주세요. (${message})`, () => void render()));
  }

  if (token !== renderToken) return; // a newer navigation took over
  app.replaceChildren(target);

  // 문서 제목과 포커스: 화면 이동 뒤 제목을 바꾸고 본문으로 포커스를 옮긴다.
  const heading = target.querySelector<HTMLElement>('main h1') ?? target.querySelector<HTMLElement>('.topbar-title');
  const headingText = heading?.textContent?.trim() ?? '';
  document.title = route.name === 'home' || !headingText ? DEFAULT_TITLE : `${headingText} — 돌봄 선택 노트`;
  if (!firstRender) {
    const main = target.querySelector<HTMLElement>('main');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }
  firstRender = false;
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  void render();
});

document.getElementById('skip-link')?.addEventListener('click', () => {
  const main = app.querySelector<HTMLElement>('main');
  if (main) {
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.focus();
    main.scrollIntoView();
  }
});

normalizePathRoute();
void render();
