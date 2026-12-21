// 후보 뱃지 DOM (AI 6곳 연속 언급 / 6곳 모두 언급 / 신규 진입 / 단독 언급)

import type { Candidate } from '../types';
import { h } from '../ui';
import { candidateBadges } from '../badges';

export function badgeRow(c: Candidate, modelCount: number): HTMLElement | null {
  const badges = candidateBadges(c, modelCount);
  if (!badges.length) return null;
  return h(
    'div',
    { class: 'badge-row' },
    ...badges.map((b) =>
      h('span', {
        class: `badge badge-${b.id}`,
        title: b.hint,
        'data-badge': b.id,
        text: b.label,
      }),
    ),
  );
}
