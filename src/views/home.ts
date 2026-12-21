import { loadMeta } from '../data';
import type { CategoryIndex, RegionSlim } from '../types';
import { h, weekRangeText } from '../ui';
import { brandMark, siteFooter, staleBanner } from './common';
import { guideForQuery, normalizeQuery } from '../regionGuide';
import { guidePanel } from './guide';

const SIDO_ORDER = [
  '서울특별시', '부산광역시', '대구광역시', '인천광역시', '광주광역시', '대전광역시', '울산광역시', '세종특별자치시',
  '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전라남도', '경상북도', '경상남도', '제주특별자치도',
];

let lastCategoryKey: string | null = null;

const REGION_ALIASES: Record<string, string[]> = {
  'gg-ilsan': ['일산', '일산동구', '일산서구'],
  'gg-bundang': ['분당', '판교'],
  'gg-dongtan': ['동탄'],
  'incheon-songdo': ['송도'],
  'daejeon-dunsan': ['둔산'],
  'incheon-bupyeong': ['부평'],
  'busan-haeundae': ['해운대'],
  'seoul-yeongdeungpo': ['여의도'],
};

function haystack(region: RegionSlim): string {
  const stripped = region.fullName.replace(/(특별시|광역시|특별자치시|특별자치도|시|군|구|도)/g, ' ');
  const raw = [
    region.fullName,
    region.sidoName,
    region.name,
    region.topName ?? '',
    region.slug.replace(/-/g, ' '),
    stripped,
    ...(REGION_ALIASES[region.slug] ?? []),
  ].join(' ');
  return normalizeQuery(raw);
}

function matchesQuery(region: RegionSlim, query: string): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  const hay = haystack(region);
  if (hay.includes(q)) return true;
  const tokens = query.trim().toLowerCase().split(/\s+/).map((t) => normalizeQuery(t)).filter(Boolean);
  return tokens.length > 1 && tokens.every((t) => hay.includes(t));
}

export async function renderHome(root: HTMLElement): Promise<void> {
  const meta = await loadMeta();
  let activeKey = meta.categories.find((c) => c.key === lastCategoryKey)?.key ?? meta.categories[0]?.key ?? '';
  let query = '';
  let pendingFocus: string | null = null;

  function category(): CategoryIndex {
    return meta.categories.find((c) => c.key === activeKey) ?? meta.categories[0];
  }

  function regionChip(region: RegionSlim): HTMLElement {
    const sub = region.topName
      ? `${region.topName}${region.topAiCount !== null ? ` · AI ${region.topAiCount}/6` : ''}`
      : '후보 없음';
    return h(
      'a',
      {
        class: 'region-chip',
        href: `#/r/${encodeURIComponent(activeKey)}/${encodeURIComponent(region.slug)}`,
      },
      h('span', { class: 'region-chip-top' }, h('span', { class: 'region-chip-name', text: region.name })),
      h('span', { class: 'region-chip-sub', text: sub }),
    );
  }

  function regionGroupsHtml(filtered: RegionSlim[]): HTMLElement {
    const groups = new Map<string, RegionSlim[]>();
    for (const region of filtered) {
      if (!groups.has(region.sidoName)) groups.set(region.sidoName, []);
      groups.get(region.sidoName)!.push(region);
    }
    const names = [...groups.keys()].sort((a, b) => {
      const ia = SIDO_ORDER.indexOf(a);
      const ib = SIDO_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b, 'ko');
    });
    return h(
      'div',
      { class: 'region-groups' },
      ...names.map((sido) =>
        h(
          'div',
          { class: 'region-group' },
          h('h3', { class: 'region-sido', text: sido }),
          h('div', { class: 'region-chips' }, ...groups.get(sido)!.map(regionChip)),
        ),
      ),
    );
  }

  function moversSection(): HTMLElement | null {
    if (!meta.movers.length) return null;
    const titleOf = (key: string) => meta.categories.find((c) => c.key === key)?.shortName ?? key;
    return h(
      'section',
      { class: 'card movers-card' },
      h('div', { class: 'section-head' }, h('h2', { text: '이번 주 가장 많이 오른 후보' }), h('span', { class: 'pill', text: '지난주 대비' })),
      h(
        'ul',
        { class: 'mover-list' },
        ...meta.movers.map((m) =>
          h(
            'li',
            null,
            h(
              'a',
              { class: 'mover-row', href: `#/r/${encodeURIComponent(m.category)}/${encodeURIComponent(m.regionSlug)}` },
              h('span', { class: 'mover-delta', text: `+${m.deltaAiCount}` }),
              h(
                'span',
                { class: 'mover-text' },
                h('strong', { text: m.name }),
                h('small', { text: `${m.regionName} · ${titleOf(m.category)} · AI 6곳 중 ${m.aiCountWeek}곳` }),
              ),
            ),
          ),
        ),
      ),
      h('p', { class: 'muted small', text: '지난주보다 더 많은 AI가 언급한 곳이에요. 품질 순위가 아니에요.' }),
    );
  }

  function captureFocusKey(): string | null {
    const el = document.activeElement as HTMLElement | null;
    return el?.dataset?.focusKey ?? null;
  }

  function restoreFocus(key: string | null): void {
    if (!key) return;
    const target = root.querySelector<HTMLElement>(`[data-focus-key="${key.replace(/"/g, '\\"')}"]`);
    if (target) target.focus({ preventScroll: true });
  }

  function paint(): void {
    const cat = category();
    lastCategoryKey = cat.key;
    const focusKey = pendingFocus ?? captureFocusKey();
    pendingFocus = null;
    const container = h('div', { class: 'page home' });

    // ---- hero
    container.appendChild(
      h(
        'header',
        { class: 'hero' },
        h(
          'div',
          { class: 'brand-row' },
          h('span', { class: 'brand' }, brandMark(), h('span', { class: 'brand-name', text: '돌봄 선택 노트' })),
          h('a', { class: 'quiet-link', href: '#/about', text: '방법론·안내' }),
        ),
        h('p', { class: 'hero-target', text: '부모님 요양·출산 돌봄을 처음 알아보는 40~50대 보호자를 위한 상담 전 비교 노트' }),
        h('h1', { class: 'hero-title' }, '우리 지역 요양·돌봄,', h('br'), 'AI 6곳이 같은 곳을 말하나'),
        h(
          'p',
          { class: 'hero-lede' },
          '광고·지인 소개에 의존하지 않고, 전화 상담 전에 후보 3곳과 물어볼 질문을 추립니다. AI 6곳이 우리 지역에서 겹쳐 언급한 기관과 합의 수를 확인하고, 장기요양 예상 본인부담금까지 노트에 적어 가족과 나누세요.',
        ),
        h(
          'div',
          { class: 'week-stamp' },
          h('span', { class: 'week-chip', text: `측정 주 ${meta.weekStart}` }),
          h('span', { class: 'week-range', text: `${weekRangeText(meta.weekStart, meta.weekEnd)} · 방법론 v${meta.methodologyVersion ?? '-'}` }),
          h('span', { class: 'source-chip', text: '출처: GenRank.com' }),
        ),
        staleBanner(meta),
      ),
    );

    // ---- tabs (roving focus with arrow keys)
    const tabs = h(
      'nav',
      { class: 'tabs', role: 'tablist', 'aria-label': '돌봄 업종 선택' },
      ...meta.categories.map((c, index) =>
        h('button', {
          class: `tab${c.key === activeKey ? ' active' : ''}`,
          type: 'button',
          role: 'tab',
          'aria-selected': c.key === activeKey ? 'true' : 'false',
          tabindex: c.key === activeKey ? '0' : '-1',
          'data-focus-key': `tab-${c.key}`,
          onclick: () => {
            pendingFocus = `tab-${c.key}`;
            activeKey = c.key;
            paint();
          },
          onkeydown: (event: Event) => {
            const e = event as KeyboardEvent;
            let next = -1;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % meta.categories.length;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + meta.categories.length) % meta.categories.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = meta.categories.length - 1;
            if (next === -1) return;
            e.preventDefault();
            const nextCat = meta.categories[next];
            pendingFocus = `tab-${nextCat.key}`;
            activeKey = nextCat.key;
            paint();
          },
        }, h('span', { class: 'tab-emoji', text: c.emoji }), h('span', { text: c.shortName })),
      ),
    );
    container.appendChild(tabs);

    // ---- picker
    const input = h('input', {
      class: 'search-input',
      type: 'search',
      placeholder: '지역 찾기 (예: 강남구, 고양시)',
      'aria-label': '지역 검색',
      autocomplete: 'off',
      inputmode: 'search',
      'data-focus-key': 'home-search',
    });
    if (query) input.value = query;

    const clearBtn = h('button', {
      class: 'search-clear',
      type: 'button',
      'aria-label': '검색어 지우기',
      text: '✕',
    });

    const countEl = h('p', { class: 'search-count muted small', 'aria-live': 'polite' });
    const gridHost = h('div', { class: 'grid-host' });

    function searchResults(current: CategoryIndex): HTMLElement {
      const q = normalizeQuery(query);
      const filtered = q ? current.regions.filter((r) => matchesQuery(r, query)) : current.regions;
      if (filtered.length > 0) {
        countEl.textContent = q
          ? `‘${query.trim()}’ 검색 결과 ${filtered.length}개 지역`
          : `측정 중인 지역 ${current.regions.length}개 전체`;
        return regionGroupsHtml(filtered);
      }
      countEl.textContent = `‘${query.trim()}’ 검색 결과 없음`;
      const guide = guideForQuery(meta, current.key, query);
      if (guide) {
        return guidePanel(current, guide, () => {
          query = '';
          input.value = '';
          refresh();
          input.focus();
        });
      }
      return h(
        'div',
        { class: 'empty-state' },
        h('p', { text: `“${query.trim()}”에 맞는 지역이 없어요.` }),
        h('p', { class: 'muted small', text: `${current.name}는 ${current.regionCount}개 지역에서 측정 중이에요. 구·시 이름으로 찾아보세요 (예: 강남구, 고양시, 해운대구).` }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          onclick: () => {
            query = '';
            input.value = '';
            refresh();
            input.focus();
          },
          text: `검색 지우고 전체 ${current.regionCount}개 지역 보기`,
        }),
      );
    }

    function refresh(): void {
      gridHost.replaceChildren(searchResults(cat));
      clearBtn.hidden = query.length === 0;
    }

    input.addEventListener('input', () => {
      query = input.value;
      refresh();
    });
    input.addEventListener('keydown', (event) => {
      const e = event as KeyboardEvent;
      if (e.key === 'Escape' && query) {
        e.preventDefault();
        query = '';
        input.value = '';
        refresh();
      }
    });
    clearBtn.addEventListener('click', () => {
      query = '';
      input.value = '';
      refresh();
      input.focus();
    });

    container.appendChild(
      h(
        'main',
        { class: 'home-main', id: 'main-content', tabindex: '-1' },
        h(
          'section',
          { class: 'card picker-card' },
          h(
            'div',
            { class: 'section-head' },
            h('h2', { text: cat.tagline }),
            h('span', { class: 'pill', text: `${cat.regionCount}개 지역` }),
          ),
          h(
            'p',
            { class: 'muted small' },
            `이번 주 GenRank 한국 인덱스에서 ${cat.name} 지역 질문이 측정된 ${cat.regionCount}개 지역이에요. ` +
              '지역을 누르면 AI 6곳의 합의 결과와 상담 전 후보 3곳을 정리해 드려요. 목록에 없는 구는 가까운 측정 지역으로 안내해요.',
          ),
          h('div', { class: 'search-row' }, input, clearBtn),
          countEl,
          gridHost,
        ),
        moversSection(),
        h(
          'section',
          { class: 'card national-card' },
          h('div', { class: 'section-head' }, h('h2', { text: '전국 흐름도 볼 수 있어요' }), h('span', { class: 'pill', text: cat.shortName })),
          h(
            'p',
            { class: 'muted small' },
            `전국 기준 ${cat.name} 상위 3곳: ${cat.leaders.map((l) => l.name).join(', ') || '-'}. 이번 주 AI가 인용한 출처와 4주 순위 변화를 전국 단위로 볼 수 있어요.`,
          ),
          h(
            'a',
            { class: 'btn btn-ghost btn-block', href: `#/c/${encodeURIComponent(cat.key)}` },
            `${cat.shortName} 전국 순위·인용 출처 보기 →`,
          ),
        ),
      ),
    );

    container.appendChild(siteFooter(meta));
    root.replaceChildren(container);
    refresh();
    restoreFocus(focusKey);
  }

  paint();
}
