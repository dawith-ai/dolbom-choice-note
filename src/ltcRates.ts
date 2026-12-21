// 노인장기요양보험 간이 본인부담금 계산 (2026.1.1 기준).
// 수치는 국민건강보험공단 노인장기요양보험 누리집의 2026년 월 한도액·급여비용과
// 보건복지부 고시 제2025-247호(2026.1.1 시행), 노인장기요양보험법 시행령 제15조의8을 따른다.
// 값은 추정치이며 실제 청구액은 이용 일수·수가·감경 여부에 따라 달라진다.

export type LtcGrade = '1' | '2' | '3' | '4' | '5' | 'cognition';
export type LtcCareType = 'facility' | 'home';
export type LtcReduction = 'none' | '40' | '60' | 'medical';

export interface LtcInput {
  grade: LtcGrade;
  careType: LtcCareType;
  reduction: LtcReduction;
}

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
  { id: 'home', label: '재가 방문 (방문요양·주야간보호 등)' },
];

export const LTC_REDUCTIONS: { id: LtcReduction; label: string }[] = [
  { id: 'none', label: '일반 (감경 없음)' },
  { id: '40', label: '40% 감경' },
  { id: '60', label: '60% 감경' },
  { id: 'medical', label: '의료급여 수급자 (본인부담 면제)' },
];

export const LTC_RATES = {
  effective: '2026.1.1 기준',
  sourceLabel: '국민건강보험공단 노인장기요양보험 2026년 월 한도액·급여비용',
  sourceUrl: 'https://www.longtermcare.or.kr/',
  noticeUrl: 'https://www.law.go.kr/',
  // 재가급여(복지용구 제외) 월 한도액
  homeMonthlyLimit: { '1': 2512900, '2': 2331200, '3': 1528200, '4': 1409700, '5': 1208900, cognition: 676320 } as Record<LtcGrade, number>,
  // 노인요양시설(요양원) 1일당 급여비용 (요양보호사 입소자 2.1명당 1명 기준)
  facilityDailyFee: { '1': 93070, '2': 86340, '3': 81540, '4': 81540, '5': 81540, cognition: 0 } as Record<LtcGrade, number>,
  facilityDays: 30,
  // 본인부담률: 재가 15%, 시설 20%. 40% 감경 시 60%만, 60% 감경 시 40%만 부담.
  copayRate: {
    home: { none: 0.15, '40': 0.09, '60': 0.06, medical: 0 } as Record<LtcReduction, number>,
    facility: { none: 0.2, '40': 0.12, '60': 0.08, medical: 0 } as Record<LtcReduction, number>,
  },
};

export const LTC_NON_COVERED = [
  '식사재료비(식대)',
  '상급침실·상급병실 이용 추가비용',
  '이·미용비',
  '간병비와 기관별 비급여 이용료',
];

export interface LtcEstimate {
  valid: boolean;
  grade: LtcGrade;
  careType: LtcCareType;
  reduction: LtcReduction;
  copayRate: number;
  /** 계산 기준이 되는 금액: 재가 월 한도액 또는 시설 30일 급여비용 */
  baseAmount: number | null;
  /** 예상 본인부담금 */
  copay: number | null;
  /** 공단 부담금(급여비용에서 본인부담금을 뺀 금액) */
  publicShare: number | null;
  basisLabel: string;
  notes: string[];
}

export function formatWon(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

export function estimateLtc(input: LtcInput): LtcEstimate {
  const { grade, careType, reduction } = input;
  const rate = LTC_RATES.copayRate[careType][reduction];
  const notes: string[] = [];

  if (careType === 'facility' && grade === 'cognition') {
    return {
      valid: false,
      grade,
      careType,
      reduction,
      copayRate: rate,
      baseAmount: null,
      copay: null,
      publicShare: null,
      basisLabel: '시설급여(요양원 입소)',
      notes: ['인지지원등급은 시설급여 대상이 아니에요. 주야간보호·종일 방문요양 같은 재가급여만 이용할 수 있어요.'],
    };
  }

  if (careType === 'facility') {
    const daily = LTC_RATES.facilityDailyFee[grade];
    const baseAmount = daily * LTC_RATES.facilityDays;
    const copay = Math.round(baseAmount * rate);
    if (grade === '3' || grade === '4' || grade === '5') {
      notes.push('3~5등급은 등급판정위원회에서 시설급여가 필요하다고 인정받은 경우에만 요양원(시설급여)을 이용할 수 있어요.');
    }
    notes.push(`노인요양시설 1일 급여비용 ${formatWon(daily)} × ${LTC_RATES.facilityDays}일 기준이에요. 입소 일수와 기관 유형(공동생활가정 등)에 따라 달라져요.`);
    return {
      valid: true,
      grade,
      careType,
      reduction,
      copayRate: rate,
      baseAmount,
      copay,
      publicShare: baseAmount - copay,
      basisLabel: '시설급여 30일 급여비용',
      notes,
    };
  }

  const baseAmount = LTC_RATES.homeMonthlyLimit[grade];
  const copay = Math.round(baseAmount * rate);
  notes.push('재가급여 월 한도액을 모두 쓴 경우를 가정한 금액이에요. 한도액을 넘겨 이용한 비용은 전액 본인이 부담해요.');
  if (grade === 'cognition') {
    notes.push('인지지원등급은 주야간보호(치매전담실 포함)·단기보호·종일 방문요양 등 정해진 재가급여만 이용할 수 있어요.');
  }
  return {
    valid: true,
    grade,
    careType,
    reduction,
    copayRate: rate,
    baseAmount,
    copay,
    publicShare: baseAmount - copay,
    basisLabel: '재가급여 월 한도액',
    notes,
  };
}

export function gradeLabel(grade: LtcGrade): string {
  return LTC_GRADES.find((g) => g.id === grade)?.label ?? grade;
}

export function careTypeLabel(type: LtcCareType): string {
  return type === 'facility' ? '시설 입소(요양원)' : '재가 방문(방문요양 등)';
}

export function reductionLabel(reduction: LtcReduction): string {
  return LTC_REDUCTIONS.find((r) => r.id === reduction)?.label ?? reduction;
}

/** 노트 복사·인쇄 요약문에 들어가는 한 줄 설명. 계산이 불가능한 조합이면 안내 문장을 돌려준다. */
export function ltcSummaryLines(input: LtcInput): string[] {
  const est = estimateLtc(input);
  const head = `장기요양 본인부담금 간이 계산 (${LTC_RATES.effective}): ${gradeLabel(input.grade)}, ${careTypeLabel(input.careType)}, ${reductionLabel(input.reduction)}`;
  if (!est.valid || est.copay === null || est.baseAmount === null) {
    return [head, `- ${est.notes[0]}`];
  }
  const lines = [
    head,
    `- ${est.basisLabel} ${formatWon(est.baseAmount)} × 본인부담 ${Math.round(est.copayRate * 100)}% = 예상 본인부담금 ${formatWon(est.copay)} (공단 부담 ${formatWon(est.publicShare ?? 0)})`,
  ];
  for (const note of est.notes) lines.push(`- ${note}`);
  lines.push(`- 별도 전액 본인부담(비급여): ${LTC_NON_COVERED.join(', ')}`);
  lines.push('- 출처: 국민건강보험공단 노인장기요양보험 2026.1.1 기준. 요양병원은 건강보험이라 이 계산과 달라요. 실제 금액은 기관·등급·감경 여부에 따라 확인하세요.');
  return lines;
}
