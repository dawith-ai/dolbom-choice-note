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

type Route =
  | { name: 'home' }
  | { name: 'region'; category: string; slug: string }
  | { name: 'category'; key: string }
  | { name: 'about' }
  | { name: 'notfound' };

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
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  void render();
});

void render();
