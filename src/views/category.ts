import { loadCategorySnapshot, loadMeta } from '../data';
import type { CategorySnapshot, DomainDelta, Meta } from '../types';
import { h, modelShort, CITATION_TYPE_KO, INTENT_KO } from '../ui';
import { siteFooter, staleBanner, topBar } from './common';

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

function deltaText(rank: number, previous: number | null): { text: string; cls: string } {
  if (previous === null) return { text: '신규', cls: 'flat' };
  const d = previous - rank;
  if (d > 0) return { text: `▲ ${d}`, cls: 'up' };
  if (d < 0) return { text: `▼ ${Math.abs(d)}`, cls: 'down' };
  return { text: '–', cls: 'flat' };
}

export async function renderCategory(root: HTMLElement, key: string): Promise<void> {
  let meta: Meta;
  let snap: CategorySnapshot;
  try {
    [meta, snap] = await Promise.all([loadMeta(), loadCategorySnapshot(key)]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('404')) {
      root.replaceChildren(
        h(
          'div',
          { class: 'page' },
          topBar('전국 흐름', undefined, '#/'),
          h(
            'div',
            { class: 'state-card' },
            h('p', { class: 'state-title', text: '이 업종의 전국 자료가 없어요' }),
            h('a', { class: 'btn btn-primary', href: '#/', text: '지역 선택하러 가기' }),
          ),
        ),
      );
      return;
    }
    throw error;
  }

  const catMeta = meta.categories.find((c) => c.key === key);
  const models = [...meta.modelsNational].sort((a, b) => b.weight - a.weight);
  const modelName = (id: string) => {
    const m = models.find((x) => x.id === id);
    return m ? modelShort(m.id, m.name) : id;
  };

  const page = h('div', { class: 'page category-page' });
  page.appendChild(topBar(catMeta?.shortName ?? snap.name, `전국 흐름 · 측정 주 ${snap.weekStart}`, '#/'));

  const main = h('main', { class: 'region-main' });

  // ---- hero
  main.appendChild(
    h(
      'section',
      { class: 'question-hero' },
      h('p', { class: 'eyebrow', text: `전국 ${snap.name} · 질문 ${snap.questions.length}개` }),
      h('h1', { class: 'question-text', text: `${catMeta?.shortName ?? snap.name} 전국 흐름` }),
      h(
        'p',
        { class: 'question-lede' },
        `지역별 노트와 같은 GenRank 한국 인덱스에서, 전국 단위로 AI가 인용한 출처와 4주 순위 변화, 질문 검색 수요를 함께 봐요.`,
      ),
      h(
        'div',
        { class: 'week-stamp' },
        h('span', { class: 'week-chip', text: `측정 주 ${snap.weekStart}` }),
        h('span', { class: 'week-range', text: `방법론 v${snap.history.weeks.at(-1)?.methodologyVersion ?? meta.methodologyVersion ?? '–'}` }),
        h('span', { class: 'source-chip', text: '출처: GenRank.com' }),
      ),
      staleBanner(meta),
    ),
  );

  // ---- national rankings
  const historyByName = new Map(snap.history.entities.map((e) => [e.name, e]));
  const weeks = snap.history.weeks;
  const rankRows = snap.rankings.slice(0, 15).map((r) => {
    const d = deltaText(r.rank, r.previousRank);
    const hist = historyByName.get(r.name);
    return h(
      'li',
      { class: 'rank-row' },
      h('span', { class: 'rank-num', text: String(r.rank) }),
      h(
        'div',
        { class: 'rank-body' },
        h('div', { class: 'rank-top' }, h('strong', { text: r.name }), h('span', { class: `delta ${d.cls}`, text: d.text })),
        hist
          ? h(
              'div',
              { class: 'rank-spark', 'aria-label': '4주 순위' },
              ...weeks.map((w, i) =>
                h(
                  'span',
                  { class: `spark-cell${i === weeks.length - 1 ? ' now' : ''}`, title: `${w.weekStart} · 방법론 ${w.methodologyVersion ?? '–'}` },
                  h('small', { text: w.weekStart.slice(5) }),
                  h('b', { text: hist.ranks[i] === null ? '–' : `${hist.ranks[i]}위` }),
                ),
              ),
            )
          : null,
      ),
    );
  });

  main.appendChild(
    h(
      'section',
      { class: 'card' },
      h('div', { class: 'section-head' }, h('h2', { text: '전국 순위와 4주 변화' }), h('span', { class: 'pill', text: '상위 15곳' })),
      h('p', { class: 'muted small', text: `GenRank 전국 ${snap.name} 순위(공식)와 지난주 순위 변동, 최근 4주 순위예요. 지역 순위는 제공되지 않아 지역별 결과는 질문 응답으로 따로 계산해요.` }),
      h('ol', { class: 'rank-list' }, ...rankRows),
      h(
        'p',
        { class: 'muted small' },
        `주별 방법론: ${weeks.map((w) => `${w.weekStart.slice(5)} v${w.methodologyVersion ?? '–'}`).join(' · ')}. 7.x 방법론은 서로 비교할 수 있어요.`,
      ),
    ),
  );

  // ---- citations
  const answers = snap.citations.answers;
  const totalAnswers = answers.reduce((a, b) => a + b.answers, 0);
  const totalCited = answers.reduce((a, b) => a + b.citedAnswers, 0);
  const topTypes = [...snap.citations.types]
    .map((t) => ({ type: t.type, responses: t.byModel.reduce((a, b) => a + b.responses, 0) }))
    .filter((t) => t.responses > 0)
    .sort((a, b) => b.responses - a.responses)
    .slice(0, 5);

  const citeRows = snap.citations.domains.slice(0, 12).map((d) => {
    const href = safeUrl(d.urls[0]?.url ?? null);
    const modelParts = d.byModel
      .filter((b) => b.responses > 0)
      .sort((a, b) => b.responses - a.responses)
      .map((b) => `${modelName(b.modelId)} ${b.responses}`);
    const inner = [
      h(
        'div',
        { class: 'cite-head' },
        h('span', { class: 'cite-domain', text: d.domain }),
        h('span', { class: 'cite-meta', text: `${CITATION_TYPE_KO[d.type] ?? d.type} · AI 답변 중 ${d.responses}개 인용 · ${d.models}개 AI` }),
      ),
      h('div', { class: 'cite-models', text: modelParts.join(' · ') }),
      d.urls[0]?.title ? h('div', { class: 'cite-title', text: d.urls[0].title }) : null,
    ];
    return h('li', null, href
      ? h('a', { class: 'cite-row national', href, target: '_blank', rel: 'noopener noreferrer' }, ...inner)
      : h('div', { class: 'cite-row national' }, ...inner));
  });

  const moverChip = (d: DomainDelta, prefix: string) =>
    h(
      'li',
      null,
      h('span', { class: 'mover-badge flat', text: prefix }),
      h('span', { class: 'mover-text' }, h('strong', { text: d.domain }), h('small', { text: `${CITATION_TYPE_KO[d.type ?? 'other'] ?? d.type ?? '기타'} · ${d.responses}개 답변` })),
    );
  const moverItems: HTMLElement[] = [];
  snap.citationMovers.newDomains.slice(0, 3).forEach((d) => moverItems.push(moverChip(d, '새로 등장')));
  snap.citationMovers.up.slice(0, 3).forEach((d) => moverItems.push(moverChip({ ...d, responses: d.responses }, `▲ +${d.delta ?? 0}`)));
  snap.citationMovers.down.slice(0, 3).forEach((d) => moverItems.push(moverChip(d, `▼ ${d.delta ?? 0}`)));

  main.appendChild(
    h(
      'section',
      { class: 'card cite-card' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: 'AI가 인용한 출처' }),
        h('span', { class: 'pill', text: `전국 · ${snap.citations.weekStart}` }),
      ),
      h(
        'p',
        { class: 'muted small' },
        totalAnswers > 0
          ? `이번 주 전국 질문에 대한 AI 답변 ${totalAnswers}개 중 ${totalCited}개가 출처를 인용했어요. 아래는 가장 많이 인용된 사이트예요.`
          : '이번 주 인용 집계가 없어요.',
      ),
      topTypes.length
        ? h('div', { class: 'type-chips' }, ...topTypes.map((t) => h('span', { class: 'type-chip', text: `${CITATION_TYPE_KO[t.type] ?? t.type} ${t.responses}` })))
        : null,
      citeRows.length ? h('ul', { class: 'cite-list' }, ...citeRows) : h('p', { class: 'muted small', text: '이번 주 인용된 출처가 없어요.' }),
      snap.citationMovers.prevWeekStart
        ? h(
            'div',
            { class: 'movers-box' },
            h('h3', { text: `지난주(${snap.citationMovers.prevWeekStart})와 비교` }),
            moverItems.length
              ? h('ul', { class: 'mover-items' }, ...moverItems.slice(0, 6))
              : h('p', { class: 'muted small', text: '지난주와 비교해 눈에 띄는 인용 변화가 없어요.' }),
          )
        : null,
    ),
  );

  // ---- question demand
  main.appendChild(
    h(
      'section',
      { class: 'card' },
      h('div', { class: 'section-head' }, h('h2', { text: '전국 질문과 검색 수요' }), h('span', { class: 'pill', text: `${snap.questions.length}개 질문` })),
      h('p', { class: 'muted small', text: '이 업종에서 사람들이 AI에게 실제로 묻는 전국 질문이에요. 질문 수요 점수는 GenRank가 계산한 검색·추정 성분을 합친 값이에요.' }),
      h(
        'ul',
        { class: 'question-list' },
        ...snap.questions.map((q) =>
          h(
            'li',
            null,
            h(
              'a',
              { class: 'question-row', href: `https://www.genrank.com/ko-kr/q/${encodeURIComponent(q.slug)}`, target: '_blank', rel: 'noopener noreferrer' },
              h('strong', { text: q.text }),
              h(
                'span',
                { class: 'question-row-meta' },
                q.intent ? h('span', { class: 'pill', text: INTENT_KO[q.intent] ?? q.intent }) : null,
                q.rankScore !== null ? h('span', { text: `질문 수요 점수 ${q.rankScore}` }) : null,
                q.naverPcSignals !== null ? h('span', { text: ` · 검색 신호(네이버 PC) ${q.naverPcSignals}` }) : null,
                q.weeksMeasured !== null ? h('span', { text: ` · ${q.weeksMeasured}주 측정` }) : null,
              ),
            ),
          ),
        ),
      ),
    ),
  );

  main.appendChild(
    h(
      'section',
      { class: 'card' },
      h('a', { class: 'btn btn-ghost btn-block', href: '#/', text: '← 지역별 돌봄 선택 노트로 가기' }),
      h('p', { class: 'muted small', text: '지역을 고르면 AI 6곳의 합의 결과와 상담 전 후보 3곳을 정리할 수 있어요.' }),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
