import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLAN,
  LTC_RATES,
  estimateLtc,
  estimatePlan,
  normalizePlan,
  verdictFor,
} from '../../src/planMath.mjs';

test('시설급여 법정 본인부담금: 3~5등급 일반 20% (2026 수가)', () => {
  const est = estimateLtc({ grade: '3', careType: 'facility', reduction: 'none' });
  assert.equal(est.valid, true);
  assert.equal(est.baseAmount, 81540 * 30);
  assert.equal(est.copay, 489240);
  assert.equal(est.publicShare, 2446200 - 489240);
  assert.equal(estimateLtc({ grade: '1', careType: 'facility', reduction: 'none' }).copay, 558420);
  assert.equal(estimateLtc({ grade: '2', careType: 'facility', reduction: 'none' }).copay, 518040);
});

test('재가급여·주야간보호 법정 본인부담금: 월 한도액의 15%', () => {
  const home = estimateLtc({ grade: '1', careType: 'home', reduction: 'none' });
  assert.equal(home.baseAmount, 2512900);
  assert.equal(home.copay, 376935);
  const daycare = estimateLtc({ grade: '1', careType: 'daycare', reduction: 'none' });
  assert.equal(daycare.copay, 376935);
  assert.equal(daycare.careType, 'daycare');
  const cog = estimateLtc({ grade: 'cognition', careType: 'daycare', reduction: 'none' });
  assert.equal(cog.valid, true);
  assert.equal(cog.baseAmount, 676320);
  assert.equal(cog.copay, 101448);
});

test('감경·의료급여: 40%는 60% 부담, 60%는 40% 부담, 의료급여는 면제', () => {
  assert.equal(estimateLtc({ grade: '1', careType: 'home', reduction: '40' }).copay, Math.round(2512900 * 0.09));
  assert.equal(estimateLtc({ grade: '1', careType: 'home', reduction: '60' }).copay, 150774);
  assert.equal(estimateLtc({ grade: '3', careType: 'facility', reduction: '40' }).copay, 293544);
  assert.equal(estimateLtc({ grade: '3', careType: 'facility', reduction: '60' }).copay, 195696);
  assert.equal(estimateLtc({ grade: '3', careType: 'facility', reduction: 'medical' }).copay, 0);
});

test('인지지원등급은 시설급여 대상이 아니다', () => {
  const est = estimateLtc({ grade: 'cognition', careType: 'facility', reduction: 'none' });
  assert.equal(est.valid, false);
  assert.equal(est.copay, null);
  assert.match(est.notes[0], /인지지원등급은 시설급여 대상이 아니에요/);
  assert.equal(estimatePlan({ ...DEFAULT_PLAN, grade: 'cognition', careType: 'facility' }).monthlyTotal, null);
});

test('1단계 월 예상 예산: 법정 본인부담금 + 비급여(식대·상급침실) 합산', () => {
  const base = estimatePlan({ ...DEFAULT_PLAN, grade: '3', careType: 'facility', reduction: 'none', meal: true, premiumRoom: false, budget: null });
  assert.equal(base.copay, 489240);
  assert.equal(base.nonCoveredTotal, 10500 * 30);
  assert.equal(base.monthlyTotal, 489240 + 315000);
  assert.equal(base.budgetDelta, null);

  const both = estimatePlan({ ...DEFAULT_PLAN, grade: '3', careType: 'facility', reduction: 'none', meal: true, premiumRoom: true });
  assert.equal(both.nonCoveredTotal, 315000 + 6667 * 30);
  assert.equal(both.monthlyTotal, 489240 + 315000 + 200010);

  const none = estimatePlan({ ...DEFAULT_PLAN, meal: false, premiumRoom: false });
  assert.equal(none.nonCoveredTotal, 0);
  assert.equal(none.monthlyTotal, 489240);
});

test('가족 월 예산 대비 여유·초과를 계산한다', () => {
  const fit = estimatePlan({ ...DEFAULT_PLAN, meal: true, premiumRoom: false, budget: 900000 });
  assert.equal(fit.budgetDelta, 900000 - 804240);
  const over = estimatePlan({ ...DEFAULT_PLAN, meal: true, premiumRoom: false, budget: 700000 });
  assert.equal(over.budgetDelta, 700000 - 804240);
  assert.ok(over.budgetDelta < 0);
});

test('3단계 판정: 확인된 월 비급여가 없으면 확인 전, 예산과 비교해 적정·초과', () => {
  const plan = normalizePlan({ ...DEFAULT_PLAN, budget: 700000 });
  assert.equal(verdictFor(plan, null).state, 'pending');
  assert.equal(verdictFor(plan, null).copay, 489240);

  const exact = verdictFor(plan, 210760);
  assert.equal(exact.state, 'fit');
  assert.equal(exact.total, 700000);
  assert.equal(exact.remaining, 0);

  const over = verdictFor(plan, 300000);
  assert.equal(over.state, 'over');
  assert.equal(over.total, 789240);
  assert.equal(over.over, 89240);
});

test('가족 예산을 비우면 1단계 시뮬레이션 예상 예산을 기준으로 판정한다', () => {
  const plan = normalizePlan({ ...DEFAULT_PLAN, meal: true, premiumRoom: false, budget: null });
  const v = verdictFor(plan, 315000);
  assert.equal(v.baselineSource, 'estimate');
  assert.equal(v.baseline, 804240);
  assert.equal(v.state, 'fit');
  assert.equal(v.remaining, 0);
});

test('장기요양 대상이 아닌 업종은 확인 비용만으로 가족 예산과 비교한다', () => {
  const plan = normalizePlan({ ...DEFAULT_PLAN, budget: 1500000 });
  const over = verdictFor(plan, 2000000, { includeStatutory: false });
  assert.equal(over.state, 'over');
  assert.equal(over.copay, 0);
  assert.equal(over.over, 500000);
  const noBudget = verdictFor({ ...DEFAULT_PLAN, budget: null }, 2000000, { includeStatutory: false });
  assert.equal(noBudget.state, 'nobudget');
});

test('저장값·입력값 정리: 잘못된 값은 기본값, 숫자 문자열은 숫자로', () => {
  const d = normalizePlan(null);
  assert.deepEqual(d, DEFAULT_PLAN);
  const dirty = normalizePlan({ grade: '9', careType: 'x', reduction: 'y', meal: 'yes', mealDaily: -5, premiumRoom: true, premiumRoomDaily: '8,000', budget: '900000' });
  assert.equal(dirty.grade, '3');
  assert.equal(dirty.careType, 'facility');
  assert.equal(dirty.reduction, 'none');
  assert.equal(dirty.meal, true);
  assert.equal(dirty.mealDaily, 10500);
  assert.equal(dirty.premiumRoom, true);
  assert.equal(dirty.premiumRoomDaily, 8000);
  assert.equal(dirty.budget, 900000);
  assert.equal(normalizePlan({ budget: '0' }).budget, null);
  assert.equal(LTC_RATES.effective, '2026.1.1 기준');
});
