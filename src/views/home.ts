import { loadMeta } from '../data';
import type { CategoryIndex, RegionSlim } from '../types';
import { h, weekRangeText } from '../ui';
import { brandMark, siteFooter, staleBanner } from './common';
import { guideForQuery, normalizeQuery } from '../regionGuide';
import { guidePanel } from './guide';
import { planCard } from './planCard';
import { loadPlan, savePlan } from '../planStore';
import type { PlanState } from '../ltcRates';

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
  let plan: PlanState = loadPlan();
  let activeKey = meta.categories.find((c) => c.key === lastCategoryKey)?.key ?? meta.categories[0]?.key ?? '';
  let query = '';
  let pendingFocus: string | null = null;

  function category(): CategoryIndex {
    return meta.categories.find((c) => c.key === activeKey) ?? meta.categories[0];
  }

  function regionChip(region: RegionSlim): HTMLElement {
    const sub = region.topName
      ? `${region.topName}${region.topAiCount !== null ? ` · 근거 응답 ${region.topAiCount}/6` : ''}`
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
          h('span', { class: 'brand' }, brandMark(), h('span', { class: 'brand-name', text: '돌봄 준비 시트' })),
          h('a', { class: 'quiet-link', href: '#/about', text: '방법론·안내' }),
        ),
        h('p', { class: 'hero-target', text: '부모님 요양을 처음 알아보는 40~50대 보호자를 위한 준비 시트' }),
        h('h1', { class: 'hero-title' }, '부모님 요양 준비 시트', h('br'), '장기요양 비용 계산부터 입소 상담 기록까지'),
        h(
          'p',
          { class: 'hero-lede' },
          '장기요양등급과 감경 유형·이용 형태를 고르면 국민건강보험공단 2026 기준 월 예상 예산이 바로 나옵니다. 이어서 돌봄 조건에 맞는 응답 원문 근거와 인용 출처를 확인하고, 전화 상담 기록과 가족 공유·인쇄 시트까지 한 번에 정리하세요.',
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
        planCard(
          plan,
          (next) => {
            plan = next;
            savePlan(next);
          },
          { ltcApplicable: true },
        ),
        h(
          'section',
          { class: 'card picker-card' },
          h(
            'div',
            { class: 'section-head' },
            h('h2', { text: '2단계 · 지역과 돌봄 조건 고르기' }),
            h('span', { class: 'pill', text: `${cat.regionCount}개 지역` }),
          ),
          tabs,
          h(
            'p',
            { class: 'muted small' },
            `이번 주 GenRank 한국 인덱스에서 ${cat.name} 지역 질문이 측정된 ${cat.regionCount}개 지역이에요. ` +
              '지역을 누르면 돌봄 조건별 원문 근거·인용 출처와 전화 상담 기록지가 한 장에 정리돼요. 목록에 없는 구는 가까운 측정 지역으로 안내해요.',
          ),
          h('div', { class: 'search-row' }, input, clearBtn),
          countEl,
          gridHost,
        ),
        h(
          'section',
          { class: 'card step-card' },
          h('div', { class: 'section-head' }, h('h2', { text: '3단계 · 전화 상담 기록지 & 가족 공유 시트' }), h('span', { class: 'pill', text: '지역 시트 안에서' })),
          h(
            'p',
            { class: 'muted small' },
            '지역 시트에서 상담 후보를 최대 3곳 담으면 공실·대기 기간, 실제 확인된 월 비급여 비용, 면회·식사·프로그램 메모를 적는 기록지가 생겨요. 1단계 예산과 비교해 적정·초과를 자동으로 판정하고, 가족 카톡 공유용 요약문과 방문·병원 제출용 인쇄 시트로 내보내요.',
          ),
        ),
        h(
          'section',
          { class: 'card national-card' },
          h('div', { class: 'section-head' }, h('h2', { text: '전국 인용 출처와 질문 수요' }), h('span', { class: 'pill', text: cat.shortName })),
          h(
            'p',
            { class: 'muted small' },
            `전국 기준 ${cat.name} 질문 ${cat.nationalQuestionCount}개와 이번 주 응답 ${meta.modelsNational.length}곳이 인용한 출처, 질문 검색 수요를 전국 단위로 볼 수 있어요.`,
          ),
          h(
            'a',
            { class: 'btn btn-ghost btn-block', href: `#/c/${encodeURIComponent(cat.key)}` },
            `${cat.shortName} 전국 인용 출처·질문 수요 보기 →`,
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
