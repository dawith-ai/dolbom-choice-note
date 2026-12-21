// Pure transforms from GenRank API responses to the static snapshot files
// the website reads. Every number shown on the site is produced here; the
// browser never calls the GenRank API and never sees the API key.
//
// Derived figures ("우리 계산"): agreement counts, 4-week mention rate,
// average rank, week-over-week change. Raw counts (trials, mentions, answers)
// come from the API as published. Derived figures are never labelled as
// GenRank.com's own findings.

export const DERIVED_METRIC_NOTE = '우리 계산(GenRank.com 원수치 기반)';

// AI 응답 원문·기관 이름·인용 제목에 남는 긴 줄표(em dash, en dash, horizontal bar)는
// im-not-ai 기준에 따라 표시용으로 가운뎃점(·)으로 바꾼다.
const DASH_GAP_RE = /\s*[\u2014\u2013\u2015]\s*/g;
const MAX_RESPONSE_CHARS = 8000;

export function cleanDashes(value) {
  if (typeof value !== 'string') return value;
  return value.replace(DASH_GAP_RE, ' · ').replace(/ {2,}/g, ' ').trim();
}

function summarizeRawResponse(r, weekStart) {
  const rawText = typeof r.response_text === 'string' ? r.response_text : '';
  const cleaned = cleanDashes(rawText);
  const truncated = cleaned.length > MAX_RESPONSE_CHARS;
  return {
    modelId: r.model_id,
    status: r.status ?? 'unknown',
    weekStart: r.week_start ?? weekStart,
    measuredAt: r.measured_at ?? null,
    route: r.route ?? null,
    text: truncated ? `${cleaned.slice(0, MAX_RESPONSE_CHARS)}…` : cleaned,
    truncated,
    entities: (r.entities ?? []).map((e) => ({ id: e.id, name: cleanDashes(e.name ?? ''), rank: e.rank ?? null })),
    citations: (r.citations ?? []).map((c) => ({
      url: c.url ?? null,
      domain: cleanDashes(c.domain ?? null),
      title: c.title ? cleanDashes(c.title) : null,
      type: c.type ?? null,
    })),
  };
}

const round = (value, digits = 2) => {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function consensusTier(aiCountWeek) {
  if (aiCountWeek >= 6) return 'all';
  if (aiCountWeek >= 4) return 'most';
  if (aiCountWeek >= 3) return 'half';
  if (aiCountWeek >= 1) return 'few';
  return 'none';
}

function normalizeModels(models) {
  return (models ?? []).map((m) => ({
    id: m.model_id,
    name: m.name,
    provider: m.provider,
    weight: m.weight,
    effectiveFrom: m.effective_from ?? null,
  }));
}

/**
 * Region note: one regional question (e.g. services-care-senior--seoul-gangnam).
 * Inputs are the raw API responses for that question.
 */
export function summarizeRegion({ categoryKey, region, questionItem, results, history }) {
  const weekStart = results.week_start;
  const models = normalizeModels(results.models);
  const modelIds = models.map((m) => m.id);
  const panel = new Set(modelIds);

  const entityMap = new Map();
  for (const e of results.entities ?? []) entityMap.set(e.id, { id: e.id, name: e.name });

  // --- this week: which of the six AI surfaces named the entity, and at which rank
  const weekRanks = new Map(); // entityId -> Map(modelId -> rank)
  const citationMap = new Map(); // domain -> aggregated citation info
  const responsesSummary = [];
  const rawResponses = [];
  for (const r of results.responses ?? []) {
    responsesSummary.push({
      modelId: r.model_id,
      status: r.status,
      entityCount: (r.entities ?? []).length,
      citationCount: (r.citations ?? []).length,
    });
    rawResponses.push(summarizeRawResponse(r, weekStart));
    if (r.status !== 'ok') continue;
    for (const e of r.entities ?? []) {
      if (!entityMap.has(e.id)) entityMap.set(e.id, { id: e.id, name: e.name });
      const perModel = weekRanks.get(e.id) ?? new Map();
      const previous = perModel.get(r.model_id);
      perModel.set(r.model_id, previous === undefined ? e.rank : Math.min(previous, e.rank));
      weekRanks.set(e.id, perModel);
    }
    const seenDomains = new Set();
    for (const c of r.citations ?? []) {
      if (!c.domain) continue;
      let d = citationMap.get(c.domain);
      if (!d) {
        d = { domain: c.domain, type: c.type ?? null, responses: 0, models: new Set(), url: c.url ?? null, title: c.title ?? null };
        citationMap.set(c.domain, d);
      }
      if (!seenDomains.has(c.domain)) {
        d.responses += 1;
        seenDomains.add(c.domain);
      }
      d.models.add(r.model_id);
      if (!d.url && c.url) {
        d.url = c.url;
        d.title = c.title ?? null;
      }
      if (!d.type && c.type) d.type = c.type;
    }
  }

  // --- last four weeks per model (cells_4w)
  const cells = new Map(); // entityId -> {trials, mentions, rankWeighted, modelsMentioning, perModel: Map}
  for (const c of results.cells_4w?.cells ?? []) {
    if (!panel.has(c.model_id)) continue;
    let agg = cells.get(c.entity_id);
    if (!agg) {
      agg = { trials: 0, mentions: 0, rankWeighted: 0, modelsMentioning: 0, perModel: new Map() };
      cells.set(c.entity_id, agg);
    }
    agg.trials += c.trials ?? 0;
    agg.mentions += c.mentions ?? 0;
    if ((c.mentions ?? 0) > 0) {
      agg.modelsMentioning += 1;
      if (c.mean_rank !== null && c.mean_rank !== undefined) agg.rankWeighted += c.mean_rank * c.mentions;
    }
    agg.perModel.set(c.model_id, { trials: c.trials ?? 0, mentions: c.mentions ?? 0, meanRank: c.mean_rank ?? null });
  }

  // --- weekly history: only the top 10 entities of each week are returned by the API
  const points = history?.points ?? [];
  const historyWeeks = [...new Set(points.map((p) => p.week_start))].sort();
  const histByWeek = new Map(); // week -> Map(entityId -> Map(modelId -> point))
  for (const p of points) {
    if (p.model_id && !panel.has(p.model_id)) continue; // retired surfaces are ignored
    if (!histByWeek.has(p.week_start)) histByWeek.set(p.week_start, new Map());
    const week = histByWeek.get(p.week_start);
    if (!week.has(p.entity_id)) week.set(p.entity_id, new Map());
    week.get(p.entity_id).set(p.model_id ?? 'cross', p);
  }
  const prevWeek = historyWeeks.filter((w) => w < weekStart).slice(-1)[0] ?? null;
  const latestTop10 = histByWeek.get(weekStart) ?? new Map();
  const prevTop10 = prevWeek ? histByWeek.get(prevWeek) ?? new Map() : new Map();

  const candidates = [];
  for (const ent of entityMap.values()) {
    const ranks = weekRanks.get(ent.id) ?? new Map();
    const rankValues = [...ranks.values()];
    const aiCountWeek = ranks.size;
    const avgRankWeek = rankValues.length ? round(rankValues.reduce((a, b) => a + b, 0) / rankValues.length, 1) : null;
    const bestRankWeek = rankValues.length ? Math.min(...rankValues) : null;

    const cell = cells.get(ent.id);
    const trials4w = cell?.trials ?? 0;
    const mentions4w = cell?.mentions ?? 0;
    const aiCount4w = cell?.modelsMentioning ?? 0;
    const mentionRate4w = trials4w > 0 ? round(mentions4w / trials4w, 3) : null;
    const meanRank4w = mentions4w > 0 ? round(cell.rankWeighted / mentions4w, 2) : null;

    const prevEntry = prevWeek ? prevTop10.get(ent.id) : null;
    let aiCountPrev = null;
    if (prevEntry) {
      aiCountPrev = [...prevEntry.values()].filter((p) => p.mentioned).length;
    }
    const deltaAiCount = aiCountPrev === null ? null : aiCountWeek - aiCountPrev;
    const newInTop10 = latestTop10.has(ent.id) && !prevTop10.has(ent.id);

    const perModel = models.map((m) => {
      const cm = cell?.perModel.get(m.id);
      const prevPoint = prevEntry?.get(m.id);
      return {
        modelId: m.id,
        rankWeek: ranks.get(m.id) ?? null,
        mentions4w: cm?.mentions ?? 0,
        trials4w: cm?.trials ?? 0,
        meanRank4w: cm && cm.mentions > 0 ? round(cm.meanRank, 2) : null,
        mentionedPrev: prevPoint ? Boolean(prevPoint.mentioned) : null,
      };
    });

    const weekly = historyWeeks.map((w) => {
      const em = w === weekStart ? null : histByWeek.get(w)?.get(ent.id);
      if (w === weekStart) {
        return { weekStart: w, aiCount: aiCountWeek, avgRank: avgRankWeek, inTop10: latestTop10.has(ent.id) };
      }
      if (!em) return { weekStart: w, aiCount: null, avgRank: null, inTop10: false };
      let count = 0;
      let sum = 0;
      for (const p of em.values()) {
        if (p.mentioned) {
          count += 1;
          if (p.rank !== null && p.rank !== undefined) sum += p.rank;
        }
      }
      return { weekStart: w, aiCount: count, avgRank: count ? round(sum / count, 1) : null, inTop10: true };
    });

    candidates.push({
      id: ent.id,
      name: ent.name,
      aiCountWeek,
      aiCountPrev,
      deltaAiCount,
      prevInTop10: Boolean(prevEntry),
      newInTop10,
      aiCount4w,
      mentions4w,
      trials4w,
      mentionRate4w,
      meanRank4w,
      avgRankWeek,
      bestRankWeek,
      consensus: consensusTier(aiCountWeek),
      perModel,
      weekly,
    });
  }

  candidates.sort((a, b) => {
    if (b.aiCountWeek !== a.aiCountWeek) return b.aiCountWeek - a.aiCountWeek;
    const ra = a.mentionRate4w ?? -1;
    const rb = b.mentionRate4w ?? -1;
    if (rb !== ra) return rb - ra;
    const ma = a.meanRank4w ?? Number.POSITIVE_INFINITY;
    const mb = b.meanRank4w ?? Number.POSITIVE_INFINITY;
    if (ma !== mb) return ma - mb;
    if (b.mentions4w !== a.mentions4w) return b.mentions4w - a.mentions4w;
    return a.name.localeCompare(b.name, 'ko');
  });

  const topCandidates = candidates.filter((c) => c.aiCountWeek >= 1).slice(0, 3).map((c) => c.id);

  const citations = [...citationMap.values()]
    .map((d) => ({
      domain: d.domain,
      type: d.type,
      responses: d.responses,
      models: [...d.models].sort((a, b) => modelIds.indexOf(a) - modelIds.indexOf(b)),
      url: d.url,
      title: d.title,
    }))
    .sort((a, b) => b.responses - a.responses || a.domain.localeCompare(b.domain))
    .slice(0, 12);

  const brief = (c) => ({
    id: c.id,
    name: c.name,
    aiCountWeek: c.aiCountWeek,
    aiCountPrev: c.aiCountPrev,
    deltaAiCount: c.deltaAiCount,
    newInTop10: c.newInTop10,
  });
  const movers = {
    up: candidates
      .filter((c) => c.deltaAiCount !== null && c.deltaAiCount > 0)
      .sort((a, b) => b.deltaAiCount - a.deltaAiCount || b.aiCountWeek - a.aiCountWeek)
      .slice(0, 3)
      .map(brief),
    down: candidates
      .filter((c) => c.deltaAiCount !== null && c.deltaAiCount < 0)
      .sort((a, b) => a.deltaAiCount - b.deltaAiCount)
      .slice(0, 3)
      .map(brief),
    newToTop10: candidates.filter((c) => c.newInTop10).slice(0, 4).map(brief),
  };

  return {
    category: categoryKey,
    regionId: region.id,
    regionSlug: region.slug,
    regionName: region.name,
    regionFullName: region.fullName,
    sidoName: region.sidoName,
    weekStart,
    methodologyVersion: results.methodology_version ?? null,
    question: {
      slug: questionItem.slug,
      text: questionItem.text,
      intent: questionItem.intent ?? null,
      rankScore: questionItem.rank?.score ?? null,
      naverPcSignals: questionItem.signals?.naver_pc ?? null,
      gate: questionItem.gate
        ? { published: questionItem.gate.published, entities: questionItem.gate.entities, weeks: questionItem.gate.weeks }
        : null,
      weeksMeasured: questionItem.weeks_measured ?? null,
    },
    models,
    entityCount: entityMap.size,
    candidates,
    topCandidates,
    citations,
    citationsSummary: {
      domains: citationMap.size,
      citedModels: new Set([...citationMap.values()].flatMap((d) => [...d.models])).size,
    },
    movers,
    responsesSummary,
    responses: rawResponses,
  };
}

/**
 * National category view: national questions, citations (this week / last week),
 * national rankings with previous_rank, and 4-week history of the top 10.
 */
export function summarizeCategory({
  categoryKey,
  name,
  nameEn,
  weekStart,
  questionsResponse,
  citationsResponse,
  prevCitationsResponse,
  rankingsResponse,
  historyResponse,
}) {
  const questions = (questionsResponse.questions ?? [])
    .filter((q) => q.status === 'active')
    .map((q) => ({
      slug: q.slug,
      text: q.text,
      intent: q.intent ?? null,
      rankScore: q.rank?.score ?? null,
      naverPcSignals: q.signals?.naver_pc ?? null,
      weeksMeasured: q.weeks_measured ?? null,
    }))
    .sort((a, b) => (b.rankScore ?? -1) - (a.rankScore ?? -1));

  const citations = {
    weekStart: citationsResponse.week_start ?? weekStart,
    weeks: (citationsResponse.weeks ?? []).slice(0, 8),
    answers: (citationsResponse.answers ?? []).map((a) => ({
      modelId: a.model_id,
      asked: a.asked,
      answers: a.answers,
      citedAnswers: a.cited_answers,
    })),
    types: (citationsResponse.types ?? []).map((t) => ({
      type: t.type,
      byModel: (t.by_model ?? []).map((b) => ({ modelId: b.model_id, responses: b.responses })),
    })),
    domains: (citationsResponse.domains ?? []).map((d) => ({
      domain: d.domain,
      type: d.type,
      responses: d.responses,
      questions: d.questions,
      models: d.models,
      byModel: (d.by_model ?? []).map((b) => ({
        modelId: b.model_id,
        responses: b.responses,
        questions: b.questions,
        answers: b.answers,
      })),
      urls: (d.urls ?? []).map((u) => ({ url: u.url, title: u.title, responses: u.responses })),
    })),
  };

  const prevDomains = (prevCitationsResponse?.domains ?? []).map((d) => ({
    domain: d.domain,
    type: d.type,
    responses: d.responses,
  }));
  const prevByDomain = new Map(prevDomains.map((d) => [d.domain, d.responses]));
  const curByDomain = new Map(citations.domains.map((d) => [d.domain, d.responses]));
  const citationMovers = {
    prevWeekStart: prevCitationsResponse?.week_start ?? null,
    newDomains: citations.domains
      .filter((d) => !prevByDomain.has(d.domain))
      .slice(0, 5)
      .map((d) => ({ domain: d.domain, type: d.type, responses: d.responses })),
    up: citations.domains
      .map((d) => ({ domain: d.domain, type: d.type, responses: d.responses, delta: prevByDomain.has(d.domain) ? d.responses - prevByDomain.get(d.domain) : null }))
      .filter((d) => d.delta !== null && d.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3),
    down: citations.domains
      .map((d) => ({ domain: d.domain, type: d.type, responses: d.responses, delta: prevByDomain.has(d.domain) ? d.responses - prevByDomain.get(d.domain) : null }))
      .filter((d) => d.delta !== null && d.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 3),
    dropped: prevDomains
      .filter((d) => !curByDomain.has(d.domain))
      .slice(0, 3)
      .map((d) => ({ domain: d.domain, type: d.type, responses: d.responses })),
  };

  const rankings = (rankingsResponse.rankings ?? []).slice(0, 30).map((r) => ({
    rank: r.rank,
    previousRank: r.previous_rank ?? null,
    name: r.name,
    id: r.id,
    slug: r.slug,
    score: r.score ?? null,
  }));

  const historyWeeks = (historyResponse.weeks ?? []).map((w) => ({
    weekStart: w.week_start,
    methodologyVersion: w.methodology_version ?? null,
  }));
  const pointsByEntity = new Map();
  for (const p of historyResponse.points ?? []) {
    if (!pointsByEntity.has(p.entity_id)) pointsByEntity.set(p.entity_id, new Map());
    pointsByEntity.get(p.entity_id).set(p.week_start, p.rank ?? null);
  }
  const history = {
    weeks: historyWeeks,
    entities: (historyResponse.entities ?? []).map((e) => ({
      id: e.id,
      name: e.name,
      currentRank: e.current_rank ?? null,
      ranks: historyWeeks.map((w) => pointsByEntity.get(e.id)?.get(w.weekStart) ?? null),
    })),
  };

  return {
    key: categoryKey,
    name,
    nameEn,
    weekStart,
    questions,
    citations,
    citationMovers,
    rankings,
    history,
  };
}

/** Week label helpers · GenRank weeks start Sunday 00:00 KST. */
export function weekRange(weekStart) {
  const start = new Date(`${weekStart}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86400000);
  return { start: weekStart, end: end.toISOString().slice(0, 10) };
}

/**
 * Site index (meta.json): everything the home screen and region picker need.
 */
export function buildMeta({
  generatedAt,
  weekStart,
  methodologyVersion,
  apiVersion,
  modelsRegional,
  modelsNational,
  categories,
  regionNotes,
  nationalOnly,
}) {
  const regionCounts = new Map();
  for (const note of regionNotes) {
    regionCounts.set(note.category, (regionCounts.get(note.category) ?? 0) + 1);
  }
  const notesByCategory = new Map();
  for (const note of regionNotes) {
    if (!notesByCategory.has(note.category)) notesByCategory.set(note.category, []);
    notesByCategory.get(note.category).push(note);
  }

  const metaCategories = categories.map((cat) => {
    const notes = notesByCategory.get(cat.key) ?? [];
    const regions = notes
      .map((note) => {
        const top = note.candidates.find((c) => c.id === note.topCandidates[0]) ?? note.candidates[0] ?? null;
        return {
          id: note.regionId,
          slug: note.regionSlug,
          name: note.regionName,
          fullName: note.regionFullName,
          sidoName: note.sidoName,
          questionText: note.question.text,
          entityCount: note.entityCount,
          topName: top?.name ?? null,
          topAiCount: top?.aiCountWeek ?? null,
          topMentionRate: top?.mentionRate4w ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));

    return {
      key: cat.key,
      name: cat.name,
      shortName: cat.shortName,
      nameEn: cat.nameEn,
      tagline: cat.tagline,
      emoji: cat.emoji,
      nationalQuestionCount: cat.questions.length,
      brandCount: cat.brandCount ?? null,
      regionCount: regions.length,
      leaders: cat.rankings.slice(0, 3).map((r) => ({ rank: r.rank, name: r.name, previousRank: r.previousRank })),
      topDomains: cat.citations.domains.slice(0, 4).map((d) => ({ domain: d.domain, type: d.type, responses: d.responses })),
      regions,
    };
  });

  // "이번 주 가장 많이 오른 곳" · biggest week-over-week gains across every region note.
  const movers = [];
  for (const note of regionNotes) {
    for (const c of note.candidates) {
      if (c.deltaAiCount !== null && c.deltaAiCount > 0) {
        movers.push({
          category: note.category,
          regionSlug: note.regionSlug,
          regionName: note.regionFullName,
          name: c.name,
          aiCountWeek: c.aiCountWeek,
          aiCountPrev: c.aiCountPrev,
          deltaAiCount: c.deltaAiCount,
          newInTop10: c.newInTop10,
        });
      }
    }
  }
  movers.sort((a, b) => b.deltaAiCount - a.deltaAiCount || b.aiCountWeek - a.aiCountWeek);

  return {
    source: 'GenRank.com',
    sourceUrl: 'https://www.genrank.com/ko-kr',
    apiVersion: apiVersion ?? 'v2',
    generatedAt,
    weekStart,
    weekEnd: weekRange(weekStart).end,
    methodologyVersion,
    modelsRegional,
    modelsNational,
    categories: metaCategories,
    nationalOnly,
    regionCount: regionNotes.length,
    movers: movers.slice(0, 6),
  };
}
