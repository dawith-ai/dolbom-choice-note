// 1단계: 보호자 상황 입력 & 월 예상 비용 시뮬레이터 카드.
// 어르신 장기요양등급·감경·이용 형태와 비급여(식대·상급침실)를 고르면
// 국민건강보험공단 2026 기준 월 법정 본인부담금 + 비급여 합산 예상 예산을 바로 계산한다.

import { h } from '../ui';
import {
  LTC_CARE_TYPES,
  LTC_GRADES,
  LTC_RATES,
  LTC_REDUCTIONS,
  NON_COVERED_DEFAULTS,
  formatNumber,
  formatWon,
  gradeLabel,
  careTypeLabel,
  reductionLabel,
  planSummaryLines,
  verdictFor,
  budgetLabel,
} from '../ltcRates';
import { estimatePlan, normalizePlan } from '../planMath.mjs';
import type { PlanEstimate, PlanState } from '../planMath.d.mts';

function numberFromInput(value: string): number | null {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.min(n, 50_000_000) : null;
}

function selectField(
  id: string,
  labelText: string,
  options: { id: string; label: string }[],
  value: string,
  focusKey: string,
  onChange: (value: string) => void,
): HTMLElement {
  const select = h('select', {
    class: 'ltc-select',
    id,
    'data-focus-key': focusKey,
    onchange: (event: Event) => onChange((event.target as HTMLSelectElement).value),
  }) as HTMLSelectElement;
  for (const opt of options) {
    const option = document.createElement('option');
    option.value = opt.id;
    option.textContent = opt.label;
    if (opt.id === value) option.selected = true;
    select.appendChild(option);
  }
  return h('div', { class: 'ltc-field' }, h('label', { for: id, text: labelText }), select);
}

function planResultNode(est: PlanEstimate, ltcApplicable: boolean): HTMLElement {
  if (!ltcApplicable) {
    const budget = est.budget;
    return h(
      'div',
      { class: 'plan-result', 'data-plan-valid': 'true', role: 'status', 'aria-live': 'polite' },
      h('p', { class: 'plan-amount-label', text: '이 업종은 장기요양보험 대상이 아니에요' }),
      h('p', { class: 'plan-nonltc-note', text: '산후조리원·산후도우미는 이용 요금을 기관에 직접 확인해 3단계 상담 기록지에 적어 주세요. 가족 월 예산과 비교해 적정·초과를 판정해 드려요.' }),
      budget !== null
        ? h('p', { class: 'plan-budget-line', 'data-plan-budget-state': 'set', text: `우리 가족 월 예산 ${formatWon(budget)}을 기준으로 상담 기록을 판정해요.` })
        : h('p', { class: 'plan-budget-line', 'data-plan-budget-state': 'none', text: '가족 월 예산을 입력하면 상담 기록지에서 적정·초과를 판정해 드려요.' }),
    );
  }

  if (!est.valid || est.copay === null || est.baseAmount === null || est.monthlyTotal === null) {
    return h(
      'div',
      { class: 'plan-result invalid', 'data-plan-valid': 'false', role: 'status', 'aria-live': 'polite' },
      h('p', { class: 'plan-amount-label', text: '이 조합은 장기요양 급여를 이용할 수 없어요' }),
      h('p', { class: 'plan-warning', text: est.notes[0] ?? '등급과 이용 형태를 다시 확인해 주세요.' }),
    );
  }

  const ncDetail = est.nonCovered.length
    ? est.nonCovered.map((item) => `${item.label} ${formatWon(item.monthly)}`).join(' · ')
    : '선택한 비급여 없음';

  let budgetLine: HTMLElement;
  if (est.budget !== null && est.budgetDelta !== null) {
    const fit = est.budgetDelta >= 0;
    budgetLine = h(
      'p',
      {
        class: `plan-budget-line ${fit ? 'fit' : 'over'}`,
        'data-plan-budget-state': fit ? 'fit' : 'over',
        'data-plan-budget': String(est.budget),
      },
      `우리 가족 월 예산 ${formatWon(est.budget)} 대비 `,
      h('b', { text: fit ? `여유 ${formatWon(est.budgetDelta)}` : `${formatWon(-est.budgetDelta)} 초과` }),
    );
  } else {
    budgetLine = h('p', {
      class: 'plan-budget-line',
      'data-plan-budget-state': 'none',
      text: '우리 가족 월 예산을 입력하면 이 예상 예산이 적정한지 바로 보여 드려요.',
    });
  }

  return h(
    'div',
    { class: 'plan-result', 'data-plan-valid': 'true', role: 'status', 'aria-live': 'polite' },
    h('p', { class: 'plan-amount-label', text: '월 예상 예산 합계 (법정 본인부담금 + 비급여)' }),
    h('p', { class: 'plan-amount', 'data-plan-total': String(est.monthlyTotal), text: formatWon(est.monthlyTotal) }),
    h(
      'ul',
      { class: 'plan-breakdown' },
      h(
        'li',
        { class: 'plan-row plan-row-copay' },
        h('span', { class: 'plan-row-label', text: '법정 본인부담금' }),
        h('b', { class: 'plan-copay', 'data-plan-copay': String(est.copay), text: formatWon(est.copay) }),
        h('small', {
          text: `${est.basisLabel} ${formatWon(est.baseAmount)} × 본인부담 ${Math.round(est.copayRate * 100)}%`,
        }),
      ),
      h(
        'li',
        { class: 'plan-row plan-row-noncovered' },
        h('span', { class: 'plan-row-label', text: '비급여 합산' }),
        h('b', { class: 'plan-noncovered', 'data-plan-noncovered': String(est.nonCoveredTotal), text: formatWon(est.nonCoveredTotal) }),
        h('small', { text: ncDetail }),
      ),
      h(
        'li',
        { class: 'plan-row plan-row-public' },
        h('span', { class: 'plan-row-label', text: '공단 부담(참고)' }),
        h('b', { class: 'plan-public', text: formatWon(est.publicShare ?? 0) }),
        h('small', { text: '본인부담률을 뺀 급여비용이에요' }),
      ),
    ),
    budgetLine,
    h('ul', { class: 'plan-notes' }, ...est.notes.map((n) => h('li', { text: n }))),
  );
}

export interface PlanCardOptions {
  /** 장기요양보험 대상 업종인지. 산후조리원·산후도우미는 거짓. */
  ltcApplicable?: boolean;
  /** 지역 상담 시트에서 다시 계산할 때 쓰는 짧은 안내. */
  compact?: boolean;
}

export function planCard(initial: PlanState, onChange: (next: PlanState) => void, options: PlanCardOptions = {}): HTMLElement {
  const ltcApplicable = options.ltcApplicable !== false;
  let plan: PlanState = normalizePlan(initial);

  const resultHost = h('div', { class: 'plan-result-host' });

  function currentEstimate(): PlanEstimate {
    return estimatePlan(plan);
  }

  function paintResult(): void {
    resultHost.replaceChildren(planResultNode(currentEstimate(), ltcApplicable));
  }

  function update(patch: Partial<PlanState>): void {
    plan = normalizePlan({ ...plan, ...patch });
    paintResult();
    onChange(plan);
  }

  const controls = h(
    'div',
    { class: 'plan-controls' },
    ...(ltcApplicable
      ? [
          h(
            'div',
            { class: 'ltc-controls plan-ctc' },
            selectField('ltc-grade', '장기요양등급', LTC_GRADES, plan.grade, 'ltc-grade', (value) =>
              update({ grade: value as PlanState['grade'] }),
            ),
            selectField('ltc-type', '이용 형태', LTC_CARE_TYPES, plan.careType, 'ltc-type', (value) =>
              update({ careType: value as PlanState['careType'] }),
            ),
            selectField('ltc-reduction', '본인부담 감경', LTC_REDUCTIONS, plan.reduction, 'ltc-reduction', (value) =>
              update({ reduction: value as PlanState['reduction'] }),
            ),
          ),
        ]
      : []),
  );

  if (ltcApplicable) {
    const mealDaily = h('input', {
      class: 'plan-daily',
      id: 'plan-meal-daily',
      type: 'number',
      min: '0',
      step: '100',
      inputmode: 'numeric',
      'aria-label': '식대 하루 금액(원)',
      'data-focus-key': 'plan-meal-daily',
      oninput: (event: Event) => update({ mealDaily: numberFromInput((event.target as HTMLInputElement).value) ?? 0 }),
    }) as HTMLInputElement;
    mealDaily.value = String(plan.mealDaily);
    mealDaily.disabled = !plan.meal;

    const roomDaily = h('input', {
      class: 'plan-daily',
      id: 'plan-room-daily',
      type: 'number',
      min: '0',
      step: '100',
      inputmode: 'numeric',
      'aria-label': '상급침실 하루 금액(원)',
      'data-focus-key': 'plan-room-daily',
      oninput: (event: Event) => update({ premiumRoomDaily: numberFromInput((event.target as HTMLInputElement).value) ?? 0 }),
    }) as HTMLInputElement;
    roomDaily.value = String(plan.premiumRoomDaily);
    roomDaily.disabled = !plan.premiumRoom;

    controls.appendChild(
      h(
        'fieldset',
        { class: 'plan-noncovered-set' },
        h('legend', { text: '비급여 비용 (기관에서 확인한 금액으로 바꿔 보세요)' }),
        h(
          'div',
          { class: 'plan-nc-row' },
          h(
            'label',
            { class: 'plan-check', for: 'plan-meal' },
            h('input', {
              type: 'checkbox',
              id: 'plan-meal',
              'data-focus-key': 'plan-meal',
              checked: plan.meal ? true : undefined,
              onchange: (event: Event) => {
                const checked = (event.target as HTMLInputElement).checked;
                mealDaily.disabled = !checked;
                update({ meal: checked });
              },
            }),
            ' 식대(식사재료비)',
          ),
          h('span', { class: 'plan-nc-amount' }, '하루 ', mealDaily, ' 원 × 30일'),
        ),
        h(
          'div',
          { class: 'plan-nc-row' },
          h(
            'label',
            { class: 'plan-check', for: 'plan-room' },
            h('input', {
              type: 'checkbox',
              id: 'plan-room',
              'data-focus-key': 'plan-room',
              checked: plan.premiumRoom ? true : undefined,
              onchange: (event: Event) => {
                const checked = (event.target as HTMLInputElement).checked;
                roomDaily.disabled = !checked;
                update({ premiumRoom: checked });
              },
            }),
            ' 상급침실 이용료(1인실)',
          ),
          h('span', { class: 'plan-nc-amount' }, '하루 ', roomDaily, ' 원 × 30일'),
        ),
        h('p', { class: 'muted small plan-nc-note', text: `기본값은 2026년 신고 금액 중간값(식대 하루 ${formatNumber(NON_COVERED_DEFAULTS.mealDaily)}원, 1인실 하루 ${formatNumber(NON_COVERED_DEFAULTS.premiumRoomDaily)}원)이에요. 이·미용·간병비 등 다른 비급여는 상담 때 확인해 3단계 기록지에 더해 주세요.` }),
      ),
    );
  }

  const budgetInput = h('input', {
    class: 'plan-budget-input',
    id: 'plan-budget',
    type: 'number',
    min: '0',
    step: '10000',
    inputmode: 'numeric',
    placeholder: '예: 900000',
    'aria-label': '우리 가족 월 돌봄 예산(원)',
    'data-focus-key': 'plan-budget',
    oninput: (event: Event) => update({ budget: numberFromInput((event.target as HTMLInputElement).value) }),
  }) as HTMLInputElement;
  budgetInput.value = plan.budget !== null ? String(plan.budget) : '';

  controls.appendChild(
    h(
      'div',
      { class: 'plan-budget-field' },
      h('label', { for: 'plan-budget', text: '우리 가족 월 돌봄 예산 (선택)' }),
      h('span', { class: 'plan-budget-wrap' }, budgetInput, ' 원 / 월'),
    ),
  );

  const summaryPreview = h('p', {
    class: 'muted small plan-summary-hint',
    text: ltcApplicable
      ? `지금 설정: ${gradeLabel(plan.grade)} · ${careTypeLabel(plan.careType)} · ${reductionLabel(plan.reduction)}`
      : '산후조리원·산후도우미 비용은 기관마다 달라요. 가족 월 예산을 입력해 두면 상담 기록에서 바로 비교해 드려요.',
  });

  const card = h(
    'section',
    { class: `card plan-card${options.compact ? ' compact' : ''}`, id: 'plan' },
    h(
      'div',
      { class: 'section-head' },
      h('h2', { text: '1단계 · 보호자 상황 입력 & 월 예상 비용 시뮬레이터' }),
      h('span', { class: 'pill', text: LTC_RATES.effective }),
    ),
    h(
      'p',
      { class: 'muted small' },
      ltcApplicable
        ? '어르신 장기요양등급·감경 유형·이용 형태(시설 입소·재가 방문·주야간보호)와 비급여를 고르면 국민건강보험공단 2026 기준 월 법정 본인부담금과 비급여를 합산한 예상 예산이 바로 계산돼요. 이 예산은 3단계 전화 상담 기록의 적정·초과 판정 기준이 돼요.'
        : '가족 월 돌봄 예산을 먼저 적어 두면 3단계 전화 상담 기록에서 적정·초과를 바로 판정해 드려요.',
    ),
    controls,
    summaryPreview,
    resultHost,
    h(
      'p',
      { class: 'muted small ltc-source plan-source' },
      '출처: ',
      h('a', { href: LTC_RATES.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: LTC_RATES.sourceLabel }),
      ` · 보건복지부 고시(2026.1.1 시행) · 노인장기요양보험법 시행령 제15조의8 · ${LTC_RATES.effective}. 한도액을 다 쓰는 경우를 가정한 추정치이며 실제 청구액은 기관·일수·감경에 따라 달라요. 요양병원은 건강보험이라 이 계산과 달라요.`,
    ),
  );
  paintResult();

  // 등급·이용 형태·감경이 바뀌면 요약 힌트도 갱신한다.
  function syncHint(): void {
    const e = currentEstimate();
    summaryPreview.textContent = ltcApplicable
      ? `지금 설정: ${gradeLabel(e.grade)} · ${careTypeLabel(e.careType)} · ${reductionLabel(e.reduction)}`
      : summaryPreview.textContent;
  }
  card.addEventListener('change', syncHint);
  card.addEventListener('input', syncHint);

  return card;
}

/** 3단계 상담 기록지 판정 배지에 쓰는 짧은 라벨. */
export function verdictBadgeLabel(state: string): string {
  if (state === 'fit') return '예산 적정';
  if (state === 'over') return '예산 초과';
  if (state === 'invalid') return '판정 불가';
  if (state === 'nobudget') return '예산 미입력';
  return '확인 전';
}

/** 판정 근거 한 줄 (예산 기준 포함). */
export function verdictDetailLine(plan: PlanState, confirmed: number | null, ltcApplicable: boolean): string {
  const v = verdictFor(plan, confirmed, { includeStatutory: ltcApplicable });
  if (v.state === 'invalid') return '1단계에서 등급·이용 형태 조합을 바꾸면 판정할 수 있어요.';
  if (v.state === 'nobudget') return '1단계에서 가족 월 예산을 입력하면 판정해요.';
  if (v.state === 'pending') {
    return ltcApplicable
      ? `법정 본인부담금 ${formatWon(v.copay ?? 0)} + 확인된 월 비급여 미입력 · 기준 ${budgetLabel(v.baselineSource)} ${v.baseline !== null ? formatWon(v.baseline) : '-'}`
      : '전화 상담에서 월 이용 비용을 확인해 적어 주세요.';
  }
  const parts = ltcApplicable
    ? `법정 ${formatWon(v.copay ?? 0)} + 확인 비급여 ${formatWon(v.confirmed ?? 0)} = ${formatWon(v.total ?? 0)}`
    : `확인 비용 ${formatWon(v.total ?? 0)}`;
  const cmp = v.state === 'fit' ? `여유 ${formatWon(v.remaining ?? 0)}` : `초과 ${formatWon(v.over ?? 0)}`;
  return `${parts} · ${budgetLabel(v.baselineSource)} ${formatWon(v.baseline ?? 0)} 대비 ${cmp}`;
}

export { planSummaryLines };
