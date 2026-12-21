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

  const main = h('main', { class: 'region-main', id: 'main-content', tabindex: '-1' });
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
        h('li', null, h('strong', { text: '측정 주' }), `: ${meta.weekStart} (${weekRangeText(meta.weekStart, meta.weekEnd)}, 일요일 00:00 KST 시작) · 방법론 v${meta.methodologyVersion ?? '-'}`),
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
        h('dt', { text: '합의 수: 이번 주 N곳' }),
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
        ...meta.categories.map((c) => h('li', null, h('strong', { text: c.shortName }), `: 지역 질문 ${c.regionCount}개 지역 · 전국 질문 ${c.nationalQuestionCount}개 · 브랜드 ${c.brandCount ?? '-'}곳`)),
      ),
      meta.nationalOnly.length
        ? h(
            'div',
            null,
            h('p', { class: 'muted small', text: '같은 돌봄 계열이지만 GenRank 한국 인덱스에 지역별 질문이 아직 없는 업종이에요. 이 노트에서는 지역별 노트를 만들지 않아요.' }),
            h('ul', { class: 'about-list' }, ...meta.nationalOnly.map((n) => h('li', null, h('strong', { text: n.name }), `: 전국 질문 ${n.nationalQuestions ?? '-'}개 · 지역 질문 ${n.regionalQuestions ?? 0}개 · ${n.note}`))),
          )
        : null,
    ),
  );

  main.appendChild(
    section(
      '지역 질문이 없는 곳은 이렇게 안내해요',
      h(
        'p',
        { class: 'muted small' },
        `GenRank 한국 인덱스의 지역 질문은 아직 ${meta.categories.map((c) => c.shortName).join(' ')} 각 ${meta.categories.map((c) => c.regionCount).join('/')}개 지역에서만 측정되고 있어요.`,
      ),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '측정되지 않은 구(예: 요양원·요양병원의 양천구)를 검색하면 막다른 화면 대신 “아직 없다”고 알리고, 서울 25개 자치구 인접 관계로 고른 가까운 측정 지역(인접 구 → 2-hop 구 → 서울 → 전국)으로 이어 줘요.' }),
        h('li', { text: '그 지역이 다른 업종(예: 산후조리원·산후도우미)에서는 측정되고 있으면 그 지역 노트로 바로 가는 링크를 보여 줘요.' }),
        h('li', { text: '지역 노트 아래에도 가까운 지역 노트를 함께 보여 줘 다른 동네와 비교할 수 있어요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '우리 상황으로 원문 근거 찾기',
      h('p', { class: 'muted small' }, '지역 노트의 ‘우리 상황으로 원문 근거 찾기’ 카드에서는 보호자의 상황(예: 치매·인지장애, 뇌졸중·재활, 모유·수유)을 고르면, 같은 주 AI 응답 원문(response_text)에서 그 상황 키워드가 나온 답변만 골라 상위 후보별 언급 수와 실제 문장을 보여 줘요.'),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '상황 키워드가 나온 정상 응답 N곳 중 각 후보가 함께 언급된 응답 수와 최고 순위를 표시하고, 원문 문장을 그대로 인용해 보여 줘요.' }),
        h('li', { text: '기계적으로 키워드를 찾은 것이라 의료적 판단이 아니며, 고른 상황과 근거 요약은 노트 복사(가족 공유 노트)에 함께 들어가요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '같은 주 AI 원문 응답 대조',
      h('p', { class: 'muted small' }, '지역 노트의 ‘같은 주 AI 원문 응답 대조’ 카드에서는 화면에 그린 합의 수·순위를, 같은 측정 주 GenRank API v2 결과 응답(results)의 원문(response_text)·언급 목록(entities)·인용 출처 URL(citations)에서 다시 세어 바로 대조할 수 있어요.'),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: 'AI 6곳 각각의 이번 주 응답 상태(정상·빈 응답·실패), 원문에 나온 기관과 순위, 링크된 인용 출처 URL, 응답 원문을 접었다 펼쳐 볼 수 있어요.' }),
        h('li', { text: '화면의 합의 수와 원문 응답에서 다시 센 수가 같은지 후보마다 ‘일치 ✓ / 불일치 ✗’로 표시해요. 모든 지역 노트에서 100% 일치하는지 자동 테스트로 검증해요.' }),
        h('li', { text: '원문에 남은 긴 줄표(em dash)는 사이트 표기 기준에 맞춰 가운뎃점(·)으로 바꿔 보여 줘요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '장기요양 본인부담금 간이 계산기',
      h('p', { class: 'muted small' }, '요양원·요양병원과 방문요양·간병 노트에는 장기요양등급별(1~5등급·인지지원등급) 예상 본인부담금을 바로 계산하는 카드가 있어요. 계산 결과는 노트 복사·인쇄 요약문에도 함께 담겨요.'),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '재가급여(방문요양·주야간보호 등)는 2026.1.1 기준 등급별 월 한도액에 본인부담률 15%를 적용해요.' }),
        h('li', { text: '시설급여(요양원 입소)는 노인요양시설 1일 급여비용 × 30일에 본인부담률 20%를 적용해요. 인지지원등급은 시설급여 대상이 아니에요.' }),
        h('li', { text: '40% 감경(재가 9%·시설 12%), 60% 감경(재가 6%·시설 8%), 의료급여 수급자(면제)를 고를 수 있어요.' }),
        h('li', { text: '식대·상급침실·이·미용·간병비 등 비급여와 한도 초과분은 전액 본인부담이며, 요양병원은 건강보험이라 이 계산과 달라요. 수치는 국민건강보험공단 2026년 월 한도액·급여비용과 보건복지부 고시(2026.1.1 시행)를 따랐어요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '후보 뱃지와 1:1 비교 카드',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: 'AI 6곳 연속 언급: 이번 주를 포함해 2주 이상 연속으로 AI 6곳이 모두 그 기관을 언급했어요.' }),
        h('li', { text: '신규 진입: 지난주 상위 10곳 밖이었는데 이번 주 처음으로 언급됐어요.' }),
        h('li', { text: '단독 언급: 이번 주에는 AI 6곳 중 1곳만 언급했어요.' }),
        h('li', { text: '담은 후보 2~3곳은 언급 AI 수·AI별 순위·4주 언급률·평균 순위·지난주 대비·4주 추이를 표로 나란히 1:1 비교할 수 있어요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '연결이 끊기거나 오류가 나도 멈추지 않아요',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '없는 지역·업종 주소로 들어오면 빈 화면 · 404 대신 안내와 돌아가기 버튼을 보여 줘요(불필요한 404 요청도 보내지 않아요).' }),
        h('li', { text: '불러오는 동안에는 스켈레톤 자리 표시를 보여 주고, 응답이 0.7초 넘게 걸리면 “응답이 조금 늦어지고 있어요” 배너를 띄워요.' }),
        h('li', { text: '서버 오류(HTTP 500 등)·오프라인·응답 시간 초과(12초)를 구분해 안내하고, “다시 시도” 버튼으로 재요청해요.' }),
        h('li', { text: '브라우저 저장소(localStorage) 값이 손상됐거나 형식이 다르면 기본 후보 3곳으로 복구해요. 사용자가 후보를 모두 뺀 상태는 새로고침해도 그대로 유지돼요.' }),
        h('li', { text: '클립보드 복사가 막혀 있으면 미리보기를 자동으로 열고 노트 글을 범위 선택해 직접 복사할 수 있게 해요.' }),
        h('li', { text: '인쇄·PDF는 상담 전 노트(후보 3곳·메모·장기요양 간이 계산·체크리스트)만 깔끔하게 인쇄돼요.' }),
      ),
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
      h('p', { text: '코드 작성·디벨롭·디버깅·테스트 보조·문서 정리에 Anthropic Claude 기반 AI 코딩 도구를 사용했어요. 데이터 수집·가공은 GenRank.com 공식 API v2의 응답만 사용하고, 화면의 수치를 임의로 만들거나 바꾸지 않아요.' }),
      h('p', { class: 'muted small' }, '코드는 GitHub 공개 저장소 ', h('a', { href: 'https://github.com/dawith-ai/dolbom-choice-note', target: '_blank', rel: 'noopener noreferrer', text: 'dawith-ai/dolbom-choice-note' }), '에서 볼 수 있어요. GenRank.com 데이터는 GenRank.com 약관(제3조 데이터 라이선스)에 따라 출처를 표기해 이용했어요.'),
    ),
  );

  main.appendChild(
    section(
      '검증',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '변환 로직 단위 테스트(node --test): 합의 수·4주 언급률·평균 순위·주간 변화·인용 출처 집계·메타 생성·원문 응답 대조를 검증해요.' }),
        h('li', { text: '스냅샷 정합성 테스트: 115개 지역 노트 전부에서 화면 수치와 같은 주 원문 응답에서 다시 센 수가 100% 일치하는지 검증해요.' }),
        h('li', { text: 'Playwright E2E 테스트(데스크톱 + 모바일 375×812): 홈·검색·미측정 지역 안내·지역 노트·후보 담기/빼기/새로고침 유지·뱃지·1:1 비교·장기요양 계산기·원문 응답 대조·메모·체크리스트·복사(실패 폴백 포함)·인쇄·느린 응답 스켈레톤/지연 배너·500 오류/오프라인 오류와 재시도·전국 흐름·방법론·없는 주소·콘솔 에러 0건·가로 넘침 0건을 확인해요.' }),
        h('li', { text: '테스트는 저장소의 scripts/tests에 있고 npm test / npm run test:e2e로 실행할 수 있어요.' }),
      ),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
