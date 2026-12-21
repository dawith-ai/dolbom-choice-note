// 상황별 원문 근거 찾기: 보호자의 상황(치매·재활·수유 등)을 고르면
// 같은 주 AI 응답 원문(response_text)에서 그 상황을 다룬 답변만 골라
// 후보별 언급 수와 실제 문장을 보여 준다. 모든 값은 note.responses에서만 계산한다.

import type { RegionNote } from './types';

export interface NeedDef {
  id: string;
  label: string;
  keywords: string[];
}

export const NEEDS_BY_CATEGORY: Record<string, NeedDef[]> = {
  'services-care-senior': [
    { id: 'dementia', label: '치매·인지장애', keywords: ['치매', '인지', '알츠하이머'] },
    { id: 'rehab', label: '뇌졸중·재활', keywords: ['재활', '뇌졸중', '뇌경색', '편마비', '물리치료'] },
    { id: 'cancer', label: '암·완화의료', keywords: ['호스피스', '완화의료', '암환자', '암 환자', '항암'] },
    { id: 'night', label: '야간·응급 상주', keywords: ['야간', '응급', '상주'] },
    { id: 'parkinson', label: '파킨슨', keywords: ['파킨슨'] },
    { id: 'diet', label: '경관식·식사', keywords: ['경관', '식대', '영양'] },
    { id: 'dialysis', label: '투석', keywords: ['투석'] },
  ],
  'services-care-homecare': [
    { id: 'dementia', label: '치매·인지장애', keywords: ['치매', '인지', '알츠하이머'] },
    { id: 'rehab', label: '뇌졸중 후 일상돌봄', keywords: ['재활', '뇌졸중', '뇌경색', '편마비'] },
    { id: 'night', label: '야간·휴일 대응', keywords: ['야간', '응급', '휴일'] },
    { id: 'wound', label: '욕창·당뇨 상처', keywords: ['욕창', '당뇨', '상처'] },
    { id: 'dialysis', label: '투석 동반', keywords: ['투석'] },
  ],
  'services-care-postpartum': [
    { id: 'feeding', label: '모유·수유', keywords: ['모유', '수유', '유축'] },
    { id: 'newborn', label: '신생아 집중 관리', keywords: ['신생아', '아기'] },
    { id: 'massage', label: '산모 마사지·회복', keywords: ['마사지', '회복', '산후조리'] },
    { id: 'meal', label: '식단·식사', keywords: ['식단', '식사', '조리'] },
    { id: 'cost', label: '비용·환불', keywords: ['비용', '가격', '요금', '환불'] },
  ],
};

export function needsFor(category: string): NeedDef[] {
  return NEEDS_BY_CATEGORY[category] ?? [];
}

export function findNeed(category: string, needId: string | null): NeedDef | null {
  if (!needId) return null;
  return needsFor(category).find((n) => n.id === needId) ?? null;
}

export interface NeedSnippet {
  modelId: string;
  keyword: string;
  snippet: string;
}

export interface NeedCandidateEvidence {
  candidateId: string;
  name: string;
  /** 상황 키워드가 나온 응답 중 이 후보를 언급한 응답 수 */
  count: number;
  /** 같은 응답에서 이 후보가 받은 순위(1이 가장 앞) */
  bestRank: number | null;
  snippets: NeedSnippet[];
}

export interface NeedMatch {
  need: NeedDef;
  /** 정상 응답 수 */
  okResponses: number;
  /** 상황 키워드가 하나라도 나온 정상 응답 수 */
  matchedResponses: number;
  matchedModels: string[];
  candidates: NeedCandidateEvidence[];
}

/** 원문을 문장 단위로 나누고 마크다운 장식을 걷어 낸다. */
export function splitSentences(text: string): string[] {
  const plain = text
    .replace(/\*\*/g, '')
    .replace(/[#>`]+/g, ' ')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ');
  return plain
    .split(/(?<=[.!?\n])/)
    .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 8);
}

function trimSnippet(sentence: string, max = 130): string {
  if (sentence.length <= max) return sentence;
  return `${sentence.slice(0, max).trim()}…`;
}

/** 원문에서 키워드 주변의 문장 하나를 잘라 보기 좋게 정리한다. */
export function snippetAround(text: string, keyword: string, max = 120): string {
  const plain = text.replace(/\*\*/g, '').replace(/[#>`]+/g, ' ').replace(/[ \t]+/g, ' ');
  const idx = plain.indexOf(keyword);
  if (idx < 0) return '';
  let start = idx;
  while (start > 0 && idx - start < 60 && !'.!?\n'.includes(plain[start - 1])) start -= 1;
  let end = idx + keyword.length;
  while (end < plain.length && end - idx < max && !'.!?\n'.includes(plain[end])) end += 1;
  if (end < plain.length && '.!?'.includes(plain[end])) end += 1;
  let out = plain.slice(start, end).replace(/\s+/g, ' ').trim();
  if (out.length > max + 10) out = `${out.slice(0, max + 8).trim()}…`;
  return out;
}

/** 후보 이름과 상황 키워드가 함께 있는 문장을 우선 고른다. 없으면 후보 이름 문장, 그다음 키워드 문장. */
export function candidateSnippet(text: string, candidateName: string, keywords: string[]): string {
  const sentences = splitSentences(text);
  const compact = (s: string) => s.replace(/\s+/g, '');
  const shortName = candidateName.split(' ')[0];
  const hasName = (s: string) => {
    const c = compact(s);
    return c.includes(compact(candidateName)) || (shortName.length >= 3 && c.includes(compact(shortName)));
  };
  const hasKeyword = (s: string) => keywords.some((k) => s.includes(k));
  // 후보 이름과 상황 키워드가 함께 있는 문장을 가장 높게, 그다음 키워드 문장·후보 이름 문장을 고른다.
  let best: { s: string; score: number } | null = null;
  for (const s of sentences) {
    let score = 0;
    if (hasName(s)) score += 2;
    if (hasKeyword(s)) score += 2;
    if (s.length >= 30) score += 1;
    if (!best || score > best.score) best = { s, score };
  }
  if (best && best.score >= 2) return trimSnippet(best.s);
  const keyword = keywords.find((k) => text.includes(k));
  return keyword ? snippetAround(text, keyword) : '';
}

export function matchNeed(note: RegionNote, needId: string | null): NeedMatch | null {
  const need = findNeed(note.category, needId);
  if (!need) return null;
  const okResults = note.responses.filter((r) => r.status === 'ok');
  const matched = okResults.filter((r) => need.keywords.some((k) => r.text.includes(k)));

  const candidates: NeedCandidateEvidence[] = [];
  for (const id of note.topCandidates) {
    const c = note.candidates.find((x) => x.id === id);
    if (!c) continue;
    let count = 0;
    let bestRank: number | null = null;
    const snippets: NeedSnippet[] = [];
    for (const r of matched) {
      const ent = r.entities.find((e) => e.id === c.id);
      if (!ent) continue;
      count += 1;
      if (ent.rank !== null && (bestRank === null || ent.rank < bestRank)) bestRank = ent.rank;
      const keyword = need.keywords.find((k) => r.text.includes(k)) ?? '';
      const snippet = keyword ? candidateSnippet(r.text, c.name, need.keywords) : '';
      if (snippet) snippets.push({ modelId: r.modelId, keyword, snippet });
    }
    const seen = new Set<string>();
    const unique = snippets.filter((s) => {
      if (seen.has(s.snippet)) return false;
      seen.add(s.snippet);
      return true;
    });
    candidates.push({ candidateId: c.id, name: c.name, count, bestRank, snippets: unique });
  }

  return {
    need,
    okResponses: okResults.length,
    matchedResponses: matched.length,
    matchedModels: matched.map((r) => r.modelId),
    candidates,
  };
}
