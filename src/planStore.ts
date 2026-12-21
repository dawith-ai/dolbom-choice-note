// 1단계 시뮬레이터(보호자 상황·비급여·가족 월 예산)를 홈과 지역 상담 시트가 함께 쓰도록
// 이 브라우저(localStorage)에만 저장한다. 서버로 보내지 않는다.

import { normalizePlan } from './planMath.mjs';
import type { PlanState } from './planMath.d.mts';

const PLAN_KEY = 'dolbom-plan:v1';

export function loadPlan(): PlanState {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return normalizePlan(null);
    return normalizePlan(JSON.parse(raw));
  } catch {
    return normalizePlan(null);
  }
}

export function savePlan(plan: PlanState): void {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
  } catch {
    /* private mode or full storage: the plan still works for this visit */
  }
}
