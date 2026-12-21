#!/usr/bin/env node
// GenRank.com API v2 → static weekly snapshot for 돌봄 선택 노트.
//
// Run:  GENRANK_API_KEY=... node scripts/snapshot.mjs
// Env :  GENRANK_API_KEY (required), GENRANK_CACHE_DIR (optional), GENRANK_MAX_SECONDS (optional)
// Flags: --fresh  ignore the short-lived response cache
//        --max-seconds=N  stop cleanly (exit 75) after N seconds; re-run to continue
//
// The API key never appears in output, logs, or generated files.

import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GenrankClient, BudgetExceeded } from './lib/genrank.mjs';
import { CATEGORIES, NATIONAL_ONLY_KEYS, SNAPSHOT_WEEKS, SOURCE_NAME } from './lib/config.mjs';
import { summarizeCategory, summarizeRegion, buildMeta } from './lib/transform.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = { fresh: false, maxSeconds: Number(process.env.GENRANK_MAX_SECONDS ?? 0) || 0, allowSunday: false };
  for (const arg of argv) {
    if (arg === '--fresh') out.fresh = true;
    else if (arg === '--allow-sunday') out.allowSunday = true;
    else if (arg.startsWith('--max-seconds=')) out.maxSeconds = Number(arg.split('=')[1]);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const log = (line) => process.stderr.write(line + '\n');

function kstNow() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}

function latestCompletedWeek(runsResponse) {
  const completed = (runsResponse.runs ?? [])
    .filter((r) => r.status === 'completed')
    .map((r) => r.week_start)
    .sort();
  return completed.at(-1) ?? null;
}

async function main() {
  // GenRank's Sunday (KST) is the weekly measurement day: the development key
  // drops to the basic 10/min · 100/day limits. Never collect on a Sunday.
  if (kstNow().getUTCDay() === 0 && !args.allowSunday) {
    log('오늘은 일요일(KST)입니다. 주간 측정일에는 한도가 기본값으로 내려가므로 스냅샷을 수집하지 않습니다.');
    return 0;
  }

  const client = new GenrankClient({
    cacheDir: process.env.GENRANK_CACHE_DIR ?? path.join(ROOT, '.cache/genrank'),
    maxSeconds: args.maxSeconds,
    fresh: args.fresh,
  });

  // 1) Which week is complete?
  const runsNational = await client.get('/runs', { language: 'ko', weeks: 3 });
  const runsRegional = await client.get('/runs', { language: 'ko', scope: 'regional', weeks: 3 });
  const weekStart = latestCompletedWeek(runsRegional) ?? latestCompletedWeek(runsNational);
  if (!weekStart) throw new Error('완료된 측정 주를 찾지 못했습니다 (/runs).');
  if (latestCompletedWeek(runsNational) !== weekStart) {
    log(`알림: 전국 최신 완료 주(${latestCompletedWeek(runsNational)})와 지역 최신 완료 주(${weekStart})가 다릅니다. 지역 기준 주로 진행합니다.`);
  }
  log(`측정 주: ${weekStart} (regional & national completed)`);

  // 2) Panels, regions, categories
  const modelsRegionalRaw = await client.get('/models', { language: 'ko', scope: 'regional' });
  const modelsNationalRaw = await client.get('/models', { language: 'ko' });
  const regionsRaw = await client.get('/regions', { language: 'ko' });
  const categoriesRaw = await client.get('/categories', { language: 'ko', limit: 1000 });

  const pickModels = (res) =>
    (res.models ?? []).map((m) => ({ id: m.model_id, name: m.name, provider: m.provider, weight: m.weight, effectiveFrom: m.effective_from ?? null }));
  const modelsRegional = pickModels(modelsRegionalRaw);
  const modelsNational = pickModels(modelsNationalRaw);

  const regionById = new Map((regionsRaw.regions ?? []).map((r) => [r.id, r]));
  const regionInfo = (r) => {
    const parent = r.parent_id ? regionById.get(r.parent_id) : null;
    const sidoName = parent ? parent.name_ko : r.name_ko;
    const fullName = parent ? `${parent.name_ko} ${r.name_ko}` : r.name_ko;
    return { id: r.id, slug: r.slug, name: r.name_ko, sidoName, fullName };
  };

  const categoryMetaByKey = new Map((categoriesRaw.categories ?? []).map((c) => [c.key, c]));

  const nationalOnly = NATIONAL_ONLY_KEYS.map(({ key, name }) => {
    const c = categoryMetaByKey.get(key);
    return {
      key,
      name: c?.name_ko ?? name,
      nationalQuestions: c?.questions ?? null,
      regionalQuestions: c?.regional_questions ?? 0,
      brands: c?.brands ?? null,
      note: 'GenRank 한국 인덱스에 지역별 질문이 아직 없어 이 노트에서는 전국 단위로만 측정됩니다.',
    };
  });

  const categorySummaries = [];
  const regionNotes = [];

  for (const category of CATEGORIES) {
    const meta = categoryMetaByKey.get(category.key);
    log(`\n=== ${category.key} (${meta?.name_ko ?? category.name}) ===`);

    // --- national level
    const questionsResponse = await client.get(`/categories/${category.key}/questions`, { language: 'ko', limit: 200 });
    const citationsResponse = await client.get(`/categories/${category.key}/citations`, { language: 'ko', limit: 20, urls: 3 });
    const prevWeek = (citationsResponse.weeks ?? [])[1] ?? null;
    const prevCitationsResponse = prevWeek
      ? await client.get(`/categories/${category.key}/citations`, { language: 'ko', week: prevWeek, limit: 20, urls: 0 })
      : null;
    const rankingsResponse = await client.get(`/categories/${category.key}/rankings`, { language: 'ko', limit: 30 });
    const historyResponse = await client.get(`/categories/${category.key}/history`, { language: 'ko', weeks: SNAPSHOT_WEEKS, top: 10 });

    const summary = summarizeCategory({
      categoryKey: category.key,
      name: meta?.name_ko ?? category.name,
      nameEn: meta?.name_en ?? null,
      weekStart,
      questionsResponse,
      citationsResponse,
      prevCitationsResponse,
      rankingsResponse,
      historyResponse,
    });
    summary.brandCount = meta?.brands ?? null;
    summary.regionalQuestionCount = meta?.regional_questions ?? null;
    summary.shortName = category.shortName;
    summary.tagline = category.tagline;
    summary.emoji = category.emoji;
    categorySummaries.push(summary);

    // --- regions that have a question in this category
    const regions = (regionsRaw.regions ?? []).filter((r) => (r.leaves ?? []).some((l) => l.key === category.key));
    log(`지역 수: ${regions.length}`);

    for (const r of regions) {
      const info = regionInfo(r);
      const qRes = await client.get(`/categories/${category.key}/questions`, { language: 'ko', region_id: r.id, limit: 200 });
      const questionItem = (qRes.questions ?? []).find((q) => q.status === 'active') ?? null;
      if (!questionItem) {
        log(`  ${info.fullName}: 지역 질문 없음 — 건너뜀`);
        continue;
      }
      const results = await client.get(`/questions/${questionItem.slug}/results`, { language: 'ko', region_id: r.id });
      const history = await client.get(`/questions/${questionItem.slug}/history`, { language: 'ko', region_id: r.id, weeks: SNAPSHOT_WEEKS });

      if (results.week_start !== weekStart) {
        log(`  알림: ${info.fullName} 결과 주(${results.week_start})가 기준 주(${weekStart})와 다릅니다.`);
      }
      const note = summarizeRegion({ categoryKey: category.key, region: info, questionItem, results, history });
      regionNotes.push(note);
    }
  }

  // 3) Write static snapshot
  const outDir = path.join(ROOT, 'public/data');
  const regionsDir = path.join(outDir, 'regions');
  const categoriesDir = path.join(outDir, 'categories');
  await rm(regionsDir, { recursive: true, force: true });
  await mkdir(regionsDir, { recursive: true });
  await mkdir(categoriesDir, { recursive: true });

  for (const summary of categorySummaries) {
    await writeFile(path.join(categoriesDir, `${summary.key}.json`), JSON.stringify(summary));
  }
  for (const note of regionNotes) {
    const dir = path.join(regionsDir, note.category);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${note.regionSlug}.json`), JSON.stringify(note));
  }

  const meta = buildMeta({
    generatedAt: new Date().toISOString(),
    weekStart,
    methodologyVersion: regionNotes[0]?.methodologyVersion ?? null,
    apiVersion: 'v2',
    modelsRegional,
    modelsNational,
    categories: categorySummaries,
    regionNotes,
    nationalOnly,
  });
  meta.source = SOURCE_NAME;
  meta.collection = {
    requests: client.summary().requests,
    cacheHits: client.summary().cacheHits,
    limits: client.summary().limits,
    elapsedSeconds: client.summary().elapsedSeconds,
  };

  await writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta));

  log(`\n완료: ${regionNotes.length}개 지역 노트, ${categorySummaries.length}개 업종, 측정 주 ${weekStart}`);
  log(`API 요청 ${meta.collection.requests}회 · 캐시 ${meta.collection.cacheHits}회 · 남은 일 한도 ${meta.collection.limits.quotaDayRemaining ?? '?'}/${meta.collection.limits.quotaDayLimit ?? '?'}`);
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (error instanceof BudgetExceeded) {
      log(`\n시간 예산 도달 — 다음 실행에서 캐시된 응답을 건너뛰고 이어서 수집합니다. (${error.message})`);
      process.exit(75);
    }
    console.error(`스냅샷 실패: ${error.message}`);
    process.exit(1);
  });
