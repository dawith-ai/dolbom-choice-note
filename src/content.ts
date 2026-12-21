// Static, curated copy: phone-call checklists, saved call records (localStorage only)
// and the family share summary text.
// None of the GenRank numbers here come from this file: every figure on the site is
// rendered from the weekly GenRank snapshot JSON, and cost figures come from ltcRates/planMath.

import type { Candidate, ModelInfo, RegionNote } from './types';
import { fmtPct, modelShort } from './ui';
import { estimatePlan, gradeLabel, careTypeLabel, reductionLabel, supportsLtc, verdictFor, budgetLabel, formatWon, type PlanState } from './ltcRates';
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
      { id: 'noncovered', text: '비급여 항목별 금액표(식대·상급침실·간식·이·미용)를 받아 월 비급여 총액을 확인했나요?' },
      { id: 'cost', text: '법정 본인부담금과 비급여를 합친 한 달 총액이 얼마인지, 추가 비용은 없는지 물었나요?' },
      { id: 'need', text: '지금 필요한 케어(재활·치매·암·노인성 질환)를 이곳이 다루는지, 자리가 있는지 물었나요?' },
      { id: 'staff', text: '의사·간호사·요양보호사 인력 수와 야간 근무 배치를 확인했나요?' },
      { id: 'night', text: '야간·공휴일에도 의사·간호사가 상주하는지, 응급 상황 때 어디로 이송하는지 확인했나요?' },
      { id: 'dementia', text: '치매·인지장애 어르신의 안전 관리(낙상·배회·억제대)와 프로그램을 확인했나요?' },
      { id: 'meal', text: '식사 형태(일반식·경관식)와 영양 상담이 가능한지, 면회·외출 규칙은 어떤지 확인했나요?' },
      { id: 'visit', text: '집·가족과의 거리를 확인하고 직접 방문해 위생·식사·프로그램을 봤나요?' },
      { id: 'contract', text: '계약 기간, 퇴원·환불 조건, 진료 기록을 받을 수 있는지 확인했나요?' },
    ],
    askQuestions: [
      '○○의 요양병원 평가 등급은 몇 등급인가요?',
      '어머니의 뇌졸중 재활(또는 치매) 환자를 지금 받을 수 있나요? 자리가 없으면 대기 기간은 얼마나 걸리나요?',
      '법정 본인부담금과 식대·상급침실 같은 비급여를 합치면 한 달 총액이 얼마인가요? 비급여 금액표를 받을 수 있나요?',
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

/** 3단계 전화 상담 중 적는 기록 한 곳. 이 브라우저(localStorage)에만 저장한다. */
export interface CallLog {
  wait: string;
  noncovered: string;
  visit: string;
  meal: string;
  program: string;
  contact: string;
}

export const EMPTY_CALL: CallLog = { wait: '', noncovered: '', visit: '', meal: '', program: '', contact: '' };

export const WAIT_OPTIONS: { id: string; label: string }[] = [
  { id: '', label: '미확인' },
  { id: 'now', label: '즉시 가능' },
  { id: 'week', label: '1주 이내' },
  { id: 'month1', label: '2~4주' },
  { id: 'month2', label: '1~2개월' },
  { id: 'long', label: '2개월 이상' },
];

export function waitLabel(id: string): string {
  return WAIT_OPTIONS.find((o) => o.id === id)?.label ?? '';
}

export function parseWonText(value: string): number | null {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.min(n, 50_000_000) : null;
}

export function emptyCall(): CallLog {
  return { ...EMPTY_CALL };
}

export function normalizeCall(raw: unknown): CallLog {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const wait = typeof obj.wait === 'string' && WAIT_OPTIONS.some((o) => o.id === obj.wait) ? obj.wait : '';
  const nc = typeof obj.noncovered === 'string' ? obj.noncovered.replace(/[^0-9]/g, '').slice(0, 9) : '';
  return {
    wait,
    noncovered: nc,
    visit: text(obj.visit, 120),
    meal: text(obj.meal, 120),
    program: text(obj.program, 120),
    contact: text(obj.contact, 80),
  };
}

export interface StoredNote {
  picked: string[];
  checks: string[];
  memos: Record<string, string>;
  calls: Record<string, CallLog>;
  need: string | null;
}

export function storageKey(note: RegionNote): string {
  return `dolbom-choice-note:v1:${note.category}:${note.regionSlug}`;
}

/**
 * 저장된 상담 시트를 읽는다. 저장소가 없거나 손상됐으면 기본값(근거 상위 3곳)으로 돌아가고,
 * 사용자가 후보를 모두 뺀 상태(빈 배열)는 그대로 존중한다.
 */
export function loadNote(note: RegionNote, validCheckIds: string[] = []): StoredNote {
  const fallback: StoredNote = { picked: [...note.topCandidates].slice(0, 3), checks: [], memos: {}, calls: {}, need: null };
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

    const calls: Record<string, CallLog> = {};
    if (obj.calls && typeof obj.calls === 'object' && !Array.isArray(obj.calls)) {
      for (const [id, value] of Object.entries(obj.calls as Record<string, unknown>)) {
        if (validIds.has(id)) calls[id] = normalizeCall(value);
      }
    }

    return { picked: picked ?? fallback.picked, checks, memos, calls, need: typeof obj.need === 'string' ? obj.need : null };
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

export function candidateLine(c: Candidate, index: number, modelCount = 6, models: ModelInfo[] = []): string {
  const mentioned = models
    .filter((m) => c.perModel.find((p) => p.modelId === m.id)?.rankWeek)
    .map((m) => modelShort(m.id, m.name));
  const ai = `같은 주 응답 ${modelCount}곳 중 ${c.aiCountWeek}곳에서 언급${mentioned.length ? ` (${mentioned.join(', ')})` : ''}`;
  const rate = c.mentionRate4w === null ? '' : ` · 4주 언급률 ${fmtPct(c.mentionRate4w)}(${c.mentions4w}/${c.trials4w})`;
  const rank = c.meanRank4w === null ? '' : ` · 4주 평균 언급 순서 ${c.meanRank4w}번째`;
  const trend = ` · 4주 추이 ${c.weekly.map((w) => (w.aiCount === null ? '-' : `${w.aiCount}곳`)).join(' → ')}`;
  return `${index + 1}. ${c.name}: ${ai}${rate}${rank}${trend}`;
}

function verdictLineFor(plan: PlanState, confirmed: number | null, ltcApplicable: boolean): string {
  const v = verdictFor(plan, confirmed, { includeStatutory: ltcApplicable });
  if (v.state === 'invalid') return '예산 판정 불가 (1단계 등급·이용 형태 조합 확인)';
  if (v.state === 'nobudget') return '가족 월 예산 미입력으로 판정 보류';
  if (v.state === 'pending') {
    return ltcApplicable
      ? `예산 판정 전: 법정 ${formatWon(v.copay ?? 0)} + 확인된 월 비급여 미입력 (기준 ${budgetLabel(v.baselineSource)} ${v.baseline !== null ? formatWon(v.baseline) : '-'})`
      : '예산 판정 전: 확인된 월 이용 비용 미입력';
  }
  const cmp = v.state === 'fit' ? `예산 적정 (여유 ${formatWon(v.remaining ?? 0)})` : `예산 초과 (+${formatWon(v.over ?? 0)})`;
  const parts = ltcApplicable
    ? `법정 ${formatWon(v.copay ?? 0)} + 확인 비급여 ${formatWon(v.confirmed ?? 0)} = ${formatWon(v.total ?? 0)}`
    : `확인 비용 ${formatWon(v.total ?? 0)}`;
  return `${cmp}: ${parts} / ${budgetLabel(v.baselineSource)} ${formatWon(v.baseline ?? 0)}`;
}

/** 가족 카톡 공유용 요약문 + 인쇄 시트 본문. */
export function buildShareText(
  note: RegionNote,
  picked: Candidate[],
  checks: string[],
  calls: Record<string, CallLog>,
  plan: PlanState,
  needId: string | null,
): string {
  const ltcApplicable = supportsLtc(note.category);
  const content = checklistFor(note.category);
  const est = estimatePlan(plan);
  const lines: string[] = [];
  lines.push(`[돌봄 준비 시트] ${note.regionFullName} · ${note.question.text}`);
  lines.push(`측정 주 ${note.weekStart} · 출처: GenRank.com`);
  lines.push('');

  lines.push('[1단계] 우리 가족 월 예상 예산');
  if (ltcApplicable) {
    lines.push(`- 조건: ${gradeLabel(plan.grade)} · ${careTypeLabel(plan.careType)} · ${reductionLabel(plan.reduction)}`);
    if (est.valid && est.copay !== null && est.baseAmount !== null && est.monthlyTotal !== null) {
      lines.push(`- 법정 본인부담금 ${formatWon(est.copay)} (${est.basisLabel} ${formatWon(est.baseAmount)} × 본인부담 ${Math.round(est.copayRate * 100)}%, 공단 부담 ${formatWon(est.publicShare ?? 0)})`);
      if (est.nonCovered.length) {
        est.nonCovered.forEach((item) => lines.push(`- 비급여 ${item.label} ${formatWon(item.monthly)} (${item.detail})`));
      } else {
        lines.push('- 비급여 예상: 선택 없음 (상담 때 식대·상급침실 실제 금액 확인)');
      }
      lines.push(`- 비급여 합산 ${formatWon(est.nonCoveredTotal)} · 월 예상 예산 합계 ${formatWon(est.monthlyTotal)}`);
      if (est.budget !== null && est.budgetDelta !== null) {
        lines.push(
          est.budgetDelta >= 0
            ? `- 우리 가족 월 예산 ${formatWon(est.budget)} 대비 여유 ${formatWon(est.budgetDelta)}`
            : `- 우리 가족 월 예산 ${formatWon(est.budget)} 대비 초과 ${formatWon(-est.budgetDelta)}`,
        );
      } else {
        lines.push('- 우리 가족 월 예산: 미입력 (1단계 예상 예산을 기준으로 판정)');
      }
    } else {
      lines.push(`- ${est.notes[0] ?? '이 조합은 장기요양 급여를 이용할 수 없어요.'}`);
    }
  } else {
    lines.push('- 이 업종은 장기요양보험 대상이 아니에요. 기관에서 확인한 월 이용 비용을 기록지에 적어 주세요.');
    lines.push(est.budget !== null ? `- 우리 가족 월 예산 ${formatWon(est.budget)}` : '- 우리 가족 월 예산: 미입력');
  }
  lines.push('');

  const needMatch = matchNeed(note, needId);
  lines.push('[2단계] 돌봄 조건별 원문 근거 & 인용 검증');
  if (needMatch) {
    lines.push(
      `- 조건: ${needMatch.need.label} · 같은 주 정상 응답 ${needMatch.okResponses}곳 중 ${needMatch.matchedResponses}곳에 이 조건이 나왔어요.`,
    );
    if (needMatch.matchedResponses === 0) {
      lines.push('- 이번 주 응답 원문에는 이 조건을 다룬 답변이 없었어요.');
    } else {
      needMatch.candidates
        .filter((c) => c.count > 0)
        .slice(0, 5)
        .forEach((c) => {
          const quote = c.snippets[0]?.snippet ? ` · “${c.snippets[0].snippet}”` : '';
          const url = c.citations.length ? ` · 출처 URL ${c.citations.length}개 확인(${c.citations[0].domain})` : ' · 출처 URL 없음';
          lines.push(`- ${c.name}: ${needMatch.matchedResponses}곳 중 ${c.count}곳 함께 언급${c.bestRank !== null ? ` · 답변에서 ${c.bestRank}번째` : ''}${url}${quote}`);
        });
      lines.push('※ 조건 키워드는 AI 응답 원문에서 찾은 것이라 의료적 판단이 아니며, 상담 때 직접 확인하세요.');
    }
  } else {
    lines.push('- 아직 고른 돌봄 조건이 없어요. 지역 상담 시트에서 조건을 고르면 문장 근거와 인용 출처를 함께 담아요.');
  }
  lines.push('');

  lines.push('[3단계] 상담 후보와 전화 상담 기록');
  if (picked.length === 0) {
    lines.push('- 아직 담은 상담 후보가 없어요.');
  } else {
    picked.forEach((c, i) => {
      const call = calls[c.id] ?? emptyCall();
      lines.push(candidateLine(c, i, note.models.length, note.models));
      lines.push(`   · 예산 판정: ${verdictLineFor(plan, parseWonText(call.noncovered), ltcApplicable)}`);
      const rows: string[] = [];
      if (call.wait) rows.push(`공실·대기 ${waitLabel(call.wait)}`);
      if (parseWonText(call.noncovered) !== null) rows.push(`확인된 월 비급여 ${formatWon(parseWonText(call.noncovered) ?? 0)}`);
      if (call.contact.trim()) rows.push(`상담 ${call.contact.trim()}`);
      if (call.visit.trim()) rows.push(`면회·외출: ${call.visit.trim()}`);
      if (call.meal.trim()) rows.push(`식사: ${call.meal.trim()}`);
      if (call.program.trim()) rows.push(`프로그램: ${call.program.trim()}`);
      if (rows.length) rows.forEach((r) => lines.push(`   · ${r}`));
      else lines.push('   · 전화 상담 기록 전');
    });
  }
  lines.push('');

  lines.push('전화 상담 중 물어볼 것');
  content.checklist.forEach((item, i) => {
    const mark = checks.includes(item.id) ? '[x]' : '[ ]';
    lines.push(`${i + 1}. ${mark} ${item.text}`);
  });
  lines.push('');
  lines.push('물어볼 질문 예시');
  content.askQuestions.forEach((q) => lines.push(`- ${q.replace('○○', picked[0]?.name ?? '○○')}`));
  lines.push('');
  lines.push('※ AI 언급은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 실제 선택은 방문·상담·공식 정보 확인으로 하세요.');
  lines.push('※ 근거 응답 수·4주 언급률·평균 언급 순서는 GenRank.com 원수치로부터 계산한 우리 지표입니다. (측정 주 ' + note.weekStart + (note.methodologyVersion ? `, 방법론 v${note.methodologyVersion}` : '') + ')');
  lines.push('※ 법정 본인부담금은 국민건강보험공단 2026.1.1 기준, 비급여는 시설에서 확인한 금액이에요.');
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
