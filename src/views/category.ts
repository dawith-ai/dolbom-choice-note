import { DataError, loadCategorySnapshot, loadMeta } from '../data';
import type { CategorySnapshot, DomainDelta, Meta } from '../types';
import { h, modelShort, CITATION_TYPE_KO, INTENT_KO } from '../ui';
import { siteFooter, staleBanner, topBar, notFoundView } from './common';

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

export async function renderCategory(root: HTMLElement, key: string): Promise<void> {
  const meta: Meta = await loadMeta();
  const catMeta = meta.categories.find((c) => c.key === key);
  if (!catMeta) {
    root.replaceChildren(notFoundView('이 업종의 전국 자료가 없어요', '주소의 업종 이름을 확인하거나 지역 선택으로 돌아가 주세요.'));
    return;
  }
  let snap: CategorySnapshot;
  try {
    snap = await loadCategorySnapshot(key);
  } catch (error) {
    if (error instanceof DataError && error.status === 404) {
      root.replaceChildren(notFoundView('이 업종의 전국 자료가 없어요', '아직 전국 스냅샷이 만들어지지 않았어요.'));
      return;
    }
    throw error;
  }

  const models = [...meta.modelsNational].sort((a, b) => b.weight - a.weight);
  const modelName = (id: string) => {
    const m = models.find((x) => x.id === id);
    return m ? modelShort(m.id, m.name) : id;
  };

  const page = h('div', { class: 'page category-page' });
  page.appendChild(topBar(catMeta?.shortName ?? snap.name, `전국 인용 출처·질문 수요 · 측정 주 ${snap.weekStart}`, '#/'));

  const main = h('main', { class: 'region-main', id: 'main-content', tabindex: '-1' });

  // ---- hero
  main.appendChild(
    h(
      'section',
      { class: 'question-hero' },
      h('p', { class: 'eyebrow', text: `전국 ${snap.name} · 질문 ${snap.questions.length}개` }),
      h('h1', { class: 'question-text', text: `${catMeta?.shortName ?? snap.name} 전국 인용 출처와 질문 수요` }),
      h(
        'p',
        { class: 'question-lede' },
        '지역별 상담 시트와 같은 GenRank 한국 인덱스에서, 전국 단위로 응답이 근거로 링크한 인용 출처와 질문 검색 수요를 함께 봐요. 상담 전에 공공기관·목록 사이트 출처가 어디에 많이 쓰이는지 확인하는 데 써요.',
      ),
      h(
        'div',
        { class: 'week-stamp' },
        h('span', { class: 'week-chip', text: `측정 주 ${snap.weekStart}` }),
        h('span', { class: 'week-range', text: `방법론 v${snap.history.weeks.at(-1)?.methodologyVersion ?? meta.methodologyVersion ?? '-'}` }),
        h('span', { class: 'source-chip', text: '출처: GenRank.com' }),
      ),
      staleBanner(meta),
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
        h('span', { class: 'cite-meta', text: `${CITATION_TYPE_KO[d.type] ?? d.type} · 응답 중 ${d.responses}개 인용 · ${d.models}개 AI` }),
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
      h('span', { class: 'mover-text' }, h('strong', { text: d.domain }), h('small', { text: `${CITATION_TYPE_KO[d.type ?? 'other'] ?? d.type ?? '기타'} · ${d.responses}개 응답` })),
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
              : h('p', { class: 'muted small', text: '지난주와 비교해 두드러진 인용 변화가 없어요.' }),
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
      h('a', { class: 'btn btn-ghost btn-block', href: '#/', text: '← 지역별 돌봄 준비 시트로 가기' }),
      h('p', { class: 'muted small', text: '지역을 고르면 돌봄 조건별 원문 근거와 전화 상담 기록지를 만들 수 있어요.' }),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
