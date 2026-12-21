import type { Meta } from '../types';
import { h, svgIcon, ICON_BACK, weekRangeText, isStale } from '../ui';

export function brandMark(): HTMLElement {
  return h(
    'span',
    { class: 'brand-mark', 'aria-hidden': 'true' },
    svgIcon('M8 12a4 4 0 1 1 4 4M16 12a4 4 0 1 1-4-4', 22),
  );
}

export function topBar(title: string, sub?: string, backHref = '#/'): HTMLElement {
  const back = h('a', { class: 'icon-btn', href: backHref, 'aria-label': '뒤로 가기' }, svgIcon(ICON_BACK, 22));
  return h(
    'header',
    { class: 'topbar' },
    back,
    h(
      'div',
      { class: 'topbar-text' },
      h('strong', { class: 'topbar-title', text: title }),
      sub ? h('span', { class: 'topbar-sub', text: sub }) : null,
    ),
  );
}

export function staleBanner(meta: Meta): HTMLElement | null {
  if (!isStale(meta.weekEnd)) return null;
  return h(
    'div',
    { class: 'banner banner-warn', role: 'status' },
    h('strong', { text: '새 측정 주가 아직 반영되지 않았어요.' }),
    ` 지금은 ${meta.weekStart} 측정 주 스냅샷입니다. 스냅샷은 매주 월요일 09:00(KST)에 갱신됩니다.`,
  );
}

export function siteFooter(meta: Meta, options: { questionUrl?: string; extraSource?: string } = {}): HTMLElement {
  const sourceLink = h(
    'a',
    { href: meta.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: 'GenRank.com ↗' },
  );
  const questionLink = options.questionUrl
    ? h('a', { href: options.questionUrl, target: '_blank', rel: 'noopener noreferrer', text: 'GenRank 원본 질문 페이지 ↗' })
    : null;
  return h(
    'footer',
    { class: 'site-foot' },
    h(
      'p',
      { class: 'source-line' },
      h('strong', { text: '출처: GenRank.com' }),
      ` · 측정 주 ${meta.weekStart} (${weekRangeText(meta.weekStart, meta.weekEnd)})`,
      meta.methodologyVersion ? ` · 방법론 v${meta.methodologyVersion}` : '',
    ),
    h(
      'p',
      { class: 'disclaimer' },
      'AI 추천은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 합의 수·4주 언급률·평균 순위는 GenRank.com 원수치로부터 계산한 우리 지표예요. 실제 선택은 방문·상담·공식 정보 확인으로 하세요.',
    ),
    h(
      'nav',
      { class: 'foot-nav', 'aria-label': '안내 링크' },
      h('a', { href: '#/', text: '처음으로' }),
      h('span', { text: '·' }),
      h('a', { href: '#/about', text: '방법론·안내' }),
      h('span', { text: '·' }),
      sourceLink,
      questionLink ? h('span', { text: '·' }) : null,
      questionLink,
    ),
  );
}

export function loadingView(message = '불러오는 중…'): HTMLElement {
  return h(
    'div',
    { class: 'page' },
    h(
      'div',
      { class: 'state-card', role: 'status' },
      h('span', { class: 'spinner', 'aria-hidden': 'true' }),
      h('p', { text: message }),
    ),
  );
}

export function errorView(message: string, onRetry: () => void): HTMLElement {
  return h(
    'div',
    { class: 'page' },
    h(
      'div',
      { class: 'state-card', role: 'alert' },
      h('p', { class: 'state-title', text: '화면을 불러오지 못했어요' }),
      h('p', { class: 'muted', text: message }),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: onRetry, text: '다시 시도' }),
      h('a', { class: 'btn btn-ghost', href: '#/', text: '처음으로' }),
    ),
  );
}

export function notFoundView(
  title = '찾는 페이지가 없어요',
  message = '주소가 바뀌었거나 아직 없는 지역일 수 있어요.',
): HTMLElement {
  return h(
    'div',
    { class: 'page' },
    h(
      'div',
      { class: 'state-card', role: 'status' },
      h('p', { class: 'state-title', text: title }),
      h('p', { class: 'muted small', text: message }),
      h('a', { class: 'btn btn-primary', href: '#/', text: '지역 선택하러 가기' }),
      h('a', { class: 'btn btn-ghost', href: '#/about', text: '방법론·안내 보기' }),
    ),
  );
}
