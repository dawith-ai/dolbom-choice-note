// 같은 주(측정 주) GenRank API v2 응답 원문 검증 카드.
// 화면에 적은 근거 응답 수를, 같은 주 `results` 응답의 response_text·entities·citations에서
// 다시 세어 바로 대조한다. 모든 값은 스냅샷의 note.responses·note.candidates에서만 읽는다.

import type { ModelInfo, RegionNote } from '../types';
import { h, modelShort, CITATION_TYPE_KO, cleanDashText } from '../ui';

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

const STATUS_KO: Record<string, string> = {
  ok: '정상 응답',
  empty: '빈 응답',
  failed: '응답 실패',
};

export interface RawAgreement {
  candidateId: string;
  name: string;
  screen: number;
  counted: number;
  models: string[];
  match: boolean;
}

/** 화면의 근거 응답 수(candidate.aiCountWeek)와 같은 주 원문 응답에서 다시 센 수를 비교한다. */
export function verifyRawAgreement(note: RegionNote): RawAgreement[] {
  const nameOf = new Map<string, string>();
  for (const m of note.models) nameOf.set(m.id, modelShort(m.id, m.name));
  const out: RawAgreement[] = [];
  for (const id of note.topCandidates) {
    const c = note.candidates.find((x) => x.id === id);
    if (!c) continue;
    const models: string[] = [];
    let counted = 0;
    for (const r of note.responses) {
      if (r.status !== 'ok') continue;
      if (r.entities.some((e) => e.id === c.id)) {
        counted += 1;
        models.push(nameOf.get(r.modelId) ?? r.modelId);
      }
    }
    out.push({ candidateId: c.id, name: c.name, screen: c.aiCountWeek, counted, models, match: counted === c.aiCountWeek });
  }
  return out;
}

function responseDetails(r: RegionNote['responses'][number], model: ModelInfo | undefined): HTMLElement {
  const title = model ? modelShort(model.id, model.name) : r.modelId;
  const statusText = STATUS_KO[r.status] ?? r.status;

  const entities = r.entities.length
    ? h(
        'ol',
        { class: 'raw-entities' },
        ...r.entities.map((e) =>
          h(
            'li',
            null,
            h('span', { class: 'raw-rank', text: e.rank === null ? '-' : `${e.rank}위` }),
            h('span', { class: 'raw-entity-name', text: e.name }),
          ),
        ),
      )
    : h('p', { class: 'muted small', text: '원문에서 뽑힌 기관이 없어요.' });

  const citations = r.citations.length
    ? h(
        'ul',
        { class: 'raw-cites' },
        ...r.citations.map((c) => {
          const href = safeUrl(c.url);
          const label = cleanDashText([c.domain ?? '출처', c.title].filter(Boolean).join(' · '));
          return h(
            'li',
            null,
            href
              ? h('a', { href, target: '_blank', rel: 'noopener noreferrer', text: label })
              : h('span', { text: label }),
            c.type ? h('span', { class: 'muted small', text: ` (${CITATION_TYPE_KO[c.type] ?? c.type})` }) : null,
          );
        }),
      )
    : h('p', { class: 'muted small', text: '이 응답에는 인용 링크가 없어요.' });

  return h(
    'details',
    { class: 'raw-model', 'data-raw-model': r.modelId },
    h(
      'summary',
      null,
      h('strong', { class: 'raw-model-name', text: title }),
      h('span', { class: 'pill', text: `${statusText} · 언급 ${r.entities.length}곳 · 인용 ${r.citations.length}개` }),
    ),
    h(
      'div',
      { class: 'raw-body' },
      h(
        'p',
        { class: 'muted small raw-meta' },
        `week_start ${r.weekStart}${r.measuredAt ? ` · 측정 시각 ${r.measuredAt}` : ''} · 경로 ${r.route ?? '-'} · 응답 ${r.text.length.toLocaleString('ko-KR')}자`,
      ),
      h('h4', { text: '원문에 나온 기관 (언급 순)' }),
      entities,
      h('h4', { text: '원문에 링크된 인용 출처' }),
      citations,
      h('h4', { text: 'AI 응답 원문' }),
      r.text
        ? h('pre', { class: 'raw-text', tabindex: '0', 'aria-label': `${title} 응답 원문`, text: r.text })
        : h('p', { class: 'muted small', text: '응답 원문이 비어 있어요.' }),
      r.truncated ? h('p', { class: 'muted small', text: '원문이 길어 앞부분만 표시했어요.' }) : null,
    ),
  );
}

export function rawResponsesCard(note: RegionNote): HTMLElement {
  const agreements = verifyRawAgreement(note);
  const matched = agreements.filter((a) => a.match).length;
  const modelById = new Map(note.models.map((m) => [m.id, m]));
  const okCount = note.responses.filter((r) => r.status === 'ok').length;

  const verifyRows = agreements.map((a) =>
    h(
      'li',
      { class: `raw-check${a.match ? ' ok' : ' bad'}`, 'data-raw-check': a.candidateId },
      h('strong', { text: a.name }),
      h(
        'span',
        { class: 'raw-check-nums' },
        `화면 근거 응답 ${note.models.length}곳 중 `,
        h('b', { text: `${a.screen}곳` }),
        ' · 같은 주 원문 응답에서 다시 센 수 ',
        h('b', { class: 'raw-counted', text: `${a.counted}곳` }),
        a.models.length ? ` (${a.models.join(', ')})` : '',
      ),
      h('span', { class: `raw-match${a.match ? ' ok' : ' bad'}`, text: a.match ? '일치 ✓' : '불일치 ✗' }),
    ),
  );

  return h(
    'section',
    { class: 'card raw-card', id: 'raw' },
    h(
      'div',
      { class: 'section-head' },
      h('h2', { text: '같은 주 응답 원문 검증' }),
      h('span', { class: 'pill', text: `측정 주 ${note.weekStart} · 원문 ${note.responses.length}곳` }),
    ),
    h(
      'p',
      { class: 'muted small' },
      `화면의 근거 응답 수가 같은 주(${note.weekStart}) GenRank API v2 결과 응답의 원문과 언급 목록, 인용 출처 URL에 그대로 있는지 여기서 바로 대조해요. 아래 대조는 원문 응답을 다시 세어 화면 숫자와 비교한 결과예요.`,
    ),
    h(
      'div',
      { class: 'raw-verify' },
      h(
        'p',
        { class: 'raw-verify-summary', 'data-raw-match': `${matched}/${agreements.length}` },
        h('b', { text: `원문 응답 대조 ${matched}/${agreements.length} 일치` }),
        ` · 정상 응답 ${okCount}/${note.responses.length}곳 · 측정 주 ${note.weekStart}`,
      ),
      verifyRows.length ? h('ul', { class: 'raw-checks' }, ...verifyRows) : h('p', { class: 'muted small', text: '이번 주에는 언급된 상위 후보가 없어 대조할 합의 수가 없어요.' }),
    ),
    h(
      'div',
      { class: 'raw-models' },
      ...note.responses.map((r) => responseDetails(r, modelById.get(r.modelId))),
    ),
  );
}
