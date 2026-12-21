// 장기요양등급별(1~5등급·인지지원) 예상 본인부담금 간이 계산기 카드.
// 더한 값은 노트 복사·인쇄 요약문에도 함께 들어간다.

import { h } from '../ui';
import {
  LTC_CARE_TYPES,
  LTC_GRADES,
  LTC_NON_COVERED,
  LTC_RATES,
  LTC_REDUCTIONS,
  estimateLtc,
  formatWon,
  type LtcInput,
} from '../ltcRates';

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

export function ltcCard(input: LtcInput, onChange: (next: LtcInput) => void): HTMLElement {
  const est = estimateLtc(input);

  const controls = h(
    'div',
    { class: 'ltc-controls' },
    selectField('ltc-grade', '장기요양등급', LTC_GRADES, input.grade, 'ltc-grade', (value) =>
      onChange({ ...input, grade: value as LtcInput['grade'] }),
    ),
    selectField('ltc-type', '이용 유형', LTC_CARE_TYPES, input.careType, 'ltc-type', (value) =>
      onChange({ ...input, careType: value as LtcInput['careType'] }),
    ),
    selectField('ltc-reduction', '본인부담 감경', LTC_REDUCTIONS, input.reduction, 'ltc-reduction', (value) =>
      onChange({ ...input, reduction: value as LtcInput['reduction'] }),
    ),
  );

  let resultBody: HTMLElement;
  if (!est.valid || est.copay === null || est.baseAmount === null) {
    resultBody = h(
      'div',
      { class: 'ltc-result invalid', 'data-ltc-valid': 'false', role: 'status' },
      h('p', { class: 'ltc-amount-label', text: '이 조합은 이용할 수 없어요' }),
      h('p', { class: 'ltc-warning', text: est.notes[0] }),
    );
  } else {
    resultBody = h(
      'div',
      { class: 'ltc-result', 'data-ltc-valid': 'true', role: 'status', 'aria-live': 'polite' },
      h('p', { class: 'ltc-amount-label', text: `예상 본인부담금 (${est.basisLabel})` }),
      h('p', { class: 'ltc-amount', 'data-ltc-copay': String(est.copay), text: formatWon(est.copay) }),
      h(
        'p',
        { class: 'ltc-breakdown' },
        `${est.basisLabel} `,
        h('b', { 'data-ltc-base': String(est.baseAmount), text: formatWon(est.baseAmount) }),
        ` × 본인부담 ${Math.round(est.copayRate * 100)}%`,
      ),
      h(
        'p',
        { class: 'ltc-public' },
        `공단 부담 ${formatWon(est.publicShare ?? 0)} · 본인부담률 ${Math.round(est.copayRate * 100)}%`,
      ),
      est.notes.length
        ? h('ul', { class: 'ltc-notes' }, ...est.notes.map((n) => h('li', { text: n })))
        : null,
    );
  }

  return h(
    'section',
    { class: 'card ltc-card', id: 'ltc' },
    h(
      'div',
      { class: 'section-head' },
      h('h2', { text: '장기요양 본인부담금 간이 계산기' }),
      h('span', { class: 'pill', text: LTC_RATES.effective }),
    ),
    h(
      'p',
      { class: 'muted small' },
      '등급과 이용 유형을 고르면 예상 본인부담금을 바로 계산해 노트 요약문에 함께 담아 드려요. 입소(시설급여)는 20%, 방문요양 같은 재가급여는 15%가 기본 본인부담률이에요.',
    ),
    controls,
    resultBody,
    h(
      'div',
      { class: 'ltc-noncovered' },
      h('h3', { text: '급여에 포함되지 않는 비급여 (전액 본인부담)' }),
      h('p', { text: `${LTC_NON_COVERED.join(', ')} 등은 한도·본인부담률과 별도로 본인이 전액 부담해요. 상담 때 비급여 항목과 금액을 꼭 물어보세요.` }),
      h('p', { class: 'muted small', text: '요양병원은 노인장기요양보험이 아니라 건강보험이 적용돼 이 계산과 달라요. 이 계산은 한도액을 다 쓰는 경우를 가정한 추정치예요.' }),
    ),
    h(
      'p',
      { class: 'muted small ltc-source' },
      '출처: ',
      h('a', { href: LTC_RATES.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: LTC_RATES.sourceLabel }),
      ` · 보건복지부 고시(2026.1.1 시행) · 노인장기요양보험법 시행령 제15조의8 · ${LTC_RATES.effective}`,
    ),
  );
}
