import { loadMeta } from '../data';
import type { Meta } from '../types';
import { h, weekRangeText } from '../ui';
import { siteFooter, topBar } from './common';

function section(title: string, ...children: (Node | string | null | false)[]): HTMLElement {
  return h('section', { class: 'card about-card' }, h('h2', { text: title }), ...children);
}

export async function renderAbout(root: HTMLElement): Promise<void> {
  const meta: Meta = await loadMeta();
  const page = h('div', { class: 'page about-page' });
  page.appendChild(topBar('방법론·안내', `측정 주 ${meta.weekStart} · 출처: GenRank.com`, '#/'));

  const main = h('main', { class: 'region-main' });
  main.appendChild(
    h(
      'section',
      { class: 'question-hero' },
      h('p', { class: 'eyebrow', text: '돌봄 선택 노트' }),
      h('h1', { class: 'question-text', text: '이 노트는 이렇게 만들어요' }),
      h('p', { class: 'question-lede' }, '화면에 보이는 모든 숫자는 GenRank.com 공식 API v2의 주간 측정값에서 나오고, 합의 수·언급률 같은 파생 지표는 그 원수치로부터 계산한 우리 지표예요.'),
    ),
  );

  main.appendChild(
    section(
      '데이터 출처와 갱신',
      h(
        'ul',
        { class: 'about-list' },
        h('li', null, h('strong', { text: '출처' }), ': GenRank.com (', h('a', { href: meta.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: 'genrank.com' }), ') 한국 인덱스 · API ', meta.apiVersion),
        h('li', null, h('strong', { text: '측정 주' }), `: ${meta.weekStart} (${weekRangeText(meta.weekStart, meta.weekEnd)}, 일요일 00:00 KST 시작) · 방법론 v${meta.methodologyVersion ?? '–'}`),
        h('li', null, h('strong', { text: '갱신' }), ': 매주 월요일 09:00(KST)에 자동 수집된 스냅샷을 커밋해요. 스냅샷은 지난주 일요일 측정일을 피해 수집해요.'),
        h('li', null, h('strong', { text: '브라우저' }), ': 화면은 커밋된 정적 JSON만 읽어요. API 키는 서버(수집 스크립트)에만 있고 화면·저장소에는 없어요.'),
        h('li', null, h('strong', { text: '수집 범위' }), `: 돌봄 지역 질문 ${meta.regionCount}개(지역×업종) · 업종 ${meta.categories.length}개. GenRank 인덱스 전체를 다시 배포하지 않고, 선택한 돌봄 업종의 상위 결과만 보여줘요.`),
      ),
      h('p', { class: 'muted small', text: `이 스냅샷은 ${meta.generatedAt.slice(0, 16).replace('T', ' ')} UTC에 생성됐어요.` }),
    ),
  );

  main.appendChild(
    section(
      '지표 뜻 (우리 계산)',
      h(
        'dl',
        { class: 'glossary' },
        h('dt', { text: '합의 수 — 이번 주 N곳' }),
        h('dd', { text: '이번 주 지역 질문에 대한 AI 패널 6개 서비스의 답변 중, 그 기관을 직접 언급한 서비스의 수예요. 6곳 모두면 ‘만장일치’예요. 의료 품질 점수가 아니에요.' }),
        h('dt', { text: '4주 언급률' }),
        h('dd', { text: '최근 4주 동안 현재 AI 패널 6곳이 각각 이 질문에 답한 24번의 기회 중, 이 기관이 언급된 비율이에요(GenRank가 공개한 trials·mentions를 더해서 계산). 4주 창 안에 이미 은퇴한 AI 서비스가 측정된 주의 값은 현재 패널 기준으로 제외해요.' }),
        h('dt', { text: '4주 평균 순위 / 이번 주 평균 순위' }),
        h('dd', { text: '언급된 답변 안에서 이 기관이 몇 번째로 놓였는지의 평균이에요. 순위는 기관의 품질이나 규모를 뜻하지 않아요.' }),
        h('dt', { text: '지난주 대비' }),
        h('dd', { text: '같은 질문의 지난주 응답(상위 10곳)과 비교해 언급한 AI 서비스 수가 얼마나 달라졌는지예요. 지난주 상위 10곳 밖이었던 기관은 비교할 수 없어 ‘상위 10곳 밖’으로 표시해요.' }),
        h('dt', { text: 'AI가 인용한 출처' }),
        h('dd', { text: 'AI 답변이 링크한 사이트를 모은 것이에요. “답변 6곳 중 2곳 인용”은 6개 AI 답변 중 2개가 그 사이트를 인용했다는 뜻이에요. 공식 평가 자료(건강보험심사평가원·국민건강보험공단 등)와 블로그·영상이 섞여 있어요.' }),
      ),
      h('p', { class: 'muted small', text: '원수치(trials, mentions, answers, 순위, 점수)는 GenRank.com이 공개한 값이고, 합의 수·언급률·평균 순위·변화량은 그 원수치로 계산한 우리 지표예요. GenRank.com의 공식 조사 결과로 표기하지 않아요.' }),
    ),
  );

  main.appendChild(
    section(
      'AI 서비스 패널',
      h('p', { class: 'muted small', text: `지역 질문에 답한 AI ${meta.modelsRegional.length}곳과 가중치예요 (GenRank 한국 지역 패널).` }),
      h(
        'ul',
        { class: 'model-list' },
        ...[...meta.modelsRegional]
          .sort((a, b) => b.weight - a.weight)
          .map((m) => h('li', null, h('strong', { text: m.name }), h('span', { text: `${m.provider} · 가중치 ${Math.round(m.weight * 100)}%${m.effectiveFrom ? ` · ${m.effectiveFrom.slice(0, 10)}부터` : ''}` }))),
      ),
      h('p', { class: 'muted small', text: `전국 화면은 전국 패널 ${meta.modelsNational.length}곳의 가중치를 써요: ${[...meta.modelsNational].sort((a, b) => b.weight - a.weight).map((m) => `${m.name} ${Math.round(m.weight * 100)}%`).join(' · ')}` }),
    ),
  );

  main.appendChild(
    section(
      '지역 범위',
      h(
        'ul',
        { class: 'about-list' },
        ...meta.categories.map((c) => h('li', null, h('strong', { text: c.shortName }), `: 지역 질문 ${c.regionCount}개 지역 · 전국 질문 ${c.nationalQuestionCount}개 · 브랜드 ${c.brandCount ?? '–'}곳`)),
      ),
      meta.nationalOnly.length
        ? h(
            'div',
            null,
            h('p', { class: 'muted small', text: '같은 돌봄 계열이지만 GenRank 한국 인덱스에 지역별 질문이 아직 없는 업종이에요. 이 노트에서는 지역별 노트를 만들지 않아요.' }),
            h('ul', { class: 'about-list' }, ...meta.nationalOnly.map((n) => h('li', null, h('strong', { text: n.name }), `: 전국 질문 ${n.nationalQuestions ?? '–'}개 · 지역 질문 ${n.regionalQuestions ?? 0}개 · ${n.note}`))),
          )
        : null,
    ),
  );

  main.appendChild(
    section(
      '꼭 알아 두세요',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: 'AI 추천은 품질·의료 수준 평가가 아니에요. 언급 수가 많은 곳이 더 좋은 곳이라는 뜻이 아니에요.' }),
        h('li', { text: '광고가 아니에요. 특정 기관을 깎아내리려는 표현은 쓰지 않고, 언급된 사실만 보여줘요.' }),
        h('li', { text: '실제 선택은 방문·전화 상담·공식 정보(건강보험심사평가원, 국민건강보험공단 장기요양기관 찾기 등)로 확인하세요.' }),
        h('li', { text: '지역별 언급 결과는 질문 응답에서 우리가 계산한 값이에요. GenRank 카테고리 순위·history·matrix는 전국 전용이라 지역에 쓰지 않았어요.' }),
        h('li', { text: 'GenRank.com 공식 서비스가 아닌 공모전 출품작이에요. GenRank.com이 이 노트나 특정 기관을 보증하지 않아요.' }),
        h('li', { text: '저장한 후보와 체크리스트는 이 브라우저(localStorage)에만 남고 어디로도 전송되지 않아요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      'AI 도구 사용 범위',
      h('p', { text: '코드 작성·테스트 보조·문서 정리에 AI 코딩 도구(Anthropic Claude 기반)를 사용했어요. 데이터 수집·가공은 GenRank.com 공식 API v2의 응답만 사용하고, 화면의 수치를 임의로 만들거나 바꾸지 않아요.' }),
      h('p', { class: 'muted small' }, '코드는 GitHub 공개 저장소 ', h('a', { href: 'https://github.com/dawith-ai/dolbom-choice-note', target: '_blank', rel: 'noopener noreferrer', text: 'dawith-ai/dolbom-choice-note' }), '에서 볼 수 있어요. GenRank.com 데이터는 GenRank.com 약관(제3조 데이터 라이선스)에 따라 출처를 표기해 이용했어요.'),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
