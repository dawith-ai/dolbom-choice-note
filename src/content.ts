// Static, curated copy: phone-call checklists and the plain-language about text.
// None of the numbers here come from this file: every figure on the site is
// rendered from the weekly GenRank snapshot JSON.

import type { Candidate, ModelInfo, RegionNote } from './types';
import { fmtPct, fmtRank, modelShort } from './ui';
import { ltcSummaryLines, supportsLtc, type LtcInput } from './ltcRates';
import { matchNeed } from './needs';

export interface ChecklistItem {
  id: string;
  text: string;
  link?: { label: string; url: string };
}

export interface CategoryContent {
  checklist: ChecklistItem[];
  askQuestions: string[];
}

export const CATEGORY_CONTENT: Record<string, CategoryContent> = {
  'services-care-senior': {
    checklist: [
      { id: 'hira', text: '건강보험심사평가원의 요양병원 평가 등급(적정성 평가)을 확인했나요?', link: { label: '건강보험심사평가원', url: 'https://www.hira.or.kr' } },
      { id: 'ltc', text: '국민건강보험공단 장기요양기관(요양원)으로 지정된 곳인지 확인했나요?', link: { label: '장기요양기관 찾기', url: 'https://www.longtermcare.or.kr' } },
      { id: 'need', text: '지금 필요한 케어(재활·치매·암·노인성 질환)를 이곳이 다루는지 물었나요?' },
      { id: 'cost', text: '입원비·간병비·식대 등 비급여까지 한 달 총액이 얼마인지, 추가 비용은 없는지 물었나요?' },
      { id: 'staff', text: '의사·간호사·요양보호사 인력 수와 야간 근무 배치를 확인했나요?' },
      { id: 'night', text: '야간·공휴일에도 의사·간호사가 상주하는지, 응급 상황 때 어디로 이송하는지 확인했나요?' },
      { id: 'dementia', text: '치매·인지장애 어르신의 안전 관리(낙상·배회·억제대)와 프로그램을 확인했나요?' },
      { id: 'meal', text: '식사 형태(일반식·경관식)와 영양 상담이 가능한지 확인했나요?' },
      { id: 'visit', text: '집·가족과의 거리, 면회·외출 규칙을 확인하고 직접 방문해 위생·식사를 봤나요?' },
      { id: 'contract', text: '계약 기간, 퇴원·환불 조건, 진료 기록을 받을 수 있는지 확인했나요?' },
    ],
    askQuestions: [
      '○○의 요양병원 평가 등급은 몇 등급인가요?',
      '어머니의 뇌졸중 재활(또는 치매) 환자를 지금 받을 수 있나요? 대기 기간은 얼마나 걸리나요?',
      '입원비·간병비·식대까지 한 달 총비용은 얼마이고, 추가로 내는 비급여 항목이 있나요?',
    ],
  },
  'services-care-homecare': {
    checklist: [
      { id: 'ltc', text: '장기요양기관으로 지정된 곳이고, 장기요양 등급 판정이 있어야 이용할 수 있다는 걸 확인했나요?', link: { label: '장기요양기관 찾기', url: 'https://www.longtermcare.or.kr' } },
      { id: 'staff', text: '방문하는 요양보호사·간병인의 자격과 경력, 담당자가 바뀔 때 어떻게 되는지 물었나요?' },
      { id: 'hours', text: '1회 방문 시간, 하루·한 달 이용 횟수와 본인부담금이 얼마인지 확인했나요?' },
      { id: 'scope', text: '어떤 급여(방문요양·방문간호·복지용구)를 제공하는지, 안 되는 것은 무엇인지 물었나요?' },
      { id: 'cover', text: '담당자가 아플 때 대체 인력이 오는지, 휴일·야간도 가능한지 확인했나요?' },
      { id: 'record', text: '급여 제공 기록(방문 일지)을 어떤 방법으로 확인할 수 있는지 물었나요?' },
      { id: 'contract', text: '표준 계약서를 받았고, 서비스 내용·본인부담금·해지 조건이 적혀 있는지 확인했나요?' },
      { id: 'business', text: '사업자 정보·센터 위치와 실제 이용자 후기를 확인했나요?' },
      { id: 'visit', text: '직접 센터를 방문해 상담하고, 어머니의 상태(치매·거동)를 구체적으로 설명했나요?' },
    ],
    askQuestions: [
      '어머니가 장기요양 3등급인데, 방문요양을 주 몇 회·몇 시간까지 이용할 수 있나요?',
      '본인부담금은 월 얼마 정도이고, 급여 외 추가 비용은 있나요?',
      '담당 요양보호사를 바꿀 수 있나요? 치매 어르신 경험이 있는 분이 오시나요?',
    ],
  },
  'services-care-postpartum': {
    checklist: [
      { id: 'license', text: '시설 신고·사업자 정보를 확인했나요?' },
      { id: 'cost', text: '기본 이용료에 포함되지 않는 항목(식대·마사지·추가 시술·용품)은 없는지 확인했나요?' },
      { id: 'refund', text: '중도 퇴소·환불 규정과 계약금·위약금 조건을 확인했나요?' },
      { id: 'staff', text: '신생아실·산모실 인력과 교대 근무, 아기 관리 방식을 물었나요?' },
      { id: 'infection', text: '신생아실 감염 예방(방문객 제한·손위생)과 아기 이상 시 대응(소아과 연계·이송)을 확인했나요?' },
      { id: 'visit', text: '면회·외출 규칙, 방역 기준, 집과의 거리를 확인했나요?' },
      { id: 'admin', text: '산후도우미 이용 시에는 본인부담금과 신청 절차(행정복지센터)를 확인했나요?' },
      { id: 'contract', text: '예약금·잔금 일정과 계약서 내용을 꼼꼼히 봤나요?' },
    ],
    askQuestions: [
      '2주 이용 기준 총비용과 별도로 내야 하는 비용은 무엇인가요?',
      '신생아 1명당 관리 인력은 몇 명이고, 밤 시간에도 같은 기준인가요?',
      '중도 퇴소하면 환불은 어떻게 되나요?',
    ],
  },
};

export function checklistFor(category: string): CategoryContent {
  return CATEGORY_CONTENT[category] ?? { checklist: [], askQuestions: [] };
}

export interface StoredNote {
  picked: string[];
  checks: string[];
  memos: Record<string, string>;
  ltc: LtcInput | null;
  need: string | null;
}

const LTC_GRADE_IDS = new Set(['1', '2', '3', '4', '5', 'cognition']);
const LTC_CARE_IDS = new Set(['facility', 'home']);
const LTC_REDUCTION_IDS = new Set(['none', '40', '60', 'medical']);

function parseLtc(value: unknown): LtcInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  if (typeof obj.grade !== 'string' || !LTC_GRADE_IDS.has(obj.grade)) return null;
  if (typeof obj.careType !== 'string' || !LTC_CARE_IDS.has(obj.careType)) return null;
  if (typeof obj.reduction !== 'string' || !LTC_REDUCTION_IDS.has(obj.reduction)) return null;
  return { grade: obj.grade as LtcInput['grade'], careType: obj.careType as LtcInput['careType'], reduction: obj.reduction as LtcInput['reduction'] };
}

export function storageKey(note: RegionNote): string {
  return `dolbom-choice-note:v1:${note.category}:${note.regionSlug}`;
}

/**
 * 저장된 노트를 읽는다. 저장소가 없거나 손상됐으면 기본값(추천 3곳)으로 돌아가고,
 * 사용자가 후보를 모두 뺀 상태(빈 배열)는 그대로 존중한다.
 */
export function loadNote(note: RegionNote, validCheckIds: string[] = []): StoredNote {
  const fallback: StoredNote = { picked: [...note.topCandidates].slice(0, 3), checks: [], memos: {}, ltc: null, need: null };
  try {
    const raw = localStorage.getItem(storageKey(note));
    if (raw === null) return fallback;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fallback;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const obj = parsed as Record<string, unknown>;
    const validIds = new Set(note.candidates.map((c) => c.id));

    let picked: string[] | null = null;
    if (Array.isArray(obj.picked)) {
      const seen = new Set<string>();
      picked = [];
      for (const id of obj.picked) {
        if (typeof id === 'string' && validIds.has(id) && !seen.has(id)) {
          seen.add(id);
          picked.push(id);
        }
        if (picked.length >= 3) break;
      }
      // 빈 배열은 “사용자가 후보를 모두 뺐다”는 뜻이므로 그대로 두고,
      // 값은 있는데 유효한 후보가 하나도 없으면 손상된 저장값으로 보고 기본값으로 돌아간다.
      if (obj.picked.length > 0 && picked.length === 0) picked = null;
    }

    const validChecks = new Set(validCheckIds);
    const checks = Array.isArray(obj.checks)
      ? [...new Set(obj.checks.filter((x): x is string => typeof x === 'string' && (validChecks.size === 0 || validChecks.has(x))))]
      : [];

    const memos: Record<string, string> = {};
    if (obj.memos && typeof obj.memos === 'object' && !Array.isArray(obj.memos)) {
      for (const [id, value] of Object.entries(obj.memos as Record<string, unknown>)) {
        if (validIds.has(id) && typeof value === 'string' && value.trim()) memos[id] = value.slice(0, 120);
      }
    }

    return { picked: picked ?? fallback.picked, checks, memos, ltc: parseLtc(obj.ltc), need: typeof obj.need === 'string' ? obj.need : null };
  } catch {
    return fallback;
  }
}

export function saveNote(note: RegionNote, value: StoredNote): void {
  try {
    localStorage.setItem(storageKey(note), JSON.stringify(value));
  } catch {
    /* private mode or storage full: the note still works for this visit */
  }
}

export function candidateLine(c: Candidate, index: number, modelCount = 6, models: ModelInfo[] = [], memo = ''): string {
  const mentioned = models
    .filter((m) => c.perModel.find((p) => p.modelId === m.id)?.rankWeek)
    .map((m) => modelShort(m.id, m.name));
  const ai = `이번 주 AI ${modelCount}곳 중 ${c.aiCountWeek}곳 언급${mentioned.length ? `(${mentioned.join(', ')})` : ''}`;
  const rate = c.mentionRate4w === null ? '' : ` · 4주 언급률 ${fmtPct(c.mentionRate4w)}(${c.mentions4w}/${c.trials4w})`;
  const rank = c.meanRank4w === null ? '' : ` · 4주 평균 ${fmtRank(c.meanRank4w)}`;
  const weekRank = c.avgRankWeek === null ? '' : ` · 이번 주 평균 ${fmtRank(c.avgRankWeek)}`;
  const lines = [`${index + 1}. ${c.name}: ${ai}${rate}${rank}${weekRank}`];
  if (memo.trim()) lines.push(`   메모: ${memo.trim()}`);
  return lines.join('\n');
}

export function buildNoteText(
  note: RegionNote,
  picked: Candidate[],
  checks: string[],
  memos: Record<string, string> = {},
  ltc: LtcInput | null = null,
  needId: string | null = null,
): string {
  const content = checklistFor(note.category);
  const lines: string[] = [];
  lines.push(`[돌봄 선택 노트] ${note.regionFullName} · ${note.question.text}`);
  lines.push(`측정 주 ${note.weekStart} · 출처: GenRank.com`);
  lines.push('');
  lines.push('상담 전 비교 후보 3곳');
  if (picked.length === 0) {
    lines.push('- 아직 담은 후보가 없어요.');
  } else {
    picked.forEach((c, i) => lines.push(candidateLine(c, i, note.models.length, note.models, memos[c.id] ?? '')));
  }
  if (ltc && supportsLtc(note.category)) {
    lines.push('');
    ltcSummaryLines(ltc).forEach((line) => lines.push(line));
  }
  const needMatch = matchNeed(note, needId);
  if (needMatch) {
    lines.push('');
    lines.push(`상황별 원문 근거 (${needMatch.need.label}): 이번 주 정상 응답 ${needMatch.okResponses}곳 중 ${needMatch.matchedResponses}곳에 이 상황이 나왔어요.`);
    if (needMatch.matchedResponses === 0) {
      lines.push('- 이번 주 응답 원문에는 이 상황을 다룬 답변이 없었어요.');
    } else {
      needMatch.candidates.forEach((c) => {
        if (c.count > 0) {
          const quote = c.snippets[0]?.snippet ? ` · “${c.snippets[0].snippet}”` : '';
          lines.push(`- ${c.name}: ${needMatch.matchedResponses}곳 중 ${c.count}곳 함께 언급${c.bestRank !== null ? ` (최고 ${c.bestRank}위)` : ''}${quote}`);
        } else {
          lines.push(`- ${c.name}: 상황 응답 중 함께 언급 없음`);
        }
      });
      lines.push('※ 상황 키워드는 AI 응답 원문에서 찾은 것이라 의료적 판단이 아니며, 상담 때 직접 확인하세요.');
    }
  }
  lines.push('');
  lines.push('전화 상담 전에 물어볼 것');
  content.checklist.forEach((item, i) => {
    const mark = checks.includes(item.id) ? '[x]' : '[ ]';
    lines.push(`${i + 1}. ${mark} ${item.text}`);
  });
  lines.push('');
  lines.push('물어볼 질문 예시');
  content.askQuestions.forEach((q) => lines.push(`- ${q.replace('○○', picked[0]?.name ?? '○○')}`));
  lines.push('');
  lines.push('※ AI 추천은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 실제 선택은 방문·상담·공식 정보 확인으로 하세요.');
  lines.push('※ 합의 수·4주 언급률·평균 순위는 GenRank.com 원수치로부터 계산한 우리 지표입니다. (측정 주 ' + note.weekStart + (note.methodologyVersion ? `, 방법론 v${note.methodologyVersion}` : '') + ')');
  return lines.join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea fallback */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 복사가 실패했을 때 미리보기 글을 범위 선택해 바로 Ctrl+C 할 수 있게 한다. */
export function selectNodeText(node: HTMLElement): void {
  try {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
    node.focus({ preventScroll: false });
  } catch {
    /* focus/selection is best effort */
  }
}
