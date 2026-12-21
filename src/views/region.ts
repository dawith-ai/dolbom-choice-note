// 지역 상담 준비 시트: 1단계 예산 요약 → 2단계 돌봄 조건별 원문 근거·인용 검증 →
// 3단계 전화 상담 기록지·예산 적합성 판정·가족 공유 요약문·방문/병원 제출용 인쇄 시트.

import { DataError, loadMeta, loadRegionNote } from '../data';
import type { Candidate, Meta, ModelInfo, RegionNote } from '../types';
import {
  h,
  svgIcon,
  ICON_COPY,
  ICON_PRINT,
  modelShort,
  CITATION_TYPE_KO,
  fmtPct,
  fmtMeanOrder,
  deltaLabel,
  toast,
  weekRangeText,
  cleanDashText,
} from '../ui';
import {
  buildShareText,
  checklistFor,
  copyText,
  emptyCall,
  loadNote,
  normalizeCall,
  parseWonText,
  saveNote,
  selectNodeText,
  waitLabel,
  WAIT_OPTIONS,
  type CallLog,
  type StoredNote,
} from '../content';
import { siteFooter, staleBanner, topBar, notFoundView } from './common';
import { guideForSlug, nearbyRegionsInCategory } from '../regionGuide';
import { nearbyChips, renderUnmeasuredRegionPage } from './guide';
import { badgeRow } from './badge';
import { compareCard } from './compareCard';
import { rawResponsesCard } from './rawCard';
import { needsCard } from './needsCard';
import { planCard, verdictBadgeLabel, verdictDetailLine } from './planCard';
import { loadPlan, savePlan } from '../planStore';
import { matchNeed } from '../needs';
import {
  careTypeLabel,
  estimatePlan,
  formatWon,
  gradeLabel,
  planSummaryLines,
  reductionLabel,
  supportsLtc,
  verdictFor,
  type PlanState,
} from '../ltcRates';

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

function sheetNoun(category: string): string {
  if (category === 'services-care-homecare') return '방문요양 상담 준비 시트';
  if (category === 'services-care-postpartum') return '산후조리 상담 준비 시트';
  return '요양 상담 준비 시트';
}

export async function renderRegion(root: HTMLElement, categoryKey: string, slug: string): Promise<void> {
  const meta: Meta = await loadMeta();
  const cat = meta.categories.find((c) => c.key === categoryKey);
  if (!cat) {
    root.replaceChildren(notFoundView('이 업종의 시트가 없어요', '주소의 업종 이름을 확인하거나 지역 선택으로 돌아가 주세요.'));
    return;
  }
  const slim = cat.regions.find((r) => r.slug === slug);
  if (!slim) {
    const guide = guideForSlug(meta, categoryKey, slug);
    if (guide) {
      renderUnmeasuredRegionPage(root, meta, cat, guide);
      return;
    }
    root.replaceChildren(notFoundView('이 지역 시트가 없어요', '지역 이름을 다시 확인해 주세요. 홈에서 측정 중인 지역을 고를 수 있어요.'));
    return;
  }

  let note: RegionNote;
  try {
    note = await loadRegionNote(categoryKey, slug);
  } catch (error) {
    if (error instanceof DataError && error.status === 404) {
      const guide = guideForSlug(meta, categoryKey, slug);
      if (guide) {
        renderUnmeasuredRegionPage(root, meta, cat, guide);
        return;
      }
      root.replaceChildren(notFoundView('이 지역 시트가 없어요', '지역 이름을 다시 확인해 주세요.'));
      return;
    }
    throw error;
  }

  const catMeta = meta.categories.find((c) => c.key === note.category);
  const ltcApplicable = supportsLtc(note.category);
  const content = checklistFor(note.category);
  const validCheckIds = content.checklist.map((item) => item.id);
  const models: ModelInfo[] = [...note.models].sort((a, b) => b.weight - a.weight);
  const byId = new Map(note.candidates.map((c) => [c.id, c]));
  const stored: StoredNote = loadNote(note, validCheckIds);
  let plan: PlanState = loadPlan();
  let needId: string | null = stored.need;
  let notice = '';
  let othersOpen = false;
  let previewOpen = false;
  let planOpen = false;
  let initialPaintDone = false;

  const topList = note.topCandidates.map((id) => byId.get(id)).filter((c): c is Candidate => Boolean(c));
  const topIds = new Set(topList.map((c) => c.id));
  const others = note.candidates.filter((c) => !topIds.has(c.id));
  const nearby = nearbyRegionsInCategory(meta, note.category, {
    name: note.regionName,
    sidoName: note.sidoName,
    slug: note.regionSlug,
  });

  function pickedCandidates(): Candidate[] {
    return stored.picked.map((id) => byId.get(id)).filter((c): c is Candidate => Boolean(c));
  }

  function persist(): void {
    saveNote(note, { ...stored, need: needId });
  }

  function togglePick(id: string): void {
    const index = stored.picked.indexOf(id);
    if (index >= 0) {
      stored.picked.splice(index, 1);
      notice = '';
    } else if (stored.picked.length >= 3) {
      notice = '상담 후보는 3곳까지 담을 수 있어요. 먼저 담은 곳을 빼고 담아 주세요.';
      toast(notice);
      paint();
      return;
    } else {
      stored.picked.push(id);
      notice = '';
    }
    persist();
    paint();
  }

  function toggleCheck(id: string): void {
    const index = stored.checks.indexOf(id);
    if (index >= 0) stored.checks.splice(index, 1);
    else stored.checks.push(id);
    persist();
    paint();
  }

  function captureFocusKey(): string | null {
    const el = document.activeElement as HTMLElement | null;
    return el?.dataset?.focusKey ?? null;
  }

  function restoreFocus(key: string | null): void {
    if (!key) return;
    const target = root.querySelector<HTMLElement>(`[data-focus-key="${key.replace(/"/g, '\\"')}"]`);
    if (target) target.focus({ preventScroll: true });
  }

  function callOf(id: string): CallLog {
    return stored.calls[id] ?? emptyCall();
  }

  function confirmedOf(id: string): number | null {
    return parseWonText(callOf(id).noncovered);
  }

  function verdictNode(c: Candidate): HTMLElement {
    const v = verdictFor(plan, confirmedOf(c.id), { includeStatutory: ltcApplicable });
    return h(
      'div',
      {
        class: `call-verdict state-${v.state}`,
        'data-call-candidate': c.id,
        'data-call-verdict': v.state,
        'data-call-total': v.total !== null ? String(v.total) : '',
      },
      h('span', { class: 'call-verdict-badge', text: verdictBadgeLabel(v.state) }),
      h('p', { class: 'call-verdict-detail', text: verdictDetailLine(plan, confirmedOf(c.id), ltcApplicable) }),
    );
  }

  function shareTextNow(): string {
    return buildShareText(note, pickedCandidates(), stored.checks, stored.calls, plan, needId);
  }

  function printEvidenceLines(): string[] {
    const match = matchNeed(note, needId);
    if (!match) return ['고른 돌봄 조건이 없어요. 2단계에서 돌봄 조건을 고르면 원문 근거가 여기에 들어갑니다.'];
    const lines: string[] = [
      `조건: ${match.need.label} · 같은 주 정상 응답 ${match.okResponses}곳 중 ${match.matchedResponses}곳에 이 조건이 나왔어요.`,
    ];
    if (match.matchedResponses === 0) {
      lines.push('이번 주 응답 원문에는 이 조건을 다룬 답변이 없었습니다.');
      return lines;
    }
    match.candidates
      .filter((c) => c.count > 0)
      .slice(0, 3)
      .forEach((c) => {
        const url = c.citations.length ? `출처 URL ${c.citations.length}개 확인 (${c.citations[0].domain})` : '출처 URL 없음';
        lines.push(`${c.name}: ${match.matchedResponses}곳 중 ${c.count}곳 함께 언급 · ${url}`);
        if (c.snippets[0]) lines.push(`  “${c.snippets[0].snippet}” (${modelShort(modelOf(c.snippets[0].modelId), modelName(c.snippets[0].modelId))} 응답 원문)`);
      });
    return lines;
  }

  function modelOf(id: string): string {
    return models.find((m) => m.id === id)?.id ?? id;
  }
  function modelName(id: string): string {
    const m = models.find((x) => x.id === id);
    return m ? m.name : id;
  }

  function printSheetNode(): HTMLElement {
    const picked = pickedCandidates();
    const est = estimatePlan(plan);
    const planLines = ltcApplicable
      ? planSummaryLines(plan)
      : [
          '1단계 월 예산',
          est.budget !== null ? `- 우리 가족 월 예산 ${formatWon(est.budget)}` : '- 우리 가족 월 예산: 미입력',
          '- 이 업종은 장기요양보험 대상이 아니에요. 기관에서 확인한 월 이용 비용을 기록지에 적습니다.',
        ];
    const callBlocks = picked.length
      ? picked.map((c, i) => {
          const call = callOf(c.id);
          const v = verdictFor(plan, confirmedOf(c.id), { includeStatutory: ltcApplicable });
          const rows: string[] = [];
          if (call.wait) rows.push(`공실·대기: ${waitLabel(call.wait)}`);
          if (confirmedOf(c.id) !== null) rows.push(`${ltcApplicable ? '확인된 월 비급여' : '확인된 월 이용 비용'}: ${formatWon(confirmedOf(c.id) ?? 0)}`);
          if (call.contact.trim()) rows.push(`상담: ${call.contact.trim()}`);
          if (call.visit.trim()) rows.push(`면회·외출: ${call.visit.trim()}`);
          if (call.meal.trim()) rows.push(`식사: ${call.meal.trim()}`);
          if (call.program.trim()) rows.push(`프로그램: ${call.program.trim()}`);
          return h(
            'div',
            { class: 'print-call' },
            h('p', { class: 'print-call-name', text: `${i + 1}. ${c.name}` }),
            h('p', { class: 'print-call-verdict', text: `${verdictBadgeLabel(v.state)} · ${verdictDetailLine(plan, confirmedOf(c.id), ltcApplicable)}` }),
            ...(rows.length ? rows.map((r) => h('p', { class: 'print-call-row', text: `   ${r}` })) : [h('p', { class: 'print-call-row muted', text: '   전화 상담 기록 전' })]),
          );
        })
      : [h('p', { class: 'print-call-row muted', text: '담은 상담 후보가 없습니다.' })];

    return h(
      'div',
      { class: 'print-only print-sheet' },
      h(
        'div',
        { class: 'print-head' },
        h('p', { class: 'print-kicker', text: '돌봄 준비 시트 · 방문·병원 제출용 인쇄 시트' }),
        h('h1', { class: 'print-title', text: `${note.regionFullName} ${sheetNoun(note.category)}` }),
        h('p', { class: 'print-question', text: `질문: “${note.question.text}”` }),
        h('p', {
          class: 'print-meta',
          text: `측정 주 ${note.weekStart} (${weekRangeText(meta.weekStart, meta.weekEnd)}) · 출처: GenRank.com · 방법론 v${note.methodologyVersion ?? '-'}`,
        }),
      ),
      h(
        'section',
        { class: 'print-block print-plan' },
        h('h2', { text: '1단계 · 월 예상 예산' }),
        ...planLines.map((line) => h('p', { class: 'print-line', text: line })),
      ),
      h(
        'section',
        { class: 'print-block print-evidence' },
        h('h2', { text: '2단계 · 돌봄 조건별 원문 근거 & 인용 출처' }),
        ...printEvidenceLines().map((line) => h('p', { class: 'print-line', text: line })),
      ),
      h('section', { class: 'print-block print-calls' }, h('h2', { text: '3단계 · 상담 후보와 전화 상담 기록' }), ...callBlocks),
      h('p', {
        class: 'print-disclaimer',
        text: '※ AI 언급은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 실제 선택은 방문·전화 상담·공식 정보로 확인하세요. 출처: GenRank.com · 국민건강보험공단 2026.1.1 기준.',
      }),
    );
  }

  /** 전화 상담 기록을 칠 때마다 판정·공유 요약문·인쇄 시트를 그 자리에서 갱신한다(전체 다시 그리기 없음). */
  function syncCallLive(): void {
    for (const c of pickedCandidates()) {
      const old = root.querySelector<HTMLElement>(`.call-verdict[data-call-candidate="${c.id}"]`);
      if (old) old.replaceWith(verdictNode(c));
    }
    const text = shareTextNow();
    root.querySelectorAll<HTMLElement>('pre.share-text').forEach((pre) => {
      pre.textContent = text;
    });
    const sheetHost = root.querySelector<HTMLElement>('.print-sheet-host');
    if (sheetHost) sheetHost.replaceChildren(printSheetNode());
  }

  function planSummaryText(): string {
    const est = estimatePlan(plan);
    if (!ltcApplicable) {
      return est.budget !== null
        ? `우리 가족 월 예산 ${formatWon(est.budget)} 기준으로 상담 기록을 판정해요. 이 업종은 장기요양보험 대상이 아니에요.`
        : '가족 월 예산을 입력하면 3단계 상담 기록에서 적정·초과를 판정해요.';
    }
    if (!est.valid || est.copay === null || est.monthlyTotal === null) {
      return `${gradeLabel(est.grade)} · ${careTypeLabel(est.careType)} · ${reductionLabel(est.reduction)}: ${est.notes[0] ?? '이 조합은 장기요양 급여를 이용할 수 없어요.'}`;
    }
    const base = `${gradeLabel(est.grade)} · ${careTypeLabel(est.careType)} · ${reductionLabel(est.reduction)} → 월 예상 예산 ${formatWon(est.monthlyTotal)} (법정 ${formatWon(est.copay)} + 비급여 ${formatWon(est.nonCoveredTotal)})`;
    if (est.budget !== null && est.budgetDelta !== null) {
      return `${base} · 우리 가족 월 예산 ${formatWon(est.budget)} 대비 ${est.budgetDelta >= 0 ? `여유 ${formatWon(est.budgetDelta)}` : `${formatWon(-est.budgetDelta)} 초과`}`;
    }
    return `${base} · 우리 가족 월 예산 미입력 (시뮬레이션 예상 예산을 기준으로 판정)`;
  }

  function planSummarySection(): HTMLElement {
    const live = h('p', { class: 'plan-summary-live', 'data-plan-summary': 'true', text: planSummaryText() });
    const details = h(
      'details',
      { class: 'plan-reopen', open: planOpen || undefined },
      h('summary', { text: '월 예상 비용 다시 계산하기 (등급·감경·이용 형태·비급여·가족 예산)' }),
      planCard(
        plan,
        (next) => {
          plan = next;
          savePlan(plan);
          live.textContent = planSummaryText();
          syncCallLive();
        },
        { ltcApplicable, compact: true },
      ),
    );
    details.addEventListener('toggle', () => {
      planOpen = details.open;
    });
    return h(
      'section',
      { class: 'card plan-summary-card', id: 'plan-summary' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: '1단계 · 우리 가족 월 예상 예산' }),
        h('span', { class: 'pill', text: ltcApplicable ? '국민건강보험공단 2026 기준' : '가족 월 예산' }),
      ),
      live,
      details,
    );
  }

  function candidateCard(c: Candidate, order: number): HTMLElement {
    const picked = stored.picked.includes(c.id);
    const dots = models.map((m) => {
      const pm = c.perModel.find((p) => p.modelId === m.id);
      const on = Boolean(pm?.rankWeek);
      const label = `${m.name}: 이번 주 ${on ? `${pm?.rankWeek}번째 언급` : '미언급'} · 4주 ${pm?.mentions4w ?? 0}/${pm?.trials4w ?? 0}회`;
      return h('span', { class: `dot${on ? ' on' : ''}`, title: label, 'aria-label': label });
    });
    const pct = fmtPct(c.mentionRate4w);

    let deltaNode: HTMLElement;
    let warning: string | null = null;
    if (c.deltaAiCount === null) {
      deltaNode = h('span', { class: 'delta flat', text: c.prevInTop10 ? '지난주 변동 없음' : '지난주 비교 자료 없음' });
    } else if (c.deltaAiCount > 0) {
      deltaNode = h('span', { class: 'delta up', text: `▲ ${deltaLabel(c.deltaAiCount)} (지난주 ${c.aiCountPrev}곳)` });
      warning = '지난주보다 언급이 늘었어요. 광고성 콘텐츠 영향일 수 있으니 방문해서 직접 확인하세요.';
    } else if (c.deltaAiCount < 0) {
      deltaNode = h('span', { class: 'delta down', text: `▼ ${Math.abs(c.deltaAiCount)}곳 (지난주 ${c.aiCountPrev}곳)` });
      warning = '지난주보다 언급이 줄었어요. 운영·인력·입소 조건이 바뀌었는지 상담 때 확인하세요.';
    } else {
      deltaNode = h('span', { class: 'delta flat', text: `지난주와 같음 (${c.aiCountPrev}곳)` });
    }

    return h(
      'article',
      { class: `candidate${picked ? ' picked' : ''}`, 'data-candidate-id': c.id },
      h(
        'div',
        { class: 'cand-head' },
        h('span', { class: 'order-badge', title: `근거 응답이 많은 순서 ${order}번째`, text: String(order) }),
        h('h3', { class: 'cand-name', text: c.name }),
        h('button', {
          class: `pick-btn${picked ? ' picked' : ''}`,
          type: 'button',
          'aria-pressed': picked ? 'true' : 'false',
          'aria-label': picked ? `${c.name} 담김 (빼기)` : `${c.name} 상담 후보에 담기`,
          'data-focus-key': `pick-${c.id}`,
          onclick: () => togglePick(c.id),
          text: picked ? '담김 ✓' : '+ 담기',
        }),
      ),
      badgeRow(c, models.length),
      h(
        'div',
        { class: 'evidence-row' },
        h('div', { class: 'dots', 'aria-hidden': 'true' }, ...dots),
        h('span', { class: 'evidence-count' }, `같은 주 응답 ${models.length}곳 중 `, h('b', { text: `${c.aiCountWeek}곳` }), '에서 언급'),
        deltaNode,
      ),
      warning ? h('p', { class: 'cand-warning', text: warning }) : null,
      h(
        'div',
        { class: 'ai-chips' },
        ...models.map((m) => {
          const pm = c.perModel.find((p) => p.modelId === m.id);
          const on = Boolean(pm?.rankWeek);
          return h(
            'span',
            {
              class: `ai-chip${on ? ' on' : ''}`,
              title: `${m.name}: 이번 주 ${on ? `${pm?.rankWeek}번째 언급` : '미언급'} · 4주 ${pm?.mentions4w ?? 0}/${pm?.trials4w ?? 0}회`,
            },
            h('span', { class: 'ai-chip-name', text: modelShort(m.id, m.name) }),
            h('b', { text: on ? `${pm?.rankWeek}번째` : '-' }),
          );
        }),
      ),
      h(
        'div',
        { class: 'cand-stats' },
        h('div', null, h('span', { text: '4주 언급률' }), h('b', { text: pct }), h('small', { text: `${c.mentions4w}/${c.trials4w}회` })),
        h('div', null, h('span', { text: '4주 평균 언급 순서' }), h('b', { text: fmtMeanOrder(c.meanRank4w) }), h('small', { text: '언급된 답변 기준' })),
        h('div', null, h('span', { text: '이번 주 평균 언급 순서' }), h('b', { text: fmtMeanOrder(c.avgRankWeek) }), h('small', { text: c.bestRankWeek !== null ? `답변에서 ${c.bestRankWeek}번째` : '이번 주 미언급' })),
      ),
      h(
        'div',
        { class: 'weekly-strip', 'aria-label': '4주간 언급한 AI 수 추이' },
        ...c.weekly.map((w) =>
          h(
            'div',
            { class: `week-cell${w.weekStart === note.weekStart ? ' now' : ''}${w.inTop10 ? '' : ' out'}` },
            h('span', { class: 'week-cell-label', text: w.weekStart.slice(5) }),
            h('b', { text: w.aiCount === null ? '-' : `${w.aiCount}곳` }),
            h('small', { text: w.inTop10 ? (w.avgRank === null ? ' ' : `평균 ${w.avgRank}번째`) : '기준 밖' }),
          ),
        ),
      ),
    );
  }

  function callRow(c: Candidate, index: number): HTMLElement {
    const call = callOf(c.id);
    const field = (
      id: string,
      label: string,
      key: keyof CallLog,
      opts: { type?: string; placeholder?: string; maxlength?: number } = {},
    ): HTMLElement => {
      const input = h('input', {
        class: `call-input call-${key}`,
        id,
        type: opts.type ?? 'text',
        placeholder: opts.placeholder ?? '',
        maxlength: opts.maxlength ? String(opts.maxlength) : undefined,
        inputmode: opts.type === 'number' ? 'numeric' : undefined,
        'data-call-field': key,
        'data-focus-key': `call-${c.id}-${key}`,
        'aria-label': `${c.name} ${label}`,
        oninput: (event: Event) => {
          const value = (event.target as HTMLInputElement).value;
          stored.calls[c.id] = normalizeCall({ ...callOf(c.id), [key]: value });
          persist();
          syncCallLive();
        },
      }) as HTMLInputElement;
      input.value = call[key];
      return h('div', { class: 'call-field' }, h('label', { for: id, text: label }), input);
    };

    const waitSelect = h('select', {
      class: 'ltc-select call-wait',
      id: `call-${c.id}-wait`,
      'data-call-field': 'wait',
      'data-focus-key': `call-${c.id}-wait`,
      'aria-label': `${c.name} 공실·대기 기간`,
      onchange: (event: Event) => {
        stored.calls[c.id] = normalizeCall({ ...callOf(c.id), wait: (event.target as HTMLSelectElement).value });
        persist();
        syncCallLive();
      },
    }) as HTMLSelectElement;
    for (const opt of WAIT_OPTIONS) {
      const o = document.createElement('option');
      o.value = opt.id;
      o.textContent = opt.label;
      if (opt.id === call.wait) o.selected = true;
      waitSelect.appendChild(o);
    }

    return h(
      'li',
      { class: 'slot filled call-row', 'data-call-candidate': c.id },
      h('span', { class: 'slot-num', text: String(index + 1) }),
      h(
        'div',
        { class: 'slot-body' },
        h('strong', { text: c.name }),
        h('small', { text: `같은 주 응답 ${models.length}곳 중 ${c.aiCountWeek}곳 언급 · 4주 언급률 ${fmtPct(c.mentionRate4w)} · 4주 평균 언급 순서 ${fmtMeanOrder(c.meanRank4w)}` }),
        h(
          'div',
          { class: 'call-form' },
          h('div', { class: 'call-field' }, h('label', { for: `call-${c.id}-wait`, text: '공실·대기 기간' }), waitSelect),
          field(`call-${c.id}-noncovered`, ltcApplicable ? '실제 확인된 월 비급여 비용 (원)' : '확인된 월 이용 비용 (원)', 'noncovered', { type: 'number', placeholder: '예: 350000' }),
          field(`call-${c.id}-visit`, '면회·외출 규칙', 'visit', { placeholder: '예: 주 2회, 사전 예약', maxlength: 120 }),
          field(`call-${c.id}-meal`, '식사·경관식', 'meal', { placeholder: '예: 경관식 가능, 간식 포함', maxlength: 120 }),
          field(`call-${c.id}-program`, '프로그램·재활', 'program', { placeholder: '예: 주 3회 재활, 인지 프로그램', maxlength: 120 }),
          field(`call-${c.id}-contact`, '상담 날짜·담당자', 'contact', { placeholder: '예: 12/22 김상담', maxlength: 80 }),
        ),
        verdictNode(c),
      ),
      h('button', {
        class: 'slot-remove',
        type: 'button',
        'aria-label': `${c.name} 빼기`,
        'data-focus-key': `pick-${c.id}`,
        onclick: () => togglePick(c.id),
        text: '✕',
      }),
    );
  }

  function callSheetCard(): HTMLElement {
    const picked = pickedCandidates();
    const slots: (Candidate | undefined)[] = [0, 1, 2].map((i) => picked[i]);
    const sharePre = h('pre', { class: 'share-text', tabindex: '-1' });
    sharePre.textContent = shareTextNow();
    const previewDetails = h(
      'details',
      { class: 'note-preview share-preview', open: previewOpen || undefined },
      h('summary', { text: '가족 카톡 공유용 요약문 미리보기' }),
      sharePre,
    );
    previewDetails.addEventListener('toggle', () => {
      previewOpen = previewDetails.open;
    });

    const sameAsTop =
      picked.length === note.topCandidates.length && picked.every((c, i) => c.id === note.topCandidates[i]);

    return h(
      'section',
      { class: 'card call-sheet-card', id: 'call-sheet' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: '3단계 · 전화 상담 기록지 & 예산 적합성 판정' }),
        h('span', { class: 'pill', text: `${picked.length}/3곳` }),
      ),
      h(
        'p',
        { class: 'muted small' },
        '전화 상담 중 확인한 내용을 바로 적어 두면 1단계 예산과 비교해 적정·초과를 자동으로 판정해요. 공실·대기 기간, 실제 확인된 월 비급여 비용, 면회·식사·프로그램 메모는 이 기기에만 저장되고 가족 공유 요약문과 인쇄 시트에 그대로 들어가요.',
      ),
      h(
        'ol',
        { class: 'slots' },
        ...slots.map((c, i) => {
          if (!c) {
            return h(
              'li',
              { class: 'slot' },
              h('span', { class: 'slot-num', text: String(i + 1) }),
              h('span', { class: 'slot-empty', text: '상담 후보 카드나 원문 근거에서 ‘+ 담기’를 눌러 채워요' }),
            );
          }
          return callRow(c, i);
        }),
      ),
      !sameAsTop
        ? h('button', {
            class: 'btn btn-ghost small-btn',
            type: 'button',
            'data-focus-key': 'reset-picks',
            onclick: () => {
              stored.picked = [...note.topCandidates];
              notice = '';
              persist();
              paint();
            },
            text: '근거 상위 3곳으로 채우기',
          })
        : null,
      notice ? h('p', { class: 'notice', role: 'status', text: notice }) : null,
      h(
        'div',
        { class: 'note-actions' },
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            'data-focus-key': 'copy-note',
            onclick: async () => {
              const text = shareTextNow();
              const ok = await copyText(text);
              if (ok) {
                toast('가족 공유 요약문을 복사했어요. 카톡 단체방에 붙여 넣어 보세요');
              } else {
                previewOpen = true;
                previewDetails.open = true;
                sharePre.textContent = text;
                selectNodeText(sharePre);
                toast('복사에 실패했어요. 미리보기 글을 선택해 두었어요. Ctrl+C로 복사해 주세요');
              }
            },
          },
          svgIcon(ICON_COPY, 18),
          '가족 공유 요약문 복사',
        ),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          'data-focus-key': 'print-note',
          onclick: () => window.print(),
        }, svgIcon(ICON_PRINT, 18), '인쇄·PDF 시트'),
      ),
      previewDetails,
      h('p', {
        class: 'muted small note-hint',
        text: '상담 후보·기록·체크리스트는 이 기기에만 저장돼요. 서버로 보내지 않아요. 인쇄·PDF를 누르면 방문·병원 제출용 인쇄 시트와 체크리스트만 깔끔하게 인쇄돼요.',
      }),
    );
  }

  function moversCard(): HTMLElement {
    const { up, down, newToTop10 } = note.movers;
    const rows: HTMLElement[] = [];
    const row = (b: { name: string; aiCountWeek: number; aiCountPrev: number | null; deltaAiCount: number | null; newInTop10: boolean }, kind: 'up' | 'down' | 'new'): HTMLElement => {
      const badge = kind === 'up' ? `▲ +${b.deltaAiCount}곳` : kind === 'down' ? `▼ ${Math.abs(b.deltaAiCount ?? 0)}곳` : '새로 등장';
      const prevText = b.aiCountPrev === null ? '지난주 상위 10곳 밖' : `지난주 ${b.aiCountPrev}곳 → 이번 주 ${b.aiCountWeek}곳`;
      return h(
        'li',
        { class: `mover-item ${kind}` },
        h('span', { class: 'mover-badge', text: badge }),
        h('span', { class: 'mover-text' }, h('strong', { text: b.name }), h('small', { text: `${prevText} · 같은 주 응답 ${models.length}곳 중 ${b.aiCountWeek}곳 언급` })),
      );
    };
    up.forEach((b) => rows.push(row(b, 'up')));
    newToTop10.filter((b) => !up.some((u) => u.id === b.id)).forEach((b) => rows.push(row(b, 'new')));
    down.forEach((b) => rows.push(row(b, 'down')));
    if (rows.length === 0) {
      return h(
        'section',
        { class: 'card movers-card' },
        h('div', { class: 'section-head' }, h('h2', { text: '주간 변동 주의점' }), h('span', { class: 'pill', text: '지난주 대비' })),
        h('p', { class: 'muted small', text: '지난주와 비교해 두드러진 언급 변동이 없어요.' }),
      );
    }
    return h(
      'section',
      { class: 'card movers-card' },
      h('div', { class: 'section-head' }, h('h2', { text: '주간 변동 주의점' }), h('span', { class: 'pill', text: '지난주 대비' })),
      h('ul', { class: 'mover-items' }, ...rows.slice(0, 6)),
      h('p', { class: 'muted small', text: '언급이 줄어든 후보는 운영·인력·입소 조건 변화가 있는지, 늘어난 후보는 광고성 콘텐츠 영향인지 상담 때 확인하세요. 지난주에도 상위 10곳에 있던 후보만 정확히 비교할 수 있어요.' }),
    );
  }

  function citationsCard(): HTMLElement {
    const list = note.citations.slice(0, 8);
    return h(
      'section',
      { class: 'card cite-card' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: '인용 출처 URL 확인' }),
        h('span', { class: 'pill', text: `${note.citationsSummary.domains}개 사이트` }),
      ),
      h(
        'p',
        { class: 'muted small' },
        `이 지역 질문에 대한 이번 주 응답 ${models.length}곳이 근거로 링크한 사이트예요. “응답 ${models.length}곳 중 N곳 인용”은 ${models.length}개 응답 중 N개가 그 사이트를 인용했다는 뜻이에요. 공공기관 자료와 블로그·목록 사이트가 섞여 있으니 상담 전에 URL을 직접 열어 확인하세요.`,
      ),
      list.length
        ? h(
            'ul',
            { class: 'cite-list' },
            ...list.map((c) => {
              const href = safeUrl(c.url);
              const inner = [
                h('span', { class: 'cite-domain', text: c.domain }),
                h('span', { class: 'cite-meta', text: `${CITATION_TYPE_KO[c.type ?? 'other'] ?? c.type ?? '기타'} · 응답 ${models.length}곳 중 ${c.responses}곳 인용` }),
              ];
              return h(
                'li',
                null,
                href
                  ? h('a', { class: 'cite-row', href, target: '_blank', rel: 'noopener noreferrer', title: cleanDashText(c.title ?? c.domain) }, ...inner)
                  : h('div', { class: 'cite-row' }, ...inner),
              );
            }),
          )
        : h('p', { class: 'muted small', text: '이번 주 이 질문의 응답에는 인용 출처가 없었어요.' }),
      h('a', { class: 'text-link', href: `#/c/${encodeURIComponent(note.category)}`, text: '전국 인용 출처·질문 수요 보기 →' }),
    );
  }

  function checklistCard(): HTMLElement {
    const picked = pickedCandidates();
    const checkedCount = content.checklist.filter((item) => stored.checks.includes(item.id)).length;
    return h(
      'section',
      { class: 'card checklist-card' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: '전화 상담 중 물어볼 것' }),
        h('span', { class: 'pill', text: `${checkedCount}/${content.checklist.length}` }),
      ),
      h(
        'ul',
        { class: 'checklist' },
        ...content.checklist.map((item) => {
          const checked = stored.checks.includes(item.id);
          return h(
            'li',
            { class: `check-item${checked ? ' done' : ''}` },
            h(
              'label',
              null,
              h('input', {
                type: 'checkbox',
                checked: checked ? true : undefined,
                'data-focus-key': `check-${item.id}`,
                onchange: () => toggleCheck(item.id),
              }),
              h(
                'span',
                null,
                h('span', { text: item.text }),
                item.link
                  ? h('a', { class: 'mini-link', href: item.link.url, target: '_blank', rel: 'noopener noreferrer', text: ` ${item.link.label} ↗` })
                  : null,
              ),
            ),
          );
        }),
      ),
      h(
        'div',
        { class: 'ask-box' },
        h('h3', { text: '이렇게 물어보세요' }),
        h(
          'ul',
          null,
          ...content.askQuestions.map((q) => h('li', { text: q.replace('○○', picked[0]?.name ?? '○○') })),
        ),
      ),
    );
  }

  function othersCard(): HTMLElement | null {
    if (others.length === 0) return null;
    const details = h(
      'details',
      { class: 'card others-card', open: othersOpen || undefined },
      h('summary', null, h('span', { text: `나머지 후보 ${others.length}곳 더 보기` }), h('span', { class: 'pill', text: '근거 응답 많은 순' })),
      h(
        'ol',
        { class: 'other-list' },
        ...others.map((c) => {
          const picked = stored.picked.includes(c.id);
          return h(
            'li',
            { class: `other-row${picked ? ' picked' : ''}` },
            h(
              'div',
              { class: 'other-main' },
              h('strong', { text: c.name }),
              h('small', { text: `같은 주 응답 ${models.length}곳 중 ${c.aiCountWeek}곳 언급 · 4주 언급률 ${fmtPct(c.mentionRate4w)} · 4주 평균 언급 순서 ${fmtMeanOrder(c.meanRank4w)}` }),
            ),
            h('button', {
              class: `pick-btn small${picked ? ' picked' : ''}`,
              type: 'button',
              'aria-pressed': picked ? 'true' : 'false',
              'aria-label': picked ? `${c.name} 담김 (빼기)` : `${c.name} 상담 후보에 담기`,
              'data-focus-key': `pick-${c.id}`,
              onclick: () => togglePick(c.id),
              text: picked ? '담김 ✓' : '+ 담기',
            }),
          );
        }),
      ),
    );
    details.addEventListener('toggle', () => {
      othersOpen = details.open;
    });
    return details;
  }

  function nearbyCard(): HTMLElement | null {
    if (!nearby.length) return null;
    return h(
      'section',
      { class: 'card nearby-card' },
      h('div', { class: 'section-head' }, h('h2', { text: '가까운 지역 시트' }), h('span', { class: 'pill', text: '가까운 순' })),
      h('p', { class: 'muted small', text: '이 업종에서 함께 측정된 가까운 지역이에요. 다른 동네 부모님·지인께도 보여 줄 수 있어요.' }),
      nearbyChips(nearby, note.category, 6),
    );
  }

  function paint(): void {
    const focusKey = captureFocusKey();
    const scrollY = window.scrollY;
    const page = h('div', { class: 'page region-page' });
    page.appendChild(topBar(note.regionFullName, `${catMeta?.shortName ?? note.category} · 측정 주 ${note.weekStart}`, '#/'));

    const main = h('main', { class: 'region-main', id: 'main-content', tabindex: '-1' });

    main.appendChild(
      h(
        'section',
        { class: 'question-hero' },
        h('p', { class: 'eyebrow', text: '2단계 · 상담 후보 시트' }),
        h('h1', { class: 'question-text', text: `${note.regionFullName} ${sheetNoun(note.category)}` }),
        h(
          'p',
          { class: 'question-lede' },
          `이 지역 질문 “${note.question.text}”에 대한 같은 주 응답 ${models.length}곳에서 돌봄 조건별 문장 근거와 인용 출처를 확인하고, 상담 후보의 전화 상담 기록과 예산 적합성까지 한 장으로 정리하세요.`,
        ),
        h(
          'p',
          { class: 'question-meta' },
          `측정 주 ${note.weekStart}`,
          note.question.rankScore !== null ? ` · 질문 수요 점수 ${note.question.rankScore}` : null,
          note.question.naverPcSignals !== null ? ` · 검색 신호(네이버 PC) ${note.question.naverPcSignals}` : null,
          note.question.weeksMeasured !== null ? ` · ${note.question.weeksMeasured}주 측정` : null,
          ' · 출처: GenRank.com',
        ),
        staleBanner(meta),
      ),
    );

    main.appendChild(planSummarySection());

    const needsNode = needsCard(
      note,
      needId,
      models,
      stored.picked,
      (next) => {
        needId = next;
        stored.need = next;
        persist();
        paint();
      },
      (id) => togglePick(id),
    );
    if (needsNode) main.appendChild(needsNode);

    main.appendChild(
      h(
        'section',
        { class: 'card evidence-card', id: 'candidates' },
        h(
          'div',
          { class: 'section-head' },
          h('h2', { text: '상담 후보 시트' }),
          h('span', { class: 'pill pill-computed', text: '근거 응답 많은 순' }),
        ),
        h(
          'p',
          { class: 'muted small' },
          `같은 주 응답 ${models.length}곳에서 실제 문장으로 언급된 기관을 근거 응답 수 순서로 정리했어요. 품질 순위가 아니에요. 점이 켜진 칸은 그 AI의 이번 주 응답이 이 기관을 직접 언급한 거예요. 카드를 눌러 상담 후보를 최대 3곳 담으면 3단계 기록지에 자리가 생겨요.`,
        ),
        ...(topList.length
          ? topList.map((c, i) => candidateCard(c, i + 1))
          : [h('p', { class: 'empty-state', text: '이번 주에는 응답 원문에서 언급된 기관이 없었어요. 아래 나머지 후보에서 4주 기준을 볼 수 있어요.' })]),
      ),
    );

    main.appendChild(compareCard(pickedCandidates(), models));

    const callHost = h('div', { class: 'call-sheet-host' }, callSheetCard());
    main.appendChild(callHost);
    main.appendChild(checklistCard());
    main.appendChild(moversCard());
    const othersNode = othersCard();
    if (othersNode) main.appendChild(othersNode);
    main.appendChild(rawResponsesCard(note));
    main.appendChild(citationsCard());
    const nearbyNode = nearbyCard();
    if (nearbyNode) main.appendChild(nearbyNode);

    main.appendChild(h('div', { class: 'print-sheet-host' }, printSheetNode()));

    const actions = h(
      'section',
      { class: 'card region-actions' },
      h('a', { class: 'btn btn-ghost btn-block', href: '#/', text: '← 다른 지역 고르기' }),
      h('a', { class: 'btn btn-ghost btn-block', href: `#/c/${encodeURIComponent(note.category)}`, text: `${catMeta?.shortName ?? note.category} 전국 인용 출처·질문 수요 보기 →` }),
    );
    main.appendChild(actions);

    page.appendChild(main);
    page.appendChild(
      siteFooter(meta, {
        questionUrl: `https://www.genrank.com/ko-kr/q/${encodeURIComponent(note.question.slug)}`,
      }),
    );
    root.replaceChildren(page);
    if (initialPaintDone) window.scrollTo(0, scrollY);
    initialPaintDone = true;
    restoreFocus(focusKey);
  }

  paint();
}
