import { loadMeta } from '../data';
import type { CategoryIndex, RegionSlim } from '../types';
import { h, weekRangeText } from '../ui';
import { brandMark, siteFooter, staleBanner } from './common';

const SIDO_ORDER = [
  '서울특별시', '부산광역시', '대구광역시', '인천광역시', '광주광역시', '대전광역시', '울산광역시', '세종특별자치시',
  '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전라남도', '경상북도', '경상남도', '제주특별자치도',
];

let lastCategoryKey: string | null = null;

export async function renderHome(root: HTMLElement): Promise<void> {
  const meta = await loadMeta();
  let activeKey = meta.categories.find((c) => c.key === lastCategoryKey)?.key ?? meta.categories[0]?.key ?? '';
  let query = '';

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
      h('span', { class: 'region-chip-name', text: region.name }),
      h('span', { class: 'region-chip-sub', text: sub }),
    );
  }

  function regionGrid(cat: CategoryIndex): HTMLElement {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? cat.regions.filter((r) => `${r.fullName} ${r.sidoName} ${r.name} ${r.topName ?? ''}`.toLowerCase().includes(q))
      : cat.regions;
    if (filtered.length === 0) {
      return h(
        'div',
        { class: 'empty-state' },
        h('p', { text: `“${query.trim()}”에 맞는 지역이 없어요.` }),
        h('p', { class: 'muted small', text: `이 업종은 ${cat.regionCount}개 지역에서 측정 중이에요. 다른 구·시 이름으로 찾아보세요.` }),
      );
    }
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

  function paint(): void {
    const cat = category();
    lastCategoryKey = cat.key;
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
        h('h1', { class: 'hero-title' }, '우리 지역 요양·돌봄,', h('br'), 'AI 6곳이 같은 곳을 말하나'),
        h(
          'p',
          { class: 'hero-lede' },
          '부모님의 요양원·요양병원을 처음 알아보는 자녀가, 광고 대신 AI 6곳의 지역 답변에서 겹쳐 언급된 곳을 확인하고 상담 전 후보 3곳을 정리할 때 여는 노트예요.',
        ),
        h(
          'div',
          { class: 'week-stamp' },
          h('span', { class: 'week-chip', text: `측정 주 ${meta.weekStart}` }),
          h('span', { class: 'week-range', text: `${weekRangeText(meta.weekStart, meta.weekEnd)} · 방법론 v${meta.methodologyVersion ?? '–'}` }),
          h('span', { class: 'source-chip', text: '출처: GenRank.com' }),
        ),
        staleBanner(meta),
      ),
    );

    // ---- tabs
    container.appendChild(
      h(
        'nav',
        { class: 'tabs', role: 'tablist', 'aria-label': '돌봄 업종 선택' },
        ...meta.categories.map((c) =>
          h('button', {
            class: `tab${c.key === activeKey ? ' active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': c.key === activeKey ? 'true' : 'false',
            onclick: () => {
              activeKey = c.key;
              paint();
            },
          }, h('span', { class: 'tab-emoji', text: c.emoji }), h('span', { text: c.shortName })),
        ),
      ),
    );

    // ---- picker
    const input = h('input', {
      class: 'search-input',
      type: 'search',
      placeholder: `지역 찾기 (예: 강남구, 고양시)`,
      'aria-label': '지역 검색',
      autocomplete: 'off',
      inputmode: 'search',
    });
    if (query) input.value = query;

    const gridHost = h('div', { class: 'grid-host' }, regionGrid(cat));
    input.addEventListener('input', () => {
      query = input.value;
      gridHost.replaceChildren(regionGrid(cat));
    });

    container.appendChild(
      h(
        'main',
        { class: 'home-main' },
        h(
          'section',
          { class: 'card picker-card' },
          h(
            'div',
            { class: 'section-head' },
            h('h2', { text: cat.tagline }),
            h('span', { class: 'pill', text: `${cat.regionCount}개 지역` }),
          ),
          h('p', { class: 'muted small', text: `이번 주 GenRank 한국 인덱스에서 ${cat.name} 지역 질문이 측정된 ${cat.regionCount}개 지역이에요. 지역을 누르면 AI 6곳의 합의 결과와 상담 전 후보 3곳을 정리해 드려요.` }),
          input,
          gridHost,
        ),
        moversSection(),
        h(
          'section',
          { class: 'card national-card' },
          h('div', { class: 'section-head' }, h('h2', { text: '전국 흐름도 볼 수 있어요' }), h('span', { class: 'pill', text: `${cat.key === 'services-care-senior' ? '전국' : cat.shortName}` })),
          h(
            'p',
            { class: 'muted small' },
            `전국 기준 ${cat.name} 상위 3곳: ${cat.leaders.map((l) => l.name).join(', ') || '–'}. 이번 주 AI가 인용한 출처와 4주 순위 변화를 전국 단위로 볼 수 있어요.`,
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
  }

  paint();
}
