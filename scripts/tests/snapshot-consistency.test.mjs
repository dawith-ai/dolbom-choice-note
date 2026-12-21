// 스냅샷 정합성 테스트: 화면에 그리는 수치가 같은 주 GenRank API v2 원문 응답
// (response_text·entities·citations)에서 다시 계산한 수치와 100% 같은지 115개 지역 노트 전수로 검증한다.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = path.join(ROOT, 'public/data');
const DASH_RE = /[\u2014\u2013\u2015]/;

const meta = JSON.parse(readFileSync(path.join(DATA, 'meta.json'), 'utf8'));

function loadNote(category, slug) {
  const file = path.join(DATA, 'regions', category, `${slug}.json`);
  assert.ok(existsSync(file), `지역 노트 파일이 있어야 함: ${category}/${slug}`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function allNotes() {
  const notes = [];
  for (const cat of meta.categories) {
    for (const region of cat.regions) {
      notes.push({ category: cat.key, region, note: loadNote(cat.key, region.slug) });
    }
  }
  return notes;
}

test('meta region count equals the number of region notes', () => {
  assert.equal(meta.source, 'GenRank.com');
  assert.equal(meta.weekStart, '2026-12-20');
  const notes = allNotes();
  assert.equal(notes.length, meta.regionCount);
  assert.ok(notes.length >= 115, `지역 노트 ${notes.length}개`);
});

test('every region note carries same-week raw responses for all six AI surfaces', () => {
  for (const { category, region, note } of allNotes()) {
    const label = `${category}/${region.slug}`;
    assert.equal(note.weekStart, meta.weekStart, `${label}: 측정 주`);
    assert.equal(note.responses.length, note.models.length, `${label}: 원문 응답 수 = 모델 수`);
    assert.equal(note.responsesSummary.length, note.models.length, `${label}: 요약 수`);
    const modelIds = new Set(note.models.map((m) => m.id));
    for (const r of note.responses) {
      assert.ok(modelIds.has(r.modelId), `${label}: 모르는 모델 ${r.modelId}`);
      assert.equal(r.weekStart, note.weekStart, `${label}/${r.modelId}: 같은 주 응답이어야 함`);
      assert.ok(Array.isArray(r.entities) && Array.isArray(r.citations), `${label}/${r.modelId}: 원문 목록`);
      assert.equal(typeof r.text, 'string', `${label}/${r.modelId}: 원문 텍스트`);
      if (r.status === 'ok') assert.ok(r.text.length > 0, `${label}/${r.modelId}: 정상 응답 원문이 비면 안 됨`);
      assert.equal(DASH_RE.test(r.text), false, `${label}/${r.modelId}: 원문에 긴 줄표가 없어야 함(im-not-ai)`);
    }
  }
});

test('screen agreement counts equal counts re-derived from the same-week raw responses (100%)', () => {
  let checked = 0;
  for (const { category, region, note } of allNotes()) {
    const label = `${category}/${region.slug}`;
    for (const c of note.candidates) {
      const counted = note.responses.filter((r) => r.status === 'ok' && r.entities.some((e) => e.id === c.id)).length;
      assert.equal(counted, c.aiCountWeek, `${label} ${c.name}: 화면 ${c.aiCountWeek}곳 ≠ 원문 ${counted}곳`);
      checked += 1;
    }
  }
  assert.ok(checked > 500, `검증한 후보 ${checked}개`);
});

test('per-model this-week ranks equal the best rank in the same-week raw response', () => {
  for (const { category, region, note } of allNotes()) {
    const label = `${category}/${region.slug}`;
    for (const c of note.candidates) {
      for (const m of note.models) {
        const ranks = note.responses
          .filter((r) => r.modelId === m.id && r.status === 'ok')
          .flatMap((r) => r.entities.filter((e) => e.id === c.id && e.rank !== null).map((e) => e.rank));
        const expected = ranks.length ? Math.min(...ranks) : null;
        const pm = c.perModel.find((p) => p.modelId === m.id);
        assert.equal(pm?.rankWeek ?? null, expected, `${label} ${c.name} · ${m.id}: 순위 불일치`);
      }
    }
  }
});

test('response summaries equal the raw response entity and citation counts', () => {
  for (const { category, region, note } of allNotes()) {
    const label = `${category}/${region.slug}`;
    for (const s of note.responsesSummary) {
      const raw = note.responses.find((r) => r.modelId === s.modelId);
      assert.ok(raw, `${label}: ${s.modelId} 원문 없음`);
      assert.equal(s.status, raw.status, `${label}/${s.modelId}: 상태`);
      assert.equal(s.entityCount, raw.entities.length, `${label}/${s.modelId}: 언급 수`);
      assert.equal(s.citationCount, raw.citations.length, `${label}/${s.modelId}: 인용 수`);
    }
  }
});

test('top candidates on screen match the three candidates with most agreement', () => {
  for (const { category, region, note } of allNotes()) {
    const label = `${category}/${region.slug}`;
    const expected = note.candidates.filter((c) => c.aiCountWeek >= 1).slice(0, 3).map((c) => c.id);
    assert.deepEqual(note.topCandidates, expected, `${label}: 상위 3곳`);
    for (const id of note.topCandidates) {
      const c = note.candidates.find((x) => x.id === id);
      assert.ok(c && c.aiCountWeek >= 1, `${label}: 상위 후보는 이번 주 언급이 있어야 함`);
    }
  }
});

test('site index carries top candidate numbers that equal the region note', () => {
  for (const cat of meta.categories) {
    for (const region of cat.regions) {
      const note = loadNote(cat.key, region.slug);
      const top = note.candidates.find((c) => c.id === note.topCandidates[0]);
      assert.equal(region.topName, top?.name ?? null, `${cat.key}/${region.slug}: 대표 후보`);
      assert.equal(region.topAiCount, top?.aiCountWeek ?? null, `${cat.key}/${region.slug}: 합의 수`);
      assert.equal(region.topMentionRate, top?.mentionRate4w ?? null, `${cat.key}/${region.slug}: 4주 언급률`);
    }
  }
});
