// 2단계: 돌봄 조건별 원문 근거 & 인용 검증 카드.
// 돌봄 조건 칩을 고르면 같은 주 응답 원문에서 그 조건을 다룬 답변만 골라
// 후보별 실제 문장 근거·AI별 언급 차이·그 응답에 함께 링크된 인용 출처 URL을 보여 주고
// 상담 후보 시트로 담을 수 있게 한다.

import type { ModelInfo, RegionNote } from '../types';
import { h, modelShort, cleanDashText } from '../ui';
import { matchNeed, needsFor, type NeedCandidateEvidence, type NeedCitation } from '../needs';

function citeNode(c: NeedCitation): HTMLElement {
  const title = cleanDashText(c.title);
  return h(
    'a',
    { class: 'need-cite', href: c.url, target: '_blank', rel: 'noopener noreferrer', title },
    h('span', { class: 'need-cite-domain', text: c.domain }),
    h('span', { class: 'need-cite-title', text: title }),
  );
}

export function needsCard(
  note: RegionNote,
  needId: string | null,
  models: ModelInfo[],
  picked: string[],
  onChange: (nextId: string | null) => void,
  onTogglePick: (candidateId: string) => void,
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
    { class: 'need-chips', role: 'group', 'aria-label': '보호자 돌봄 조건 고르기' },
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
      h('h2', { text: '돌봄 조건별 원문 근거 & 인용 검증' }),
      h('span', { class: 'pill', text: `같은 주 응답 원문 ${note.responses.filter((r) => r.status === 'ok').length}곳` }),
    ),
    h(
      'p',
      { class: 'muted small' },
      '보호자의 돌봄 조건을 고르면 같은 주 GenRank 응답 원문에서 그 조건을 다룬 답변만 골라, 상담 후보가 실제 문장으로 어떻게 언급됐는지와 그 응답에 함께 링크된 인용 출처 URL을 보여 드려요. 여기서 출처 URL까지 확인된 후보를 상담 후보 시트로 담아요.',
    ),
    chips,
  ];

  if (!match) {
    children.push(
      h('p', {
        class: 'muted small need-hint',
        text: '돌봄 조건을 하나 고르면 응답 원문에서 관련 문장을 찾아 드려요. 고른 조건과 근거 요약은 가족 공유 요약문과 인쇄 시트에 함께 들어가요.',
      }),
    );
  } else {
    const rows = match.candidates
      .filter((c) => c.count > 0)
      .slice(0, 5)
      .map((c: NeedCandidateEvidence) => {
        const isPicked = picked.includes(c.candidateId);
        const head = h(
          'div',
          { class: 'need-head' },
          h('strong', { class: 'need-name', text: c.name }),
          h('span', {
            class: 'need-count on',
            text: `${match.matchedResponses}곳 중 ${c.count}곳 함께 언급${c.bestRank !== null ? ` · 답변에서 ${c.bestRank}번째` : ''}`,
          }),
          h('button', {
            class: `pick-btn small need-pick${isPicked ? ' picked' : ''}`,
            type: 'button',
            'aria-pressed': isPicked ? 'true' : 'false',
            'aria-label': isPicked ? `${c.name} 담김 (빼기)` : `${c.name} 상담 후보로 담기`,
            'data-focus-key': `need-pick-${c.candidateId}`,
            onclick: () => onTogglePick(c.candidateId),
            text: isPicked ? '담김 ✓' : '+ 담기',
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
        const hasCite = c.citations.length > 0;
        const citeBlock = h(
          'div',
          { class: `need-cites${hasCite ? ' has-cite' : ' no-cite'}` },
          h(
            'p',
            { class: 'need-cite-badge', 'data-need-cite-count': String(c.citations.length) },
            hasCite ? `출처 URL 확인 ${c.citations.length}개` : '출처 URL 없음',
          ),
          hasCite
            ? h(
                'div',
                { class: 'need-cite-list' },
                ...c.citations.slice(0, 2).map(citeNode),
                c.citations.length > 2
                  ? h(
                      'details',
                      { class: 'need-cite-more' },
                      h('summary', { text: `출처 URL ${c.citations.length - 2}개 더 보기` }),
                      ...c.citations.slice(2).map(citeNode),
                    )
                  : null,
              )
            : h('p', { class: 'muted small', text: '이 후보가 언급된 조건 응답에 함께 링크된 출처가 없어요. 상담 때 공식 기관 정보로 확인하세요.' }),
        );
        return h(
          'li',
          {
            class: `need-item hit${isPicked ? ' picked' : ''}`,
            'data-need-candidate': c.candidateId,
            'data-need-has-citation': hasCite ? 'true' : 'false',
          },
          head,
          h('p', { class: 'need-models', text: `이 조건 응답 ${match.matchedResponses}곳 중 ${c.models.length}곳에서 언급: ${c.models.map(modelName).join(', ')}` }),
          ...quotes,
          rest,
          c.snippets.length === 0
            ? h('p', { class: 'muted small need-noquote', text: '이 조건 응답 원문에서 후보 이름이 들어간 문장을 찾지 못했어요. 아래 응답 원문 보기에서 직접 확인하세요.' })
            : null,
          citeBlock,
        );
      });

    children.push(
      h(
        'div',
        { class: 'need-result', 'data-need': match.need.id, 'data-need-matched': String(match.matchedResponses), 'data-need-with-citation': String(match.candidatesWithCitation) },
        h('p', {
          class: 'need-summary',
          text: `정상 응답 ${match.okResponses}곳 중 ‘${match.need.label}’이(가) 나온 응답 ${match.matchedResponses}곳 · 문장 근거와 출처 URL이 확인된 후보 ${match.candidatesWithCitation}곳`,
        }),
        match.matchedResponses === 0
          ? h('p', { class: 'muted small', text: '이번 주 응답 원문에는 이 조건을 다룬 답변이 없어요. 다른 조건을 골라 보세요.' })
          : rows.length
            ? h('ul', { class: 'need-list' }, ...rows)
            : h('p', { class: 'muted small', text: '조건 응답에서 후보로 언급된 기관을 찾지 못했어요. 다른 조건을 골라 보세요.' }),
        h('p', {
          class: 'muted small',
          text: '조건 키워드가 나온 응답 원문만 골라 센 수예요. 출처 URL은 이 후보가 언급된 같은 응답에 함께 링크된 주소예요. 의료적 판단이 아니며, 상담 때 직접 확인하세요.',
        }),
      ),
    );
  }

  return h('section', { class: 'card needs-card', id: 'needs' }, ...children);
}
