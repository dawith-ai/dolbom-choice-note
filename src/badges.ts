// 상담 후보 카드에 붙는 근거 구분 뱃지:
// 같은 주 응답 6곳 모두 언급(연속 주 수) / 6곳 모두 언급 / 이번 주 새로 등장 / 1곳만 언급.
// 모든 값은 스냅샷의 candidate(weekly, aiCountWeek, prevInTop10)에서만 계산한다.

import type { Candidate } from './types';

export type BadgeKind = 'all-streak' | 'unanimous' | 'new' | 'single';

export interface CandidateBadge {
  id: BadgeKind;
  label: string;
  hint: string;
}

/** 이번 주까지 같은 주 응답 전부(모델 수)가 연속으로 언급한 주 수. 예: 2면 이번 주와 지난주 모두 6곳 언급. */
export function allModelsStreak(c: Candidate, modelCount: number): number {
  let streak = 0;
  for (let i = c.weekly.length - 1; i >= 0; i -= 1) {
    if (c.weekly[i].aiCount === modelCount) streak += 1;
    else break;
  }
  return streak;
}

export function candidateBadges(c: Candidate, modelCount: number): CandidateBadge[] {
  const badges: CandidateBadge[] = [];
  const streak = allModelsStreak(c, modelCount);
  if (streak >= 2) {
    badges.push({
      id: 'all-streak',
      label: `응답 ${modelCount}곳 모두 언급 ${streak}주 연속`,
      hint: `이번 주를 포함해 ${streak}주 연속으로 같은 주 응답 ${modelCount}곳이 모두 이 기관을 언급했어요.`,
    });
  } else if (c.aiCountWeek === modelCount) {
    badges.push({
      id: 'unanimous',
      label: `응답 ${modelCount}곳 모두 언급`,
      hint: `이번 주 같은 주 응답 ${modelCount}곳이 모두 이 기관을 언급했어요.`,
    });
  }
  if (!c.prevInTop10 && c.aiCountWeek >= 1) {
    badges.push({
      id: 'new',
      label: '이번 주 새로 등장',
      hint: '지난주에는 상위 10곳 밖이었는데 이번 주 처음으로 언급됐어요. 최근에 생긴 기관일 수 있으니 방문 일정과 인력까지 확인하세요.',
    });
  }
  if (c.aiCountWeek === 1) {
    badges.push({
      id: 'single',
      label: '1곳만 언급',
      hint: `이번 주에는 같은 주 응답 ${modelCount}곳 중 1곳만 이 기관을 언급했어요. 근거가 적으니 다른 조건의 문장 근거도 함께 확인하세요.`,
    });
  }
  return badges;
}
