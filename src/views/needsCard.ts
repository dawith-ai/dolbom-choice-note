// 우리 상황으로 원문 근거 찾기 카드: 상황 칩을 고르면 같은 주 응답 원문에서
// 그 상황을 다룬 답변만 골라 후보별 언급 수와 실제 문장을 보여 준다.

import type { ModelInfo, RegionNote } from '../types';
import { h, modelShort } from '../ui';
import { matchNeed, needsFor } from '../needs';

export function needsCard(
  note: RegionNote,
  needId: string | null,
  models: ModelInfo[],
  onChange: (nextId: string | null) => void,
): HTMLElement | null {
  const needs = needsFor(note.category);
  if (!needs.length) return null;
  const modelName = (id: string) => {
    const m = models.find((x) => x.id === id);
    return m ? modelShort(m.id, m.name) : id;
  };
  const match = matchNeed(note, needId);

  const chips = h(
    'div',
    { class: 'need-chips', role: 'group', 'aria-label': '보호자 상황 고르기' },
    ...needs.map((n) => {
      const active = n.id === needId;
      return h('button', {
        class: `need-chip${active ? ' active' : ''}`,
        type: 'button',
        'aria-pressed': active ? 'true' : 'false',
        'data-need-id': n.id,
        'data-focus-key': `need-${n.id}`,
        onclick: () => onChange(active ? null : n.id),
        text: n.label,
      });
    }),
  );

  const children: (HTMLElement | null)[] = [
    h(
      'div',
      { class: 'section-head' },
      h('h2', { text: '우리 상황으로 원문 근거 찾기' }),
      h('span', { class: 'pill', text: '같은 주 응답 원문' }),
    ),
    h(
      'p',
      { class: 'muted small' },
      '보호자의 상황을 고르면 같은 주 AI 응답 원문에서 그 상황을 다룬 답변만 골라, 상위 후보가 그 답변에 함께 언급됐는지 실제 문장으로 보여 줘요. 순위표가 아니라 상황별 근거 확인이에요.',
    ),
    chips,
  ];

  if (!match) {
    children.push(
      h('p', { class: 'muted small need-hint', text: '상황을 하나 고르면 응답 원문에서 관련 문장을 찾아 드려요. 고른 상황과 근거 요약은 노트 복사에 함께 들어가요.' }),
    );
  } else {
    const rows = match.candidates.map((c) => {
      const head = h(
        'div',
        { class: 'need-head' },
        h('strong', { class: 'need-name', text: c.name }),
        h('span', {
          class: `need-count${c.count > 0 ? ' on' : ''}`,
          text: c.count > 0 ? `${match.matchedResponses}곳 중 ${c.count}곳 함께 언급${c.bestRank !== null ? ` · 최고 ${c.bestRank}위` : ''}` : `${match.matchedResponses}곳 중 함께 언급 없음`,
        }),
      );
      const quotes = c.snippets.slice(0, 2).map((s) =>
        h(
          'blockquote',
          { class: 'need-quote' },
          h('span', { class: 'need-quote-text', text: `“${s.snippet}”` }),
          h('small', { class: 'need-quote-src', text: `${modelName(s.modelId)} 응답 원문 · 이 응답에 ${c.name} 언급` }),
        ),
      );
      const rest = c.snippets.length > 2
        ? h(
            'details',
            { class: 'need-more' },
            h('summary', { text: `문장 ${c.snippets.length - 2}개 더 보기` }),
            ...c.snippets.slice(2).map((s) =>
              h(
                'blockquote',
                { class: 'need-quote' },
                h('span', { class: 'need-quote-text', text: `“${s.snippet}”` }),
                h('small', { class: 'need-quote-src', text: `${modelName(s.modelId)} 응답 원문 · 이 응답에 ${c.name} 언급` }),
              ),
            ),
          )
        : null;
      return h(
        'li',
        { class: `need-item${c.count > 0 ? ' hit' : ''}`, 'data-need-candidate': c.candidateId },
        head,
        ...quotes,
        rest,
      );
    });

    children.push(
      h(
        'div',
        { class: 'need-result', 'data-need': match.need.id, 'data-need-matched': String(match.matchedResponses) },
        h('p', {
          class: 'need-summary',
          text: `정상 응답 ${match.okResponses}곳 중 ‘${match.need.label}’이(가) 나온 응답 ${match.matchedResponses}곳`,
        }),
        match.matchedResponses === 0
          ? h('p', { class: 'muted small', text: '이번 주 응답 원문에는 이 상황을 다룬 답변이 없어요. 다른 상황을 골라 보세요.' })
          : h('ul', { class: 'need-list' }, ...rows),
        h('p', {
          class: 'muted small',
          text: '상황 키워드가 나온 응답 원문만 골라 센 수예요. 의료적 판단이 아니며, 상담 때 직접 확인하세요.',
        }),
      ),
    );
  }

  return h('section', { class: 'card needs-card', id: 'needs' }, ...children);
}
