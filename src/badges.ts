// 후보 카드에 붙는 구분 뱃지: AI 6곳 연속 언급 / 6곳 만장일치 / 신규 진입 / 단독 언급.
// 모든 값은 스냅샷의 candidate(weekly, aiCountWeek, prevInTop10)에서만 계산한다.

import type { Candidate } from './types';

export type BadgeKind = 'all-streak' | 'unanimous' | 'new' | 'single';

export interface CandidateBadge {
  id: BadgeKind;
  label: string;
  hint: string;
}

/** 이번 주까지 AI 전부(모델 수)가 연속으로 언급한 주 수. 예: 2면 이번 주와 지난주 모두 6곳 언급. */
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
      label: `AI ${modelCount}곳 연속 언급 ${streak}주`,
      hint: `이번 주를 포함해 ${streak}주 연속으로 AI ${modelCount}곳이 모두 이 기관을 언급했어요.`,
    });
  } else if (c.aiCountWeek === modelCount) {
    badges.push({
      id: 'unanimous',
      label: `AI ${modelCount}곳 모두 언급`,
      hint: `이번 주 AI ${modelCount}곳이 모두 이 기관을 언급했어요.`,
    });
  }
  if (!c.prevInTop10 && c.aiCountWeek >= 1) {
    badges.push({
      id: 'new',
      label: '신규 진입',
      hint: '지난주에는 상위 10곳 밖이었는데 이번 주 처음으로 언급됐어요.',
    });
  }
  if (c.aiCountWeek === 1) {
    badges.push({
      id: 'single',
      label: '단독 언급',
      hint: `이번 주에는 AI ${modelCount}곳 중 1곳만 이 기관을 언급했어요.`,
    });
  }
  return badges;
}
