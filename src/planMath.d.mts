export type LtcGrade = '1' | '2' | '3' | '4' | '5' | 'cognition';
export type LtcCareType = 'facility' | 'home' | 'daycare';
export type LtcReduction = 'none' | '40' | '60' | 'medical';

export interface LtcInput {
  grade: LtcGrade;
  careType: LtcCareType;
  reduction: LtcReduction;
}

export interface PlanState extends LtcInput {
  meal: boolean;
  mealDaily: number;
  premiumRoom: boolean;
  premiumRoomDaily: number;
  budget: number | null;
}

export interface LtcEstimate {
  valid: boolean;
  grade: LtcGrade;
  careType: LtcCareType;
  reduction: LtcReduction;
  copayRate: number;
  baseAmount: number | null;
  copay: number | null;
  publicShare: number | null;
  basisLabel: string;
  notes: string[];
}

export interface NonCoveredItem {
  id: 'meal' | 'room';
  label: string;
  daily: number;
  days: number;
  monthly: number;
  detail: string;
}

export interface PlanEstimate extends LtcEstimate {
  plan: PlanState;
  nonCovered: NonCoveredItem[];
  nonCoveredTotal: number;
  monthlyTotal: number | null;
  budget: number | null;
  budgetDelta: number | null;
}

export type VerdictState = 'invalid' | 'pending' | 'fit' | 'over' | 'nobudget';

export interface BudgetVerdict {
  state: VerdictState;
  copay: number | null;
  confirmed: number | null;
  total: number | null;
  baseline: number | null;
  baselineSource: 'budget' | 'estimate' | null;
  remaining: number | null;
  over: number | null;
}

export const GRADE_IDS: string[];
export const CARE_IDS: string[];
export const REDUCTION_IDS: string[];
export const LTC_RATES: {
  effective: string;
  sourceLabel: string;
  sourceUrl: string;
  homeMonthlyLimit: Record<LtcGrade, number>;
  facilityDailyFee: Record<LtcGrade, number>;
  facilityDays: number;
  daysPerMonth: number;
  copayRate: Record<LtcCareType, Record<LtcReduction, number>>;
};
export const NON_COVERED_DEFAULTS: { mealDaily: number; premiumRoomDaily: number; note: string };
export const DEFAULT_PLAN: PlanState;

export function normalizePlan(raw: unknown): PlanState;
export function estimateLtc(input: LtcInput): LtcEstimate;
export function estimatePlan(input: PlanState | Partial<PlanState> | unknown): PlanEstimate;
export function verdictFor(
  input: PlanState | Partial<PlanState> | unknown,
  confirmed: number | string | null | undefined,
  options?: { includeStatutory?: boolean },
): BudgetVerdict;
