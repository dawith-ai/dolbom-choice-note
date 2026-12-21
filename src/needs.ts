// 돌봄 조건별 원문 근거 & 인용 검증:
// 보호자의 돌봄 조건(치매·재활·완화의료·야간·경관식·투석·수유 등)을 고르면
// 같은 주 GenRank API v2 응답 원문(response_text)에서 그 조건을 다룬 답변만 골라
// 후보별 실제 문장과 그 응답에 함께 링크된 인용 출처 URL을 확인한다.
// 모든 값은 note.responses(원문·언급 목록·인용 URL)에서만 계산한다.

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

export interface NeedCitation {
  url: string;
  domain: string;
  title: string;
  type: string | null;
  modelId: string;
}

export interface NeedCandidateEvidence {
  candidateId: string;
  name: string;
  /** 조건 키워드가 나온 응답 중 이 후보를 언급한 응답 수 */
  count: number;
  /** 같은 응답에서 이 후보가 받은 언급 순서(1이 가장 앞) */
  bestRank: number | null;
  /** 이 후보를 언급한 조건 응답의 AI 모델 id */
  models: string[];
  snippets: NeedSnippet[];
  /** 이 후보가 언급된 조건 응답에 함께 링크된 인용 출처 URL (http/https, 중복 제거) */
  citations: NeedCitation[];
}

export interface NeedMatch {
  need: NeedDef;
  /** 정상 응답 수 */
  okResponses: number;
  /** 조건 키워드가 하나라도 나온 정상 응답 수 */
  matchedResponses: number;
  matchedModels: string[];
  /** 후보 전체를 근거·출처 URL이 확인된 순서로 정렬해 돌려준다. */
  candidates: NeedCandidateEvidence[];
  candidatesWithCitation: number;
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

/** 후보 이름을 찾을 때 쓰는 변형(전체 이름, 업종 접미사 뗀 이름, 첫 토큰). */
export function candidateNameVariants(candidateName: string): string[] {
  const compact = (s: string) => s.replace(/\s+/g, '');
  const out = new Set<string>();
  const full = compact(candidateName);
  if (full) out.add(full);
  const first = candidateName.split(' ')[0];
  if (first && first.length >= 3) out.add(compact(first));
  const stripped = full.replace(/(요양병원|재활병원|한방병원|산후조리원|요양원|병원|의원|복지관|복지센터|센터|클리닉)$/g, '');
  if (stripped.length >= 3 && stripped !== full) out.add(stripped);
  return [...out];
}

/** 후보 이름이 들어간 문장만 고른다(조건 키워드가 함께 있으면 더 우선). 이름 문장이 없으면 빈 문자열. */
export function candidateSnippet(text: string, candidateName: string, keywords: string[]): string {
  const sentences = splitSentences(text);
  const compact = (s: string) => s.replace(/\s+/g, '');
  const variants = candidateNameVariants(candidateName);
  const hasName = (s: string) => {
    const c = compact(s);
    return variants.some((v) => c.includes(v));
  };
  const hasKeyword = (s: string) => keywords.some((k) => s.includes(k));
  let best: { s: string; score: number } | null = null;
  for (const s of sentences) {
    if (!hasName(s)) continue;
    const score = 2 + (hasKeyword(s) ? 2 : 0) + (s.length >= 30 ? 1 : 0);
    if (!best || score > best.score) best = { s, score };
  }
  return best ? trimSnippet(best.s) : '';
}

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

export function matchNeed(note: RegionNote, needId: string | null): NeedMatch | null {
  const need = findNeed(note.category, needId);
  if (!need) return null;
  const okResults = note.responses.filter((r) => r.status === 'ok');
  const matched = okResults.filter((r) => need.keywords.some((k) => r.text.includes(k)));

  const candidates: NeedCandidateEvidence[] = [];
  for (const c of note.candidates) {
    let count = 0;
    let bestRank: number | null = null;
    const models: string[] = [];
    const snippets: NeedSnippet[] = [];
    const citations: NeedCitation[] = [];
    const seenUrls = new Set<string>();
    for (const r of matched) {
      const ent = r.entities.find((e) => e.id === c.id);
      if (!ent) continue;
      count += 1;
      models.push(r.modelId);
      if (ent.rank !== null && (bestRank === null || ent.rank < bestRank)) bestRank = ent.rank;
      const keyword = need.keywords.find((k) => r.text.includes(k)) ?? '';
      const snippet = keyword ? candidateSnippet(r.text, c.name, need.keywords) : '';
      if (snippet) snippets.push({ modelId: r.modelId, keyword, snippet });
      for (const cite of r.citations) {
        const url = safeUrl(cite.url);
        if (!url || seenUrls.has(url)) continue;
        seenUrls.add(url);
        citations.push({
          url,
          domain: cite.domain ?? url.replace(/^https?:\/\//i, '').split('/')[0],
          title: cite.title ?? cite.domain ?? url,
          type: cite.type,
          modelId: r.modelId,
        });
      }
    }
    const seenSnippets = new Set<string>();
    const uniqueSnippets = snippets.filter((s) => {
      if (seenSnippets.has(s.snippet)) return false;
      seenSnippets.add(s.snippet);
      return true;
    });
    candidates.push({ candidateId: c.id, name: c.name, count, bestRank, models, snippets: uniqueSnippets, citations });
  }

  // 조건 응답에서 언급이 있고 출처 URL까지 확인된 후보를 앞에, 그다음 언급 수·언급 순서 순으로 정렬한다.
  candidates.sort((a, b) => {
    const aUrl = a.count > 0 && a.citations.length > 0 ? 1 : 0;
    const bUrl = b.count > 0 && b.citations.length > 0 ? 1 : 0;
    if (bUrl !== aUrl) return bUrl - aUrl;
    if (b.count !== a.count) return b.count - a.count;
    const ar = a.bestRank ?? 999;
    const br = b.bestRank ?? 999;
    if (ar !== br) return ar - br;
    return a.name.localeCompare(b.name, 'ko');
  });

  return {
    need,
    okResponses: okResults.length,
    matchedResponses: matched.length,
    matchedModels: matched.map((r) => r.modelId),
    candidates,
    candidatesWithCitation: candidates.filter((c) => c.count > 0 && c.citations.length > 0).length,
  };
}
