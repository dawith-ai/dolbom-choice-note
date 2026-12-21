// 노인장기요양보험 간이 본인부담금 + 비급여(식대·상급침실) + 가족 예산 비교 (2026.1.1 기준).
// 계산은 planMath.mjs에서 하고(node --test 단위 테스트 대상), 이 파일은 화면용 타입과 라벨을 붙인다.

import {
  DEFAULT_PLAN,
  LTC_RATES as CORE_RATES,
  NON_COVERED_DEFAULTS as CORE_NON_COVERED_DEFAULTS,
  estimateLtc as coreEstimateLtc,
  estimatePlan as coreEstimatePlan,
  normalizePlan as coreNormalize,
  verdictFor as coreVerdictFor,
} from './planMath.mjs';
import type {
  BudgetVerdict,
  LtcCareType,
  LtcEstimate,
  LtcGrade,
  LtcInput,
  LtcReduction,
  PlanEstimate,
  PlanState,
  VerdictState,
} from './planMath.d.mts';

export type { BudgetVerdict, LtcCareType, LtcEstimate, LtcGrade, LtcInput, LtcReduction, PlanEstimate, PlanState, VerdictState };

export const LTC_CATEGORIES = ['services-care-senior', 'services-care-homecare'];

export function supportsLtc(category: string): boolean {
  return LTC_CATEGORIES.includes(category);
}

export const LTC_GRADES: { id: LtcGrade; label: string }[] = [
  { id: '1', label: '1등급' },
  { id: '2', label: '2등급' },
  { id: '3', label: '3등급' },
  { id: '4', label: '4등급' },
  { id: '5', label: '5등급' },
  { id: 'cognition', label: '인지지원등급' },
];

export const LTC_CARE_TYPES: { id: LtcCareType; label: string }[] = [
  { id: 'facility', label: '시설 입소 (요양원)' },
  { id: 'home', label: '재가 방문 (방문요양)' },
  { id: 'daycare', label: '주야간보호' },
];

export const LTC_REDUCTIONS: { id: LtcReduction; label: string }[] = [
  { id: 'none', label: '일반 (감경 없음)' },
  { id: '40', label: '40% 감경' },
  { id: '60', label: '60% 감경' },
  { id: 'medical', label: '의료급여 수급자 (본인부담 면제)' },
];

export const LTC_RATES = CORE_RATES;
export const PLAN_DEFAULTS = DEFAULT_PLAN;
export const NON_COVERED_DEFAULTS = CORE_NON_COVERED_DEFAULTS;

export const LTC_NON_COVERED = [
  '식사재료비(식대)',
  '상급침실·상급병실 이용 추가비용',
  '이·미용비',
  '간병비와 기관별 비급여 이용료',
];

export function formatWon(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('ko-KR');
}

export function estimateLtc(input: LtcInput): LtcEstimate {
  return coreEstimateLtc(input);
}

export function estimatePlan(input: PlanState): PlanEstimate {
  return coreEstimatePlan(input);
}

export function verdictFor(input: PlanState, confirmed: number | null, options?: { includeStatutory?: boolean }): BudgetVerdict {
  return coreVerdictFor(input, confirmed, options);
}

export function gradeLabel(grade: LtcGrade): string {
  return LTC_GRADES.find((g) => g.id === grade)?.label ?? grade;
}

export function careTypeLabel(type: LtcCareType): string {
  if (type === 'facility') return '시설 입소(요양원)';
  if (type === 'daycare') return '주야간보호';
  return '재가 방문(방문요양)';
}

export function reductionLabel(reduction: LtcReduction): string {
  return LTC_REDUCTIONS.find((r) => r.id === reduction)?.label ?? reduction;
}

export function budgetLabel(source: 'budget' | 'estimate' | null): string {
  if (source === 'budget') return '우리 가족 월 예산';
  if (source === 'estimate') return '시뮬레이션 예상 예산';
  return '예산';
}

/** 1단계 시뮬레이터 결과를 요약문·인쇄 시트에 넣는 줄 목록. */
export function planSummaryLines(plan: PlanState): string[] {
  const est = estimatePlan(plan);
  const head = `1단계 월 예상 예산 (${LTC_RATES.effective}): ${gradeLabel(est.grade)}, ${careTypeLabel(est.careType)}, ${reductionLabel(est.reduction)}`;
  const lines: string[] = [head];
  if (!est.valid || est.copay === null || est.baseAmount === null || est.monthlyTotal === null) {
    lines.push(`- ${est.notes[0] ?? '이 조합은 장기요양 급여를 이용할 수 없어요.'}`);
    return lines;
  }
  lines.push(
    `- 법정 본인부담금 ${formatWon(est.copay)} (${est.basisLabel} ${formatWon(est.baseAmount)} × 본인부담 ${Math.round(est.copayRate * 100)}%, 공단 부담 ${formatWon(est.publicShare ?? 0)})`,
  );
  if (est.nonCovered.length) {
    est.nonCovered.forEach((item) => lines.push(`- 비급여 ${item.label} ${formatWon(item.monthly)} (${item.detail})`));
  } else {
    lines.push('- 비급여 항목 선택 없음 (식대·상급침실은 상담 때 실제 금액 확인)');
  }
  lines.push(`- 비급여 합산 ${formatWon(est.nonCoveredTotal)} · 월 예상 예산 합계 ${formatWon(est.monthlyTotal)}`);
  if (est.budget !== null && est.budgetDelta !== null) {
    lines.push(
      est.budgetDelta >= 0
        ? `- 우리 가족 월 예산 ${formatWon(est.budget)} 대비 여유 ${formatWon(est.budgetDelta)}`
        : `- 우리 가족 월 예산 ${formatWon(est.budget)} 대비 초과 ${formatWon(-est.budgetDelta)}`,
    );
  } else {
    lines.push('- 우리 가족 월 예산은 아직 입력하지 않았어요. (가족 월 예산을 넣으면 적정·초과를 바로 판정해요)');
  }
  lines.push(`- ${NON_COVERED_DEFAULTS.note}`);
  lines.push('- 출처: 국민건강보험공단 노인장기요양보험 2026.1.1 기준 · 보건복지부 고시(2026.1.1 시행) · 노인장기요양보험법 시행령 제15조의8. 요양병원은 건강보험이라 이 계산과 달라요.');
  return lines;
}

/** 상담 기록지 판정 문구 한 줄. */
export function verdictSummary(verdict: BudgetVerdict): string {
  if (verdict.state === 'invalid') {
    return '예산 판정 불가: 1단계에서 이 등급·이용 형태 조합은 장기요양 급여를 이용할 수 없어요.';
  }
  if (verdict.state === 'pending') {
    return '비용 확인 후 판정: 전화 상담에서 월 비용(비급여 포함)을 확인해 적어 주세요.';
  }
  if (verdict.state === 'nobudget') {
    return '가족 월 예산을 1단계에서 입력하면 적정·초과를 판정해요.';
  }
  const base = budgetLabel(verdict.baselineSource);
  const left = verdict.remaining ?? 0;
  const over = verdict.over ?? 0;
  const cmp = verdict.state === 'fit' ? `적정 (여유 ${formatWon(left)})` : `초과 (+${formatWon(over)})`;
  return `예산 ${cmp}: 법정 ${formatWon(verdict.copay ?? 0)} + 확인 비급여 ${formatWon(verdict.confirmed ?? 0)} = ${formatWon(verdict.total ?? 0)} / ${base} ${formatWon(verdict.baseline ?? 0)}`;
}

export function planFromRaw(raw: unknown): PlanState {
  return coreNormalize(raw);
}
