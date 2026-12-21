// 돌봄 준비 시트: 월 예상 비용 계산과 예산 적합성 판정의 순수 계산 모듈.
// 화면(TS)과 단위 테스트(node --test)가 같은 함수를 쓴다.
//
// 법정 본인부담금은 국민건강보험공단 노인장기요양보험 2026.1.1 기준
// (월 한도액·노인요양시설 1일 급여비용, 보건복지부 고시 제2025-247호, 시행령 제15조의8)을 따른다.
// 비급여는 시설이 정하는 금액이라 법정 기준이 없다. 기본값은 국민건강보험공단 장기요양기관 정보에
// 공개된 2026년 신고 금액의 중간값(식재료비 하루 10,500원, 상급침실 1인실 하루 6,667원)을 참고한
// 예시이며, 보호자가 상담에서 확인한 금액으로 바꿔 쓴다.

export const GRADE_IDS = ['1', '2', '3', '4', '5', 'cognition'];
export const CARE_IDS = ['facility', 'home', 'daycare'];
export const REDUCTION_IDS = ['none', '40', '60', 'medical'];

export const LTC_RATES = {
  effective: '2026.1.1 기준',
  sourceLabel: '국민건강보험공단 노인장기요양보험 2026년 월 한도액·급여비용',
  sourceUrl: 'https://www.longtermcare.or.kr/',
  // 재가급여(복지용구 제외) 월 한도액. 주야간보호도 재가급여라 같은 한도액을 쓴다.
  homeMonthlyLimit: { '1': 2512900, '2': 2331200, '3': 1528200, '4': 1409700, '5': 1208900, cognition: 676320 },
  // 노인요양시설(요양원) 1일당 급여비용 (요양보호사 입소자 2.1명당 1명 기준)
  facilityDailyFee: { '1': 93070, '2': 86340, '3': 81540, '4': 81540, '5': 81540, cognition: 0 },
  facilityDays: 30,
  daysPerMonth: 30,
  // 본인부담률: 재가 15%, 시설 20%. 40% 감경 시 60%만, 60% 감경 시 40%만 부담.
  copayRate: {
    home: { none: 0.15, '40': 0.09, '60': 0.06, medical: 0 },
    daycare: { none: 0.15, '40': 0.09, '60': 0.06, medical: 0 },
    facility: { none: 0.2, '40': 0.12, '60': 0.08, medical: 0 },
  },
};

export const NON_COVERED_DEFAULTS = {
  mealDaily: 10500,
  premiumRoomDaily: 6667,
  note: '비급여는 시설이 정하는 금액이라 법정 기준이 없어요. 기본값은 국민건강보험공단 장기요양기관 정보에 공개된 2026년 신고 금액의 중간값(식재료비 하루 10,500원, 상급침실 1인실 하루 6,667원)을 참고한 예시예요. 상담에서 확인한 실제 금액으로 바꿔 보세요.',
};

export const DEFAULT_PLAN = {
  grade: '3',
  careType: 'facility',
  reduction: 'none',
  meal: true,
  mealDaily: NON_COVERED_DEFAULTS.mealDaily,
  premiumRoom: false,
  premiumRoomDaily: NON_COVERED_DEFAULTS.premiumRoomDaily,
  budget: null,
};

function toAmount(value, fallback) {
  if (value === null || value === undefined) return fallback;
  let n;
  if (typeof value === 'number') {
    n = value;
  } else {
    const digits = String(value).replace(/[^0-9]/g, '');
    if (digits === '') return fallback;
    n = Number(digits);
  }
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(Math.min(n, 50_000_000));
}

/** 저장값·입력값을 안전한 PlanState로 정리한다. 잘못된 값은 기본값으로 돌아간다. */
export function normalizePlan(raw) {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const grade = GRADE_IDS.includes(obj.grade) ? obj.grade : DEFAULT_PLAN.grade;
  const careType = CARE_IDS.includes(obj.careType) ? obj.careType : DEFAULT_PLAN.careType;
  const reduction = REDUCTION_IDS.includes(obj.reduction) ? obj.reduction : DEFAULT_PLAN.reduction;
  const meal = typeof obj.meal === 'boolean' ? obj.meal : DEFAULT_PLAN.meal;
  const premiumRoom = typeof obj.premiumRoom === 'boolean' ? obj.premiumRoom : DEFAULT_PLAN.premiumRoom;
  const budgetRaw = obj.budget;
  const budget = budgetRaw === null || budgetRaw === undefined || budgetRaw === '' ? null : toAmount(budgetRaw, null);
  return {
    grade,
    careType,
    reduction,
    meal,
    mealDaily: toAmount(obj.mealDaily, DEFAULT_PLAN.mealDaily),
    premiumRoom,
    premiumRoomDaily: toAmount(obj.premiumRoomDaily, DEFAULT_PLAN.premiumRoomDaily),
    budget: budget && budget > 0 ? budget : null,
  };
}

/** 장기요양 법정 본인부담금만 계산한다. */
export function estimateLtc(input) {
  const grade = GRADE_IDS.includes(input?.grade) ? input.grade : DEFAULT_PLAN.grade;
  const careType = CARE_IDS.includes(input?.careType) ? input.careType : DEFAULT_PLAN.careType;
  const reduction = REDUCTION_IDS.includes(input?.reduction) ? input.reduction : DEFAULT_PLAN.reduction;
  const rate = LTC_RATES.copayRate[careType][reduction];
  const notes = [];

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
    notes.push(`노인요양시설 1일 급여비용 ${daily.toLocaleString('ko-KR')}원 × ${LTC_RATES.facilityDays}일 기준이에요. 입소 일수와 기관 유형(공동생활가정 등)에 따라 달라져요.`);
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
  if (careType === 'daycare') {
    notes.push('주야간보호는 재가급여라 월 한도액 안에서 이용 시간·일수에 따라 본인부담금이 달라져요. 한도액을 넘겨 이용한 비용은 전액 본인이 부담해요.');
  } else {
    notes.push('재가급여 월 한도액을 모두 쓴 경우를 가정한 금액이에요. 한도액을 넘겨 이용한 비용은 전액 본인이 부담해요.');
  }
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

/** 1단계 시뮬레이터: 법정 본인부담금 + 비급여(식대·상급침실) = 월 예상 예산. */
export function estimatePlan(input) {
  const plan = normalizePlan(input);
  const ltc = estimateLtc(plan);
  const days = LTC_RATES.daysPerMonth;
  const nonCovered = [];
  if (plan.meal) {
    nonCovered.push({
      id: 'meal',
      label: '식대(식사재료비)',
      daily: plan.mealDaily,
      days,
      monthly: plan.mealDaily * days,
      detail: `하루 ${plan.mealDaily.toLocaleString('ko-KR')}원 × ${days}일`,
    });
  }
  if (plan.premiumRoom) {
    nonCovered.push({
      id: 'room',
      label: '상급침실 이용료',
      daily: plan.premiumRoomDaily,
      days,
      monthly: plan.premiumRoomDaily * days,
      detail: `하루 ${plan.premiumRoomDaily.toLocaleString('ko-KR')}원 × ${days}일`,
    });
  }
  const nonCoveredTotal = nonCovered.reduce((sum, item) => sum + item.monthly, 0);
  const monthlyTotal = ltc.valid && ltc.copay !== null ? ltc.copay + nonCoveredTotal : null;
  const budgetDelta = plan.budget !== null && monthlyTotal !== null ? plan.budget - monthlyTotal : null;
  return {
    plan,
    valid: ltc.valid,
    grade: ltc.grade,
    careType: ltc.careType,
    reduction: ltc.reduction,
    copayRate: ltc.copayRate,
    baseAmount: ltc.baseAmount,
    copay: ltc.copay,
    publicShare: ltc.publicShare,
    basisLabel: ltc.basisLabel,
    notes: ltc.notes,
    nonCovered,
    nonCoveredTotal,
    monthlyTotal,
    budget: plan.budget,
    budgetDelta,
  };
}

/**
 * 3단계 전화 상담 기록의 실제 확인 비급여액과 1단계 예산을 비교한다.
 * - confirmed: 실제 확인된 월 비급여 비용(원). 아직 확인 전이면 null.
 * - 기준선: 가족 월 예산을 넣었으면 그 예산, 없으면 1단계 시뮬레이터의 월 예상 예산.
 * - options.includeStatutory: false면 장기요양 법정 본인부담금 없이 확인 비용만으로 비교한다(산후조리원 등).
 */
export function verdictFor(input, confirmed, options = {}) {
  const estimate = estimatePlan(input);
  const includeStatutory = options.includeStatutory !== false;
  const confirmedAmount = confirmed === null || confirmed === undefined || Number.isNaN(confirmed) ? null : toAmount(confirmed, null);
  if (!includeStatutory) {
    const budget = estimate.budget;
    if (confirmedAmount === null) {
      return { state: 'pending', copay: 0, confirmed: null, total: null, baseline: budget, baselineSource: budget !== null ? 'budget' : null, remaining: null, over: null };
    }
    if (budget === null) {
      return { state: 'nobudget', copay: 0, confirmed: confirmedAmount, total: confirmedAmount, baseline: null, baselineSource: null, remaining: null, over: null };
    }
    const diff = budget - confirmedAmount;
    return {
      state: diff >= 0 ? 'fit' : 'over',
      copay: 0,
      confirmed: confirmedAmount,
      total: confirmedAmount,
      baseline: budget,
      baselineSource: 'budget',
      remaining: diff >= 0 ? diff : null,
      over: diff < 0 ? -diff : null,
    };
  }
  if (!estimate.valid || estimate.copay === null) {
    return { state: 'invalid', copay: null, confirmed: null, total: null, baseline: null, baselineSource: null, remaining: null, over: null };
  }
  const baselineSource = estimate.budget !== null ? 'budget' : 'estimate';
  const baseline = estimate.budget !== null ? estimate.budget : estimate.monthlyTotal;
  if (confirmedAmount === null) {
    return { state: 'pending', copay: estimate.copay, confirmed: null, total: null, baseline, baselineSource, remaining: null, over: null };
  }
  const total = estimate.copay + confirmedAmount;
  const diff = baseline - total;
  return {
    state: diff >= 0 ? 'fit' : 'over',
    copay: estimate.copay,
    confirmed: confirmedAmount,
    total,
    baseline,
    baselineSource,
    remaining: diff >= 0 ? diff : null,
    over: diff < 0 ? -diff : null,
  };
}
