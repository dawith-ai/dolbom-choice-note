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
  fmtRank,
  deltaLabel,
  toast,
  weekRangeText,
} from '../ui';
import { buildNoteText, checklistFor, copyText, loadNote, saveNote, selectNodeText, type StoredNote } from '../content';
import { siteFooter, staleBanner, topBar, notFoundView } from './common';
import { guideForSlug, nearbyRegionsInCategory } from '../regionGuide';
import { nearbyChips, renderUnmeasuredRegionPage } from './guide';
import { badgeRow } from './badge';
import { compareCard } from './compareCard';
import { ltcCard } from './ltcCard';
import { rawResponsesCard } from './rawCard';
import { needsCard } from './needsCard';
import { ltcSummaryLines, supportsLtc, type LtcInput } from '../ltcRates';

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

export async function renderRegion(root: HTMLElement, categoryKey: string, slug: string): Promise<void> {
  const meta: Meta = await loadMeta();
  const cat = meta.categories.find((c) => c.key === categoryKey);
  if (!cat) {
    root.replaceChildren(notFoundView('이 업종의 노트가 없어요', '주소의 업종 이름을 확인하거나 지역 선택으로 돌아가 주세요.'));
    return;
  }
  const slim = cat.regions.find((r) => r.slug === slug);
  if (!slim) {
    const guide = guideForSlug(meta, categoryKey, slug);
    if (guide) {
      renderUnmeasuredRegionPage(root, meta, cat, guide);
      return;
    }
    root.replaceChildren(
      notFoundView('이 지역 노트가 없어요', '지역 이름을 다시 확인해 주세요. 홈에서 측정 중인 지역을 고를 수 있어요.'),
    );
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
      root.replaceChildren(notFoundView('이 지역 노트가 없어요', '지역 이름을 다시 확인해 주세요.'));
      return;
    }
    throw error;
  }

  const catMeta = meta.categories.find((c) => c.key === note.category);
  const content = checklistFor(note.category);
  const validCheckIds = content.checklist.map((item) => item.id);
  const models: ModelInfo[] = [...note.models].sort((a, b) => b.weight - a.weight);
  const byId = new Map(note.candidates.map((c) => [c.id, c]));
  let stored: StoredNote = loadNote(note, validCheckIds);
  const defaultLtc: LtcInput = {
    grade: '3',
    careType: note.category === 'services-care-homecare' ? 'home' : 'facility',
    reduction: 'none',
  };
  let ltcInput: LtcInput = stored.ltc ?? defaultLtc;
  let needId: string | null = stored.need;
  const noteLtc = (): LtcInput | null => (supportsLtc(note.category) ? ltcInput : null);
  const noteNeed = (): string | null => needId;
  let notice = '';
  let othersOpen = false;
  let previewOpen = false;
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
    saveNote(note, stored);
  }

  function togglePick(id: string): void {
    const index = stored.picked.indexOf(id);
    if (index >= 0) {
      stored.picked.splice(index, 1);
      notice = '';
    } else if (stored.picked.length >= 3) {
      notice = '후보는 3곳까지 담을 수 있어요. 먼저 담은 곳을 빼고 담아 주세요.';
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

  function candidateCard(c: Candidate, rank: number): HTMLElement {
    const picked = stored.picked.includes(c.id);
    const dots = models.map((m) => {
      const pm = c.perModel.find((p) => p.modelId === m.id);
      const on = Boolean(pm?.rankWeek);
      const label = `${m.name}: 이번 주 ${on ? `${pm?.rankWeek}위` : '미언급'} · 4주 ${pm?.mentions4w ?? 0}/${pm?.trials4w ?? 0}회`;
      return h('span', { class: `dot${on ? ' on' : ''}`, title: label, 'aria-label': label });
    });
    const pct = fmtPct(c.mentionRate4w);

    let deltaNode: HTMLElement;
    if (c.deltaAiCount === null) {
      deltaNode = h('span', { class: 'delta flat', text: c.prevInTop10 ? '지난주 변동 없음' : '지난주 상위 10곳 밖' });
    } else if (c.deltaAiCount > 0) {
      deltaNode = h('span', { class: 'delta up', text: `▲ ${deltaLabel(c.deltaAiCount)} (지난주 ${c.aiCountPrev}곳)` });
    } else if (c.deltaAiCount < 0) {
      deltaNode = h('span', { class: 'delta down', text: `▼ ${Math.abs(c.deltaAiCount)}곳 (지난주 ${c.aiCountPrev}곳)` });
    } else {
      deltaNode = h('span', { class: 'delta flat', text: `지난주와 같음 (${c.aiCountPrev}곳)` });
    }

    return h(
      'article',
      { class: `candidate${picked ? ' picked' : ''}`, 'data-candidate-id': c.id },
      h(
        'div',
        { class: 'cand-head' },
        h('span', { class: 'rank-badge', text: String(rank) }),
        h('h3', { class: 'cand-name', text: c.name }),
        h('button', {
          class: `pick-btn${picked ? ' picked' : ''}`,
          type: 'button',
          'aria-pressed': picked ? 'true' : 'false',
          'aria-label': picked ? `${c.name} 담김 (빼기)` : `${c.name} 후보에 담기`,
          'data-focus-key': `pick-${c.id}`,
          onclick: () => togglePick(c.id),
          text: picked ? '담김 ✓' : '+ 담기',
        }),
      ),
      badgeRow(c, models.length),
      h(
        'div',
        { class: 'consensus-row' },
        h('div', { class: 'dots', 'aria-hidden': 'true' }, ...dots),
        h('span', { class: 'consensus-count' }, `AI ${models.length}곳 중 `, h('b', { text: `${c.aiCountWeek}곳` }), ' 언급'),
        deltaNode,
      ),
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
              title: `${m.name}: 이번 주 ${on ? `${pm?.rankWeek}위` : '미언급'} · 4주 ${pm?.mentions4w ?? 0}/${pm?.trials4w ?? 0}회`,
            },
            h('span', { class: 'ai-chip-name', text: modelShort(m.id, m.name) }),
            h('b', { text: on ? `${pm?.rankWeek}위` : '-' }),
          );
        }),
      ),
      h(
        'div',
        { class: 'cand-stats' },
        h('div', null, h('span', { text: '4주 언급률' }), h('b', { text: pct }), h('small', { text: `${c.mentions4w}/${c.trials4w}회` })),
        h('div', null, h('span', { text: '4주 평균 순위' }), h('b', { text: fmtRank(c.meanRank4w) }), h('small', { text: '언급된 답변 기준' })),
        h('div', null, h('span', { text: '이번 주 평균 순위' }), h('b', { text: fmtRank(c.avgRankWeek) }), h('small', { text: c.bestRankWeek !== null ? `최고 ${c.bestRankWeek}위` : '이번 주 미언급' })),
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
            h('small', { text: w.inTop10 ? (w.avgRank === null ? ' ' : `평균 ${w.avgRank}위`) : '순위 밖' }),
          ),
        ),
      ),
    );
  }

  function buildNoteCard(): HTMLElement {
    const picked = pickedCandidates();
    const slots: (Candidate | undefined)[] = [0, 1, 2].map((i) => picked[i]);

    const previewPre = h('pre', { tabindex: '-1' });
    previewPre.textContent = buildNoteText(note, picked, stored.checks, stored.memos, noteLtc(), noteNeed());
    const previewDetails = h(
      'details',
      { class: 'note-preview', open: previewOpen || undefined },
      h('summary', { text: '노트 미리보기' }),
      previewPre,
    );
    previewDetails.addEventListener('toggle', () => {
      previewOpen = previewDetails.open;
    });

    const sameAsTop =
      picked.length === note.topCandidates.length && picked.every((c, i) => c.id === note.topCandidates[i]);

    return h(
      'section',
      { class: 'card note-card', id: 'note' },
      h(
        'div',
        { class: 'print-only print-head' },
        h('p', { class: 'print-kicker', text: '돌봄 선택 노트 · 상담 전 비교 후보 3곳' }),
        h('h1', { class: 'print-title', text: note.regionFullName }),
        h('p', { class: 'print-question', text: `“${note.question.text}”` }),
        h('p', {
          class: 'print-meta',
          text: `측정 주 ${note.weekStart} (${weekRangeText(meta.weekStart, meta.weekEnd)}) · 출처: GenRank.com · 방법론 v${note.methodologyVersion ?? '-'}`,
        }),
      ),
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: '상담 전 비교 후보 3곳' }),
        h('span', { class: 'pill', text: `${picked.length}/3` }),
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
              h('span', { class: 'slot-empty', text: '후보 카드에서 ‘담기’를 눌러 채워요' }),
            );
          }
          const memoInput = h('input', {
            class: 'slot-memo',
            type: 'text',
            maxlength: 120,
            placeholder: '확인 메모 (예: 상담 날짜·면회 규칙)',
            'aria-label': `${c.name} 확인 메모`,
            'data-focus-key': `memo-${c.id}`,
          });
          memoInput.value = stored.memos[c.id] ?? '';
          const memoPrint = h('p', {
            class: 'slot-memo-print print-only',
            text: stored.memos[c.id] ? `메모: ${stored.memos[c.id].trim()}` : '',
          });
          memoInput.addEventListener('input', () => {
            const value = memoInput.value.slice(0, 120);
            if (value.trim()) stored.memos[c.id] = value;
            else delete stored.memos[c.id];
            memoPrint.textContent = value.trim() ? `메모: ${value.trim()}` : '';
            previewPre.textContent = buildNoteText(note, pickedCandidates(), stored.checks, stored.memos, noteLtc(), noteNeed());
            persist();
          });
          return h(
            'li',
            { class: 'slot filled' },
            h('span', { class: 'slot-num', text: String(i + 1) }),
            h(
              'div',
              { class: 'slot-body' },
              h('strong', { text: c.name }),
              h('small', { text: `이번 주 AI ${models.length}곳 중 ${c.aiCountWeek}곳 · 4주 언급률 ${fmtPct(c.mentionRate4w)} · 4주 평균 ${fmtRank(c.meanRank4w)}` }),
              memoInput,
              memoPrint,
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
            text: '추천 3곳으로 채우기',
          })
        : null,
      supportsLtc(note.category)
        ? h(
            'div',
            { class: 'print-only print-ltc' },
            ...ltcSummaryLines(ltcInput).map((line, i) =>
              h('p', { class: i === 0 ? 'print-ltc-title' : 'print-ltc-line', text: line }),
            ),
          )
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
              const text = buildNoteText(note, pickedCandidates(), stored.checks, stored.memos, noteLtc(), noteNeed());
              const ok = await copyText(text);
              if (ok) {
                toast('노트를 복사했어요. 메모장·가족 단체방에 붙여 넣어 보세요');
              } else {
                previewOpen = true;
                previewDetails.open = true;
                previewPre.textContent = text;
                selectNodeText(previewPre);
                toast('복사에 실패했어요. 미리보기 글을 선택해 두었어요. Ctrl+C로 복사해 주세요');
              }
            },
          },
          svgIcon(ICON_COPY, 18),
          '노트 복사',
        ),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          'data-focus-key': 'print-note',
          onclick: () => window.print(),
        }, svgIcon(ICON_PRINT, 18), '인쇄·PDF'),
      ),
      previewDetails,
      h('p', {
        class: 'muted small note-hint',
        text: '후보·메모·체크리스트는 이 기기에만 저장돼요. 서버로 보내지 않아요. 인쇄·PDF를 누르면 이 노트와 체크리스트만 깔끔하게 인쇄돼요.',
      }),
    );
  }

  function moversCard(): HTMLElement {
    const { up, down, newToTop10 } = note.movers;
    const rows: HTMLElement[] = [];
    const row = (b: { name: string; aiCountWeek: number; aiCountPrev: number | null; deltaAiCount: number | null; newInTop10: boolean }, kind: 'up' | 'down' | 'new'): HTMLElement => {
      const badge = kind === 'up' ? `▲ +${b.deltaAiCount}곳` : kind === 'down' ? `▼ ${Math.abs(b.deltaAiCount ?? 0)}곳` : '★ 새로 진입';
      const prevText = b.aiCountPrev === null ? '지난주 상위 10곳 밖' : `지난주 ${b.aiCountPrev}곳 → 이번 주 ${b.aiCountWeek}곳`;
      return h(
        'li',
        { class: `mover-item ${kind}` },
        h('span', { class: 'mover-badge', text: badge }),
        h('span', { class: 'mover-text' }, h('strong', { text: b.name }), h('small', { text: `${prevText} · 이번 주 AI ${models.length}곳 중 ${b.aiCountWeek}곳` })),
      );
    };
    up.forEach((b) => rows.push(row(b, 'up')));
    newToTop10.filter((b) => !up.some((u) => u.id === b.id)).forEach((b) => rows.push(row(b, 'new')));
    down.forEach((b) => rows.push(row(b, 'down')));
    if (rows.length === 0) {
      return h(
        'section',
        { class: 'card movers-card' },
        h('div', { class: 'section-head' }, h('h2', { text: '이번 주 변화' }), h('span', { class: 'pill', text: '지난주 대비' })),
        h('p', { class: 'muted small', text: '지난주와 비교해 눈에 띄는 변동이 없어요.' }),
      );
    }
    return h(
      'section',
      { class: 'card movers-card' },
      h('div', { class: 'section-head' }, h('h2', { text: '이번 주 변화' }), h('span', { class: 'pill', text: '지난주 대비' })),
      h('ul', { class: 'mover-items' }, ...rows.slice(0, 6)),
      h('p', { class: 'muted small', text: '지난주에도 상위 10곳에 있던 후보만 정확히 비교할 수 있어요. 그 밖의 후보는 ‘지난주 상위 10곳 밖’으로 표시돼요.' }),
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
        h('h2', { text: 'AI가 인용한 출처' }),
        h('span', { class: 'pill', text: `${note.citationsSummary.domains}개 사이트` }),
      ),
      h(
        'p',
        { class: 'muted small' },
        `이 지역 질문에 대한 이번 주 답변 ${models.length}곳이 근거로 링크한 사이트예요. “답변 ${models.length}곳 중 N곳 인용”은 AI 답변 ${models.length}개 중 N개가 그 사이트를 인용했다는 뜻이에요.`,
      ),
      list.length
        ? h(
            'ul',
            { class: 'cite-list' },
            ...list.map((c) => {
              const href = safeUrl(c.url);
              const inner = [
                h('span', { class: 'cite-domain', text: c.domain }),
                h('span', { class: 'cite-meta', text: `${CITATION_TYPE_KO[c.type ?? 'other'] ?? c.type ?? '기타'} · 답변 ${models.length}곳 중 ${c.responses}곳 인용` }),
              ];
              return h(
                'li',
                null,
                href
                  ? h('a', { class: 'cite-row', href, target: '_blank', rel: 'noopener noreferrer', title: c.title ?? c.domain }, ...inner)
                  : h('div', { class: 'cite-row' }, ...inner),
              );
            }),
          )
        : h('p', { class: 'muted small', text: '이번 주 이 질문의 답변에는 인용 출처가 없었어요.' }),
      h('a', { class: 'text-link', href: `#/c/${encodeURIComponent(note.category)}`, text: '전국 단위 인용 출처·순위 변화 보기 →' }),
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
        h('h2', { text: '전화 상담 전에 물어볼 것' }),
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
      h('summary', null, h('span', { text: `나머지 후보 ${others.length}곳 더 보기` }), h('span', { class: 'pill', text: 'AI 언급 순' })),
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
              h('small', { text: `이번 주 AI ${models.length}곳 중 ${c.aiCountWeek}곳 · 4주 언급률 ${fmtPct(c.mentionRate4w)} · 4주 평균 ${fmtRank(c.meanRank4w)}` }),
            ),
            h('button', {
              class: `pick-btn small${picked ? ' picked' : ''}`,
              type: 'button',
              'aria-pressed': picked ? 'true' : 'false',
              'aria-label': picked ? `${c.name} 담김 (빼기)` : `${c.name} 후보에 담기`,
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
      h('div', { class: 'section-head' }, h('h2', { text: '가까운 지역 노트' }), h('span', { class: 'pill', text: '가까운 순' })),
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
        h('p', { class: 'eyebrow', text: `AI ${models.length}곳에 이렇게 물었어요` }),
        h('h1', { class: 'question-text', text: `“${note.question.text}”` }),
        h(
          'p',
          { class: 'question-meta' },
          note.question.rankScore !== null ? `질문 수요 점수 ${note.question.rankScore}` : null,
          note.question.naverPcSignals !== null ? ` · 검색 신호(네이버 PC) ${note.question.naverPcSignals}` : null,
          note.question.weeksMeasured !== null ? ` · ${note.question.weeksMeasured}주 측정` : null,
        ),
        staleBanner(meta),
      ),
    );

    // ---- consensus: top three candidates
    const consensus = h(
      'section',
      { class: 'card consensus-card' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', { text: 'AI 6곳이 같은 곳을 말했어요' }),
        h('span', { class: 'pill pill-computed', text: '우리 계산' }),
      ),
      h(
        'p',
        { class: 'muted small' },
        `이번 주 이 질문에 대한 AI ${models.length}개 답변에서 몇 곳이 같은 기관을 언급했는지 세어 순서대로 정리했어요. 의료 품질 순위가 아니에요. 점이 켜진 칸은 이번 주에 그 AI가 이 기관을 직접 언급한 거예요.`,
      ),
      ...(topList.length
        ? topList.map((c, i) => candidateCard(c, i + 1))
        : [h('p', { class: 'empty-state', text: '이번 주에는 AI 답변에서 언급된 기관이 없었어요. 아래 나머지 후보에서 4주 기준을 볼 수 있어요.' })]),
    );
    main.appendChild(consensus);

    main.appendChild(buildNoteCard());
    main.appendChild(compareCard(pickedCandidates(), models));
    if (supportsLtc(note.category)) {
      main.appendChild(
        ltcCard(ltcInput, (next) => {
          ltcInput = next;
          stored.ltc = next;
          persist();
          paint();
        }),
      );
    }
    const needsNode = needsCard(note, needId, models, (next) => {
      needId = next;
      stored.need = next;
      persist();
      paint();
    });
    if (needsNode) main.appendChild(needsNode);
    main.appendChild(moversCard());
    const othersNode = othersCard();
    if (othersNode) main.appendChild(othersNode);
    main.appendChild(rawResponsesCard(note));
    main.appendChild(citationsCard());
    main.appendChild(checklistCard());
    const nearbyNode = nearbyCard();
    if (nearbyNode) main.appendChild(nearbyNode);

    const actions = h(
      'section',
      { class: 'card region-actions' },
      h('a', { class: 'btn btn-ghost btn-block', href: '#/', text: '← 다른 지역 선택하기' }),
      h('a', { class: 'btn btn-ghost btn-block', href: `#/c/${encodeURIComponent(note.category)}`, text: `${catMeta?.shortName ?? note.category} 전국 흐름 보기 →` }),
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
