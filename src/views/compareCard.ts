// 담은 상담 후보 2~3곳의 근거를 나란히 놓고 비교하는 카드.
// 모든 수치는 같은 지역 상담 시트 스냅샷(candidate)에서만 읽는다.

import type { Candidate, ModelInfo } from '../types';
import { h, modelShort, fmtPct, fmtMeanOrder, deltaLabel } from '../ui';
import { badgeRow } from './badge';

function deltaText(c: Candidate): string {
  if (c.deltaAiCount === null) return c.prevInTop10 ? '변동 없음' : '지난주 비교 자료 없음';
  if (c.deltaAiCount > 0) return `▲ ${deltaLabel(c.deltaAiCount)} (지난주 ${c.aiCountPrev}곳)`;
  if (c.deltaAiCount < 0) return `▼ ${Math.abs(c.deltaAiCount)}곳 (지난주 ${c.aiCountPrev}곳)`;
  return `지난주와 같음 (${c.aiCountPrev}곳)`;
}

function bestFlags(picked: Candidate[]): Record<string, boolean[]> {
  const pick = (values: (number | null)[], mode: 'max' | 'min') => {
    const valid = values.filter((v): v is number => v !== null);
    if (valid.length < 2) return values.map(() => false);
    const best = mode === 'max' ? Math.max(...valid) : Math.min(...valid);
    const winners = values.filter((v) => v === best).length;
    return values.map((v) => v !== null && v === best && winners < values.length);
  };
  return {
    aiCount: pick(picked.map((c) => c.aiCountWeek), 'max'),
    rate: pick(picked.map((c) => c.mentionRate4w), 'max'),
    meanRank: pick(picked.map((c) => c.meanRank4w), 'min'),
    weekRank: pick(picked.map((c) => c.avgRankWeek), 'min'),
    bestRank: pick(picked.map((c) => c.bestRankWeek), 'min'),
  };
}

function metricRow(label: string, cells: (HTMLElement | string)[], flags: boolean[] = []): HTMLElement {
  return h(
    'tr',
    null,
    h('th', { scope: 'row', text: label }),
    ...cells.map((cell, i) =>
      h('td', { class: flags[i] ? 'best' : undefined }, typeof cell === 'string' ? cell : cell),
    ),
  );
}

export function compareCard(picked: Candidate[], models: ModelInfo[]): HTMLElement {
  const modelCount = models.length;
  const head = h(
    'div',
    { class: 'section-head' },
    h('h2', { text: '상담 후보 근거 비교' }),
    h('span', { class: 'pill', text: `${picked.length}/3` }),
  );

  if (picked.length < 2) {
    return h(
      'section',
      { class: 'card compare-card', id: 'compare' },
      head,
      h('p', {
        class: 'muted small compare-hint',
        text: '후보를 2곳 이상 담으면 여기서 근거 응답 수·AI별 언급 차이·4주 추이·지난주 변동을 나란히 비교할 수 있어요.',
      }),
    );
  }

  const flags = bestFlags(picked);
  const table = h(
    'table',
    { class: 'compare-table' },
    h(
      'thead',
      null,
      h(
        'tr',
        null,
        h('th', { scope: 'col', class: 'compare-metric-col', text: '근거 항목' }),
        ...picked.map((c) => h('th', { scope: 'col' }, h('span', { class: 'compare-name', text: c.name }))),
      ),
    ),
    h(
      'tbody',
      null,
      metricRow(
        '구분 뱃지',
        picked.map((c) => badgeRow(c, modelCount) ?? h('span', { class: 'muted small', text: '해당 없음' })),
      ),
      metricRow(
        '근거 응답 수',
        picked.map((c) => h('b', { text: `같은 주 응답 ${modelCount}곳 중 ${c.aiCountWeek}곳` })),
        flags.aiCount,
      ),
      metricRow(
        'AI별 언급 차이',
        picked.map((c) =>
          h(
            'span',
            { class: 'compare-chips' },
            ...models.map((m) => {
              const pm = c.perModel.find((p) => p.modelId === m.id);
              const on = Boolean(pm?.rankWeek);
              return h(
                'span',
                { class: `compare-chip${on ? ' on' : ''}`, title: `${m.name}: ${on ? `답변에서 ${pm?.rankWeek}번째` : '미언급'}` },
                h('span', { text: modelShort(m.id, m.name) }),
                h('b', { text: on ? `${pm?.rankWeek}번째` : '-' }),
              );
            }),
          ),
        ),
      ),
      metricRow(
        '4주 언급률',
        picked.map((c) => h('span', null, h('b', { text: fmtPct(c.mentionRate4w) }), h('small', { text: ` ${c.mentions4w}/${c.trials4w}회` }))),
        flags.rate,
      ),
      metricRow('4주 평균 언급 순서', picked.map((c) => fmtMeanOrder(c.meanRank4w)), flags.meanRank),
      metricRow('이번 주 평균 언급 순서', picked.map((c) => fmtMeanOrder(c.avgRankWeek)), flags.weekRank),
      metricRow('답변 내 최고 언급 순서', picked.map((c) => fmtMeanOrder(c.bestRankWeek)), flags.bestRank),
      metricRow('지난주 대비', picked.map((c) => deltaText(c))),
      metricRow(
        '4주 추이 (언급 AI 수)',
        picked.map((c) => h('span', { class: 'compare-trend', text: c.weekly.map((w) => (w.aiCount === null ? '-' : `${w.aiCount}`)).join(' → ') })),
      ),
    ),
  );

  return h(
    'section',
    { class: 'card compare-card', id: 'compare' },
    head,
    h('p', {
      class: 'muted small',
      text: '담은 후보끼리 같은 근거 기준으로 나란히 비교해요. 파란 칸은 그 항목에서 근거가 더 많은 후보예요. 언급 수와 언급 순서는 품질 점수가 아니에요.',
    }),
    h('div', { class: 'compare-scroll' }, table),
    h('p', { class: 'muted small', text: '담기·빼기는 위 후보 카드나 원문 근거 카드에서 바꿀 수 있어요.' }),
  );
}
