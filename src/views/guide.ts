import type { CategoryIndex, Meta, RegionSlim } from '../types';
import { h, weekRangeText } from '../ui';
import { siteFooter, staleBanner, topBar } from './common';
import type { NearbyRegion, RegionGuide } from '../regionGuide';

function nearbyChip(item: NearbyRegion, categoryKey: string): HTMLElement {
  const r: RegionSlim = item.region;
  const sub = r.topName ? `${r.topName}${r.topAiCount !== null ? ` · 근거 응답 ${r.topAiCount}/6` : ''}` : '후보 없음';
  return h(
    'a',
    {
      class: 'region-chip nearby-chip',
      href: `#/r/${encodeURIComponent(categoryKey)}/${encodeURIComponent(r.slug)}`,
      'aria-label': `${r.name} (${item.relation}) · ${sub}`,
    },
    h(
      'span',
      { class: 'region-chip-top' },
      h('span', { class: 'region-chip-name', text: r.name }),
      h('span', { class: 'region-chip-rel', text: item.relation }),
    ),
    h('span', { class: 'region-chip-sub', text: sub }),
  );
}

export function nearbyChips(items: NearbyRegion[], categoryKey: string, limit = 8): HTMLElement {
  return h('div', { class: 'region-chips' }, ...items.slice(0, limit).map((item) => nearbyChip(item, categoryKey)));
}

function otherCategoryLinks(guide: RegionGuide): HTMLElement[] {
  return guide.otherCategoryNotes.map((o) =>
    h(
      'a',
      {
        class: 'btn btn-primary btn-block guide-other-link',
        href: `#/r/${encodeURIComponent(o.categoryKey)}/${encodeURIComponent(o.region.slug)}`,
      },
      h('span', { class: 'guide-other-name', text: `${o.categoryEmoji} ${o.categoryShortName}` }),
      h('span', { class: 'guide-other-arrow', text: `${o.region.name} 시트 보기 →` }),
    ),
  );
}

/** 홈 검색 결과가 없을 때: 측정되지 않은 지역을 가까운 측정 지역·다른 업종으로 잇는 패널. */
export function guidePanel(cat: CategoryIndex, guide: RegionGuide, onClear: () => void): HTMLElement {
  const children: (HTMLElement | null)[] = [
    h('p', { class: 'guide-title', text: `‘${guide.displayName}’는 ${cat.shortName} 지역 질문이 아직 없어요` }),
    h(
      'p',
      { class: 'muted small' },
      `GenRank 한국 인덱스의 ${cat.shortName} 지역 질문은 ${cat.regionCount}개 지역에서만 측정되고 있어요. ` +
        '대신 가까운 측정 지역이나 이 지역이 측정된 다른 업종의 시트로 이어드릴게요.',
    ),
  ];

  if (guide.otherCategoryNotes.length) {
    children.push(
      h(
        'div',
        { class: 'guide-other' },
        h('p', { class: 'guide-sub', text: '이 지역이 측정된 다른 업종' }),
        ...otherCategoryLinks(guide),
      ),
    );
  }

  if (guide.nearby.length) {
    children.push(
      h(
        'div',
        { class: 'guide-nearby' },
        h('p', { class: 'guide-sub', text: `${cat.shortName} 가까운 측정 지역` }),
        nearbyChips(guide.nearby, cat.key, 8),
      ),
    );
  }

  children.push(
    h(
      'div',
      { class: 'guide-actions' },
      h('button', {
        class: 'btn btn-ghost',
        type: 'button',
        onclick: onClear,
        text: `검색 지우고 전체 ${cat.regionCount}개 지역 보기`,
      }),
      h('a', {
        class: 'btn btn-ghost',
        href: `#/c/${encodeURIComponent(cat.key)}`,
        text: `${cat.shortName} 전국 인용 출처·질문 수요 보기 →`,
      }),
    ),
  );

  return h('div', { class: 'guide-panel', role: 'region', 'aria-label': '측정되지 않은 지역 안내' }, ...children);
}

/** 지역 슬러그로 직접 들어왔는데 이 업종에 없는 경우의 안내 화면. */
export function renderUnmeasuredRegionPage(
  root: HTMLElement,
  meta: Meta,
  cat: CategoryIndex,
  guide: RegionGuide,
): void {
  const page = h('div', { class: 'page region-page guide-page' });
  page.appendChild(topBar(guide.displayName, `${cat.shortName} · 측정되지 않은 지역`, '#/'));

  const main = h('main', { class: 'region-main', id: 'main-content', tabindex: '-1' });

  main.appendChild(
    h(
      'section',
      { class: 'question-hero' },
      h('p', { class: 'eyebrow', text: '지역 질문이 아직 없는 곳이에요' }),
      h('h1', { class: 'question-text', text: `${guide.displayName}는 ${cat.shortName} 지역 질문이 아직 없어요` }),
      h(
        'p',
        { class: 'question-lede' },
        `GenRank 한국 인덱스의 ${cat.shortName} 지역 질문은 ${cat.regionCount}개 지역에서 측정되고 있어요. ` +
          '아래 가까운 측정 지역이나 이 지역이 측정된 다른 업종 시트로 이어드릴게요.',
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

  if (guide.otherCategoryNotes.length) {
    main.appendChild(
      h(
        'section',
        { class: 'card' },
        h('div', { class: 'section-head' }, h('h2', { text: '이 지역이 측정된 다른 업종' }), h('span', { class: 'pill', text: '지역 시트 있음' })),
        h('p', { class: 'muted small', text: `${guide.displayName}가 포함된 다른 돌봄 업종의 지역 질문이 있어요. 아래에서 바로 그 지역 시트를 볼 수 있어요.` }),
        h('div', { class: 'guide-other-list' }, ...otherCategoryLinks(guide)),
      ),
    );
  }

  if (guide.nearby.length) {
    main.appendChild(
      h(
        'section',
        { class: 'card nearby-card' },
        h('div', { class: 'section-head' }, h('h2', { text: `${cat.shortName} 가까운 측정 지역` }), h('span', { class: 'pill', text: '가까운 순' })),
        h(
          'p',
          { class: 'muted small' },
          '이번 주 GenRank 지역 질문이 측정된 가까운 지역 시트예요. 지역을 누르면 돌봄 조건별 원문 근거와 전화 상담 기록지를 볼 수 있어요.',
        ),
        nearbyChips(guide.nearby, cat.key, 8),
      ),
    );
  }

  main.appendChild(
    h(
      'section',
      { class: 'card guide-fallback-card' },
      h('a', { class: 'btn btn-ghost btn-block', href: '#/', text: '홈에서 다른 지역 검색하기' }),
      h('a', { class: 'btn btn-ghost btn-block', href: `#/c/${encodeURIComponent(cat.key)}`, text: `${cat.shortName} 전국 인용 출처·질문 수요 보기 →` }),
      h('p', { class: 'muted small', text: '지역 질문이 새로 측정되면 매주 월요일 09:00(KST) 스냅샷에 자동으로 추가돼요.' }),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
