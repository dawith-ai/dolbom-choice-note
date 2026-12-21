import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMeta, cleanDashes, consensusTier, summarizeCategory, summarizeRegion, weekRange } from '../lib/transform.mjs';

const M = {
  gpt: 'openai/gpt-6-luna',
  claude: 'anthropic/claude-haiku-5.5',
  gemini: 'google/gemini-3.5-flash-lite',
  google: 'serpapi/google-ai-overview',
  naverBrief: 'serpapi/naver-ai-overview',
  naverTab: 'serpapi/naver-ai-mode',
};
const models = [
  { model_id: M.gpt, name: 'GPT-6 Luna', provider: 'OpenAI', weight: 0.18 },
  { model_id: M.claude, name: 'Claude Haiku 5.5', provider: 'Anthropic', weight: 0.13 },
  { model_id: M.gemini, name: 'Gemini 3.5 Flash-Lite', provider: 'Google', weight: 0.12 },
  { model_id: M.google, name: 'Google AI Overviews', provider: 'Google', weight: 0.13 },
  { model_id: M.naverBrief, name: 'Naver AI Briefing', provider: 'Naver', weight: 0.33 },
  { model_id: M.naverTab, name: 'Naver AI Tab', provider: 'Naver', weight: 0.11 },
];

const E1 = { id: 'e1', slug: 'medieum', name: '메디움강남요양병원' };
const E2 = { id: 'e2', slug: 'cheongdam', name: '청담힐요양병원' };
const E3 = { id: 'e3', slug: 'forest', name: '포레스트요양병원 강남' };
const E4 = { id: 'e4', slug: 'nature', name: '네이처요양병원' };

const WEEK = '2026-12-20';
const PREV = '2026-12-13';

function regionResults() {
  return {
    question: { id: 'q1', slug: 'services-care-senior--seoul-gangnam', text: '강남 요양병원 추천해 줘', status: 'active', region_id: 'r1', intent: 'best', categories: ['services-care-senior'] },
    week_start: WEEK,
    methodology_version: '7.2',
    models,
    responses: [
      { model_id: M.gpt, status: 'ok', measured_at: '2026-12-20T01:02:00Z', week_start: WEEK, route: 'api', response_text: '강남 요양병원 추천 \u2014 1. 메디움강남요양병원 2. 청담힐요양병원', entities: [{ ...E1, rank: 1 }, { ...E2, rank: 2 }], citations: [{ url: 'https://blog.naver.com/x/1', domain: 'blog.naver.com', title: '블로그', type: 'portal' }] },
      { model_id: M.claude, status: 'ok', measured_at: '2026-12-20T01:03:00Z', week_start: WEEK, route: 'api', response_text: '청담힐요양병원, 메디움강남요양병원, 포레스트요양병원 순으로 납습니다.', entities: [{ ...E2, rank: 1 }, { ...E1, rank: 2 }, { ...E3, rank: 3 }], citations: [{ url: 'https://blog.naver.com/y/2', domain: 'blog.naver.com', title: '블로그2', type: 'portal' }, { url: 'https://www.hira.or.kr/a', domain: 'hira.or.kr', title: '심평원', type: 'public' }] },
      { model_id: M.gemini, status: 'ok', measured_at: '2026-12-20T01:04:00Z', week_start: WEEK, route: 'api', response_text: '메디움강남요양병원을 우선 살펴보세요.', entities: [{ ...E1, rank: 1 }], citations: [{ url: 'https://blog.naver.com/z/3', domain: 'blog.naver.com', title: '블로그3', type: 'portal' }] },
      { model_id: M.google, status: 'ok', measured_at: '2026-12-20T01:05:00Z', week_start: WEEK, route: 'serp', response_text: '네이처요양병원과 메디움강남요양병원이 언급됩니다.', entities: [{ ...E4, rank: 1 }, { ...E1, rank: 3 }], citations: [{ url: 'https://www.hira.or.kr/b', domain: 'hira.or.kr', title: '심평원2', type: 'public' }] },
      { model_id: M.naverBrief, status: 'ok', measured_at: '2026-12-20T01:06:00Z', week_start: WEEK, route: 'serp', response_text: '청담힐요양병원이 추천됩니다.', entities: [{ ...E2, rank: 1 }], citations: [] },
      { model_id: M.naverTab, status: 'failed', measured_at: '2026-12-20T01:07:00Z', week_start: WEEK, route: 'serp', response_text: '', entities: [], citations: [] },
    ],
    cells_4w: {
      from_week: '2026-11-29',
      to_week: WEEK,
      cells: [
        { entity_id: 'e1', model_id: M.gpt, trials: 4, mentions: 4, mean_rank: 2.0, cited: null },
        { entity_id: 'e1', model_id: M.claude, trials: 4, mentions: 3, mean_rank: 1.5, cited: null },
        { entity_id: 'e1', model_id: M.gemini, trials: 4, mentions: 4, mean_rank: 2.5, cited: null },
        { entity_id: 'e1', model_id: M.google, trials: 4, mentions: 4, mean_rank: 3.0, cited: null },
        { entity_id: 'e1', model_id: M.naverBrief, trials: 4, mentions: 0, mean_rank: null, cited: null },
        { entity_id: 'e1', model_id: M.naverTab, trials: 4, mentions: 0, mean_rank: null, cited: null },
        { entity_id: 'e2', model_id: M.gpt, trials: 4, mentions: 4, mean_rank: 1.0, cited: null },
        { entity_id: 'e2', model_id: M.claude, trials: 4, mentions: 4, mean_rank: 1.5, cited: null },
        { entity_id: 'e2', model_id: M.gemini, trials: 4, mentions: 1, mean_rank: 3.0, cited: null },
        { entity_id: 'e2', model_id: M.google, trials: 4, mentions: 0, mean_rank: null, cited: null },
        { entity_id: 'e2', model_id: M.naverBrief, trials: 4, mentions: 4, mean_rank: 1.0, cited: null },
        { entity_id: 'e2', model_id: M.naverTab, trials: 4, mentions: 0, mean_rank: null, cited: null },
        { entity_id: 'e3', model_id: M.claude, trials: 4, mentions: 1, mean_rank: 2.0, cited: null },
        { entity_id: 'e4', model_id: M.google, trials: 4, mentions: 1, mean_rank: 1.0, cited: null },
        // retired surface in cells must be ignored
        { entity_id: 'e3', model_id: 'serpapi/google-ai-mode', trials: 4, mentions: 4, mean_rank: 1.0, cited: null },
      ],
    },
    entities: [E1, E2, E3, E4],
  };
}

function regionHistory() {
  const pts = [];
  // previous week: E1 named by 3 current surfaces + 1 retired surface (ignored)
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.gpt, mentioned: true, rank: 3 });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.claude, mentioned: true, rank: 2 });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.gemini, mentioned: false, rank: null });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.google, mentioned: true, rank: 1 });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.naverBrief, mentioned: false, rank: null });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: M.naverTab, mentioned: false, rank: null });
  pts.push({ week_start: PREV, entity_id: 'e1', model_id: 'serpapi/google-ai-mode', mentioned: true, rank: 1 });
  // this week top 10: E1 and E4 (E4 is new to the top 10)
  pts.push({ week_start: WEEK, entity_id: 'e1', model_id: M.gpt, mentioned: true, rank: 1 });
  pts.push({ week_start: WEEK, entity_id: 'e4', model_id: M.google, mentioned: true, rank: 1 });
  pts.push({ week_start: WEEK, entity_id: 'e3', model_id: M.claude, mentioned: true, rank: 3 });
  return { meta: {}, question: { slug: 'services-care-senior--seoul-gangnam', status: 'active' }, entities: [E1, E4], points: pts };
}

const region = { id: 'r1', slug: 'seoul-gangnam', name: '강남구', sidoName: '서울특별시', fullName: '서울특별시 강남구' };
const questionItem = {
  id: 'q1',
  slug: 'services-care-senior--seoul-gangnam',
  text: '강남 요양병원 추천해 줘',
  intent: 'best',
  status: 'active',
  rank: { score: 82.46 },
  signals: { naver_pc: 14 },
  weeks_measured: 9,
  gate: { published: true, entities: 4, models_agreeing: 6, weeks: 4 },
};

test('consensusTier ladder', () => {
  assert.equal(consensusTier(6), 'all');
  assert.equal(consensusTier(4), 'most');
  assert.equal(consensusTier(3), 'half');
  assert.equal(consensusTier(1), 'few');
  assert.equal(consensusTier(0), 'none');
});

test('weekRange ends on Saturday', () => {
  assert.deepEqual(weekRange('2026-12-20'), { start: '2026-12-20', end: '2026-12-26' });
});

test('summarizeRegion derives agreement, 4-week stats, history and citations', () => {
  const note = summarizeRegion({
    categoryKey: 'services-care-senior',
    region,
    questionItem,
    results: regionResults(),
    history: regionHistory(),
  });

  assert.equal(note.weekStart, WEEK);
  assert.equal(note.regionFullName, '서울특별시 강남구');
  assert.equal(note.entityCount, 4);
  assert.equal(note.question.rankScore, 82.46);
  assert.equal(note.models.length, 6);

  const e1 = note.candidates.find((c) => c.id === 'e1');
  const e2 = note.candidates.find((c) => c.id === 'e2');
  const e3 = note.candidates.find((c) => c.id === 'e3');
  const e4 = note.candidates.find((c) => c.id === 'e4');

  // this week agreement (failed surface Naver AI Tab mentioned nobody)
  assert.equal(e1.aiCountWeek, 4);
  assert.equal(e2.aiCountWeek, 3);
  assert.equal(e3.aiCountWeek, 1);
  assert.equal(e4.aiCountWeek, 1);

  // ranks this week
  assert.equal(e1.bestRankWeek, 1);
  assert.equal(e1.avgRankWeek, 1.8);
  assert.equal(e2.bestRankWeek, 1);

  // 4-week cells
  assert.equal(e1.trials4w, 24);
  assert.equal(e1.mentions4w, 15);
  assert.equal(e1.mentionRate4w, 0.625);
  assert.equal(e1.meanRank4w, 2.3);
  assert.equal(e1.aiCount4w, 4);
  assert.equal(e2.mentions4w, 13);
  assert.equal(e2.mentionRate4w, 0.542);
  assert.equal(e2.meanRank4w, 1.31);
  // retired surface is excluded from the 4-week numbers
  assert.equal(e3.mentions4w, 1);
  assert.equal(e3.aiCount4w, 1);

  // week over week (retired surface ignored in previous week too)
  assert.equal(e1.aiCountPrev, 3);
  assert.equal(e1.prevInTop10, true);
  assert.equal(e1.deltaAiCount, 1);
  assert.equal(e1.newInTop10, false);
  assert.equal(e2.aiCountPrev, null);
  assert.equal(e2.prevInTop10, false);
  assert.equal(e2.deltaAiCount, null);
  assert.equal(e4.newInTop10, true);
  assert.equal(e3.newInTop10, true);

  // weekly strips: missing week is marked inTop10:false, not zero
  const e4Weekly = e4.weekly;
  assert.equal(e4Weekly.length, 2);
  assert.deepEqual(e4Weekly[0], { weekStart: PREV, aiCount: null, avgRank: null, inTop10: false });
  assert.deepEqual(e4Weekly[1], { weekStart: WEEK, aiCount: 1, avgRank: 1, inTop10: true });

  // ordering: agreement → 4-week rate → 4-week mean rank (E4 1.0 beats E3 2.0)
  assert.deepEqual(note.candidates.map((c) => c.id), ['e1', 'e2', 'e4', 'e3']);
  assert.deepEqual(note.topCandidates, ['e1', 'e2', 'e4']);

  // citations aggregated across the six answers
  assert.equal(note.citations[0].domain, 'blog.naver.com');
  assert.equal(note.citations[0].responses, 3);
  assert.equal(note.citations[0].type, 'portal');
  assert.equal(note.citations[0].models.length, 3);
  assert.equal(note.citations[1].domain, 'hira.or.kr');
  assert.equal(note.citations[1].responses, 2);
  assert.equal(note.citationsSummary.domains, 2);
  assert.equal(note.citationsSummary.citedModels, 4);

  // movers
  assert.deepEqual(note.movers.up.map((m) => m.id), ['e1']);
  assert.deepEqual(note.movers.newToTop10.map((m) => m.id).sort(), ['e3', 'e4']);
  assert.equal(note.responsesSummary.find((r) => r.modelId === M.naverTab).status, 'failed');
});

test('cleanDashes removes em/en dash and horizontal bar from displayed text', () => {
  assert.equal(cleanDashes('메디움강남요양병원 \u2014 1위'), '메디움강남요양병원 · 1위');
  assert.equal(cleanDashes('A \u2013 B \u2015 C'), 'A · B · C');
  assert.equal(cleanDashes('대시 없음: 1위'), '대시 없음: 1위');
  assert.equal(cleanDashes(null), null);
});

test('same-week raw responses match the derived agreement count and per-model ranks', () => {
  const note = summarizeRegion({
    categoryKey: 'services-care-senior',
    region,
    questionItem,
    results: regionResults(),
    history: regionHistory(),
  });

  assert.equal(note.responses.length, 6);
  assert.ok(note.responses.every((r) => r.weekStart === WEEK), '모든 원문 응답이 같은 측정 주');
  const gpt = note.responses.find((r) => r.modelId === M.gpt);
  assert.equal(gpt.status, 'ok');
  assert.equal(gpt.measuredAt, '2026-12-20T01:02:00Z');
  assert.equal(gpt.text, '강남 요양병원 추천 · 1. 메디움강남요양병원 2. 청담힐요양병원', '원문 줄표를 가운뎃점으로 표시');
  assert.deepEqual(gpt.entities.map((e) => [e.id, e.rank]), [['e1', 1], ['e2', 2]]);
  assert.equal(gpt.citations[0].url, 'https://blog.naver.com/x/1');
  assert.equal(note.responses.find((r) => r.modelId === M.naverTab).text, '');

  // 화면의 합의 수 = 같은 주 원문 응답에서 다시 센 수 (후보 전수)
  for (const c of note.candidates) {
    const counted = note.responses.filter((r) => r.status === 'ok' && r.entities.some((e) => e.id === c.id)).length;
    assert.equal(counted, c.aiCountWeek, `${c.name}: 원문 응답에서 다시 센 수가 화면 합의 수와 같아야 함`);
  }
  // AI별 이번 주 순위 = 그 모델의 원문 언급 중 가장 앞 순위
  for (const c of note.candidates) {
    for (const m of note.models) {
      const ranks = note.responses
        .filter((r) => r.modelId === m.id && r.status === 'ok')
        .flatMap((r) => r.entities.filter((e) => e.id === c.id && e.rank !== null).map((e) => e.rank));
      const expected = ranks.length ? Math.min(...ranks) : null;
      const pm = c.perModel.find((p) => p.modelId === m.id);
      assert.equal(pm.rankWeek, expected, `${c.name} · ${m.id} 순위`);
    }
  }
  // 응답 요약은 같은 원문 목록에서 나온다
  for (const s of note.responsesSummary) {
    const raw = note.responses.find((r) => r.modelId === s.modelId);
    assert.equal(s.status, raw.status);
    assert.equal(s.entityCount, raw.entities.length);
    assert.equal(s.citationCount, raw.citations.length);
  }
});

const categoryQuestions = {
  category: { key: 'services-care-senior', name_ko: '요양원 및 요양병원' },
  total: 2,
  questions: [
    { id: 'q-b', slug: 'q-b', text: '질문 B', intent: 'best', status: 'active', rank: { score: 44.7 }, signals: { naver_pc: 3 }, weeks_measured: 9 },
    { id: 'q-retired', slug: 'q-old', text: '은퇴', status: 'retired', rank: { score: 99 }, weeks_measured: 1 },
    { id: 'q-a', slug: 'q-a', text: '질문 A', intent: 'transactional', status: 'active', rank: { score: 99.13 }, signals: { naver_pc: 50 }, weeks_measured: 9 },
  ],
};

function citationDomain(domain, type, responses) {
  return {
    domain,
    type,
    responses,
    questions: 3,
    models: 2,
    by_model: [
      { model_id: M.gpt, responses: 1, questions: 1, answers: 7 },
      { model_id: M.naverBrief, responses: responses - 1, questions: 2, answers: 7 },
    ],
    urls: [{ url: `https://${domain}/p`, title: `${domain} page`, responses: 1 }],
  };
}

const citationsThisWeek = {
  week_start: WEEK,
  weeks: [WEEK, PREV, '2026-12-06'],
  answers: [
    { model_id: M.gpt, asked: 7, answers: 7, cited_answers: 6 },
    { model_id: M.naverBrief, asked: 7, answers: 7, cited_answers: 7 },
  ],
  types: [
    { type: 'portal', by_model: [{ model_id: M.gpt, responses: 0, questions: 0, answers: 7 }, { model_id: M.naverBrief, responses: 6, questions: 6, answers: 7 }] },
    { type: 'public', by_model: [{ model_id: M.gpt, responses: 3, questions: 3, answers: 7 }, { model_id: M.naverBrief, responses: 0, questions: 0, answers: 7 }] },
  ],
  domains: [citationDomain('blog.naver.com', 'portal', 15), citationDomain('hira.or.kr', 'public', 5), citationDomain('new-site.kr', 'other', 2)],
};

const citationsPrevWeek = {
  week_start: PREV,
  domains: [citationDomain('blog.naver.com', 'portal', 16), citationDomain('old-site.kr', 'other', 4)],
};

const rankings = {
  week_start: WEEK,
  previous_week: PREV,
  total: 3,
  rankings: [
    { id: 'a', slug: 'kb', name: 'KB골든라이프케어', rank: 1, previous_rank: 4, score: 43.3 },
    { id: 'b', slug: 'sol', name: '쏠라체 홈 미사', rank: 2, previous_rank: 5, score: 41.4 },
    { id: 'c', slug: 'hey', name: '헤이리너싱홈', rank: 3, previous_rank: 2, score: 37.9 },
  ],
};

const history = {
  weeks: [
    { week_start: '2026-11-29', methodology_version: '4.3' },
    { week_start: '2026-12-06', methodology_version: '7.0' },
    { week_start: PREV, methodology_version: '7.1' },
    { week_start: WEEK, methodology_version: '7.2' },
  ],
  entities: [
    { id: 'a', slug: 'kb', name: 'KB골든라이프케어', current_rank: 1 },
    { id: 'b', slug: 'sol', name: '쏠라체 홈 미사', current_rank: 2 },
  ],
  points: [
    { week_start: '2026-11-29', entity_id: 'a', rank: 3, score: 20 },
    { week_start: '2026-12-06', entity_id: 'a', rank: 3, score: 21 },
    { week_start: PREV, entity_id: 'a', rank: 4, score: 22 },
    { week_start: WEEK, entity_id: 'a', rank: 1, score: 43.3 },
    { week_start: WEEK, entity_id: 'b', rank: 2, score: 41.4 },
  ],
};

test('summarizeCategory keeps active questions, citation movers and history', () => {
  const snap = summarizeCategory({
    categoryKey: 'services-care-senior',
    name: '요양원 및 요양병원',
    nameEn: 'Senior Care & Nursing Homes',
    weekStart: WEEK,
    questionsResponse: categoryQuestions,
    citationsResponse: citationsThisWeek,
    prevCitationsResponse: citationsPrevWeek,
    rankingsResponse: rankings,
    historyResponse: history,
  });

  assert.deepEqual(snap.questions.map((q) => q.slug), ['q-a', 'q-b']);
  assert.equal(snap.questions[0].rankScore, 99.13);
  assert.equal(snap.citations.weekStart, WEEK);
  assert.equal(snap.citations.domains[0].domain, 'blog.naver.com');
  assert.equal(snap.citationMovers.prevWeekStart, PREV);
  assert.deepEqual(snap.citationMovers.newDomains.map((d) => d.domain), ['hira.or.kr', 'new-site.kr']);
  assert.equal(snap.citationMovers.down[0].domain, 'blog.naver.com');
  assert.equal(snap.citationMovers.down[0].delta, -1);
  assert.deepEqual(snap.citationMovers.dropped.map((d) => d.domain), ['old-site.kr']);
  assert.equal(snap.rankings[0].previousRank, 4);
  assert.deepEqual(snap.history.entities[0].ranks, [3, 3, 4, 1]);
  assert.deepEqual(snap.history.entities[1].ranks, [null, null, null, 2]);
  assert.equal(snap.history.weeks.at(-1).methodologyVersion, '7.2');
});

test('buildMeta builds the site index and cross-region movers', () => {
  const note = summarizeRegion({
    categoryKey: 'services-care-senior',
    region,
    questionItem,
    results: regionResults(),
    history: regionHistory(),
  });
  note.candidates = note.candidates.filter((c) => c.id !== 'e3'); // keep only the three ranked ones
  const snap = summarizeCategory({
    categoryKey: 'services-care-senior',
    name: '요양원 및 요양병원',
    nameEn: 'Senior Care & Nursing Homes',
    weekStart: WEEK,
    questionsResponse: categoryQuestions,
    citationsResponse: citationsThisWeek,
    prevCitationsResponse: citationsPrevWeek,
    rankingsResponse: rankings,
    historyResponse: history,
  });
  snap.brandCount = 249;
  snap.regionalQuestionCount = 52;

  const meta = buildMeta({
    generatedAt: '2026-12-21T00:00:00.000Z',
    weekStart: WEEK,
    methodologyVersion: '7.2',
    apiVersion: 'v2',
    modelsRegional: models,
    modelsNational: models,
    categories: [{ ...snap, key: 'services-care-senior', name: '요양원 및 요양병원', shortName: '요양원·요양병원', tagline: 't', emoji: '🏥' }],
    regionNotes: [note],
    nationalOnly: [],
  });

  assert.equal(meta.weekStart, WEEK);
  assert.equal(meta.weekEnd, '2026-12-26');
  assert.equal(meta.regionCount, 1);
  const cat = meta.categories[0];
  assert.equal(cat.regionCount, 1);
  assert.equal(cat.regions[0].fullName, '서울특별시 강남구');
  assert.equal(cat.regions[0].topName, '메디움강남요양병원');
  assert.equal(cat.regions[0].topAiCount, 4);
  assert.equal(cat.leaders[0].name, 'KB골든라이프케어');
  assert.equal(meta.movers[0].name, '메디움강남요양병원');
  assert.equal(meta.movers[0].deltaAiCount, 1);
});
