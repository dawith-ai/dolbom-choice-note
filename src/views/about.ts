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
      h('p', { class: 'eyebrow', text: '돌봄 준비 시트' }),
      h('h1', { class: 'question-text', text: '부모님 요양 준비 시트는 이렇게 만들어요' }),
      h('p', { class: 'question-lede' }, '장기요양 예상 비용 계산(1단계), 돌봄 조건별 응답 원문 근거와 인용 출처 확인(2단계), 전화 상담 기록지와 가족 공유·인쇄 시트(3단계)를 한 흐름으로 묶었어요. 유입·후보 관련 숫자는 GenRank.com 공식 API v2의 주간 측정값에서만 나와요.'),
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
        h('li', null, h('strong', { text: '수집 범위' }), `: 돌봄 지역 질문 ${meta.regionCount}개(지역×업종) · 업종 ${meta.categories.length}개. 선택한 돌봄 업종의 지역 질문 결과만 스냅샷에 담아요.`),
      ),
      h('p', { class: 'muted small', text: `이 스냅샷은 ${meta.generatedAt.slice(0, 16).replace('T', ' ')} UTC에 생성됐어요.` }),
    ),
  );

  main.appendChild(
    section(
      '1단계 · 월 예상 예산 계산',
      h('p', { class: 'muted small' }, '첫 화면의 「보호자 상황 입력 & 월 예상 비용 시뮬레이터」에서 장기요양등급(1~5등급·인지지원), 감경 유형(일반·40%·60%·의료급여), 이용 형태(시설 입소·재가 방문·주야간보호), 비급여(식대·상급침실)를 고르면 월 예상 예산이 바로 계산돼요.'),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '법정 본인부담금: 재가급여(방문요양·주야간보호 등)는 2026.1.1 기준 등급별 월 한도액의 15%, 시설급여(요양원 입소)는 노인요양시설 1일 급여비용 × 30일의 20%예요. 40% 감경은 재가 9%·시설 12%, 60% 감경은 재가 6%·시설 8%, 의료급여 수급자는 면제예요.' }),
        h('li', { text: '비급여: 식대(식사재료비)와 상급침실 이용료는 시설이 정하는 금액이라 법정 기준이 없어요. 기본값은 국민건강보험공단 장기요양기관 정보에 공개된 2026년 신고 금액의 중간값(식재료비 하루 10,500원, 상급침실 1인실 하루 6,667원)을 참고한 예시이고, 상담에서 확인한 금액으로 바꿀 수 있어요.' }),
        h('li', { text: '월 예상 예산 합계 = 법정 본인부담금 + 비급여 합산(하루 금액 × 30일)이에요. 가족 월 돌봄 예산을 입력하면 예상 예산과의 차이(여유·초과)를 바로 보여 줘요.' }),
        h('li', { text: '수치는 국민건강보험공단 노인장기요양보험 2026년 월 한도액·급여비용과 보건복지부 고시(2026.1.1 시행), 노인장기요양보험법 시행령 제15조의8을 따랐어요. 한도액을 다 쓰는 경우를 가정한 추정치이며, 요양병원은 건강보험이라 이 계산과 달라요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '2단계 · 돌봄 조건별 원문 근거와 인용 검증',
      h('p', { class: 'muted small' }, '지역을 고르면 그 지역 질문에 대한 같은 주 GenRank 응답 원문(response_text) 6곳과 언급 목록(entities), 인용 출처 URL(citations)을 분석해 상담 후보 시트를 만들어요.'),
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '돌봄 조건 칩(치매·인지장애, 뇌졸중·재활, 암·완화의료, 야간·응급 상주, 경관식·식사, 투석, 모유·수유 등)을 고르면 그 조건 키워드가 나온 응답만 골라요.' }),
        h('li', { text: '조건 응답에서 후보가 언급된 응답 수와 답변 내 위치, AI별 언급 차이, 후보 이름과 조건이 함께 나온 실제 문장을 인용하고, 그 응답에 함께 링크된 인용 출처 URL을 “출처 URL 확인 N개”로 표시해요. 출처 URL이 확인된 후보를 상담 후보 시트 앞에 둬요.' }),
        h('li', { text: '상담 후보 카드에는 같은 주 응답 6곳 중 몇 곳에서 언급됐는지, AI별 언급 차이, 4주 언급률·평균 언급 순서, 4주 추이, 지난주 대비 변동 주의점을 표시해요. 품질 순위가 아니에요.' }),
        h('li', { text: '“같은 주 응답 원문 검증” 카드에서는 화면의 근거 응답 수를 같은 주 응답 원문·언급 목록에서 다시 세어 후보마다 일치 ✓ 로 대조해요. 115개 지역 시트 전수 100% 일치를 자동 테스트로 검증해요.' }),
        h('li', { text: '“인용 출처 URL 확인” 카드에서는 이 지역 질문 응답이 링크한 사이트와 URL을 바로 열어 볼 수 있어요. 응답 원문에 남은 긴 줄표는 가운뎃점(·)으로 바꿔 보여 줘요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '3단계 · 전화 상담 기록지와 가족 공유·인쇄 시트',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: '상담 후보를 최대 3곳 담으면 후보별 전화 상담 기록지가 생겨요. 공실·대기 기간, 실제 확인된 월 비급여 비용(원), 면회·외출 규칙, 식사·경관식, 프로그램·재활, 상담 날짜·담당자를 적어요.' }),
        h('li', { text: '적어 둔 월 비급여 비용에 1단계 법정 본인부담금을 더한 월 예상 총액을 우리 가족 월 예산(없으면 1단계 시뮬레이션 예상 예산)과 비교해 “예산 적정(여유 N원)” 또는 “예산 초과(+N원)”를 자동 판정해요. 비용을 아직 모르면 “확인 전”으로 표시해요.' }),
        h('li', { text: '“가족 공유 요약문 복사”는 카톡 단체방에 붙여 넣을 수 있는 요약문을 클립보드에 넣어요. 복사가 막혀 있으면 미리보기를 열고 글을 선택해 Ctrl+C 할 수 있게 해요.' }),
        h('li', { text: '“인쇄·PDF 시트”는 방문·병원 제출용 인쇄 시트(예산 계산·조건별 원문 근거·상담 기록과 판정·체크리스트)만 깔끔하게 인쇄해요.' }),
        h('li', { text: '상담 후보·기록·체크리스트는 이 브라우저(localStorage)에만 남고 어디로도 전송되지 않아요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '지표 뜻 (우리 계산)',
      h(
        'dl',
        { class: 'glossary' },
        h('dt', { text: '근거 응답 수: 같은 주 응답 N곳 중 N곳' }),
        h('dd', { text: '이번 주 지역 질문에 대한 AI 패널 6개 서비스의 응답 중, 그 기관을 직접 언급한 응답의 수예요. 의료 품질 점수가 아니에요.' }),
        h('dt', { text: '4주 언급률' }),
        h('dd', { text: '최근 4주 동안 현재 AI 패널 6곳이 각각 이 질문에 답한 24번의 기회 중, 이 기관이 언급된 비율이에요(GenRank가 공개한 trials·mentions를 더해서 계산). 4주 창 안에 이미 은퇴한 AI 서비스가 측정된 주의 값은 현재 패널 기준으로 제외해요.' }),
        h('dt', { text: '4주 평균 언급 순서 / 이번 주 평균 언급 순서' }),
        h('dd', { text: '언급된 답변 안에서 이 기관이 몇 번째로 놓였는지의 평균이에요. 언급 순서는 기관의 품질이나 규모를 뜻하지 않아요.' }),
        h('dt', { text: '지난주 대비' }),
        h('dd', { text: '같은 질문의 지난주 응답(상위 10곳)과 비교해 언급한 AI 서비스 수가 얼마나 달라졌는지예요. 지난주 상위 10곳 밖이었던 기관은 비교할 수 없어 “지난주 비교 자료 없음”으로 표시해요.' }),
        h('dt', { text: 'AI가 인용한 출처' }),
        h('dd', { text: 'AI 응답이 링크한 사이트를 모은 것이에요. “응답 6곳 중 2곳 인용”은 6개 응답 중 2개가 그 사이트를 인용했다는 뜻이에요. 공식 평가 자료(건강보험심사평가원·국민건강보험공단 등)와 블로그·영상이 섞여 있어요.' }),
      ),
      h('p', { class: 'muted small', text: '원수치(trials, mentions, answers, 순위, 점수)는 GenRank.com이 공개한 값이고, 근거 응답 수·언급률·평균 언급 순서·변화량은 그 원수치로 계산한 우리 지표예요. GenRank.com의 공식 조사 결과로 표기하지 않아요.' }),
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
            h('p', { class: 'muted small', text: '같은 돌봄 계열이지만 GenRank 한국 인덱스에 지역별 질문이 아직 없는 업종이에요. 이 시트에서는 지역별 시트를 만들지 않아요.' }),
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
        h('li', { text: '그 지역이 다른 업종(예: 산후조리원·산후도우미)에서는 측정되고 있으면 그 지역 시트로 바로 가는 링크를 보여 줘요.' }),
        h('li', { text: '지역 시트 아래에도 가까운 지역 시트를 함께 보여 줘 다른 동네와 견줘 볼 수 있어요.' }),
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
        h('li', { text: '브라우저 저장소(localStorage) 값이 손상됐거나 형식이 다르면 기본 후보 3곳과 기본 예산 설정으로 복구해요. 사용자가 후보를 모두 뺀 상태는 새로고침해도 그대로 유지돼요.' }),
        h('li', { text: '클립보드 복사가 막혀 있으면 미리보기를 자동으로 열고 요약문을 범위 선택해 직접 복사할 수 있게 해요.' }),
        h('li', { text: '인쇄·PDF는 방문·병원 제출용 인쇄 시트와 체크리스트만 깔끔하게 인쇄돼요.' }),
      ),
    ),
  );

  main.appendChild(
    section(
      '꼭 알아 두세요',
      h(
        'ul',
        { class: 'about-list' },
        h('li', { text: 'AI 언급은 품질·의료 수준 평가가 아니에요. 언급 수가 많은 곳이 더 좋은 곳이라는 뜻이 아니에요.' }),
        h('li', { text: '광고가 아니에요. 특정 기관을 깎아내리려는 표현은 쓰지 않고, 응답 원문에 나온 사실만 보여줘요.' }),
        h('li', { text: '실제 선택은 방문·전화 상담·공식 정보(건강보험심사평가원, 국민건강보험공단 장기요양기관 찾기 등)로 확인하세요.' }),
        h('li', { text: '비급여 금액과 공실·대기 기간은 시설마다 달라요. 전화 상담에서 확인한 금액을 기록지에 적어 주세요.' }),
        h('li', { text: 'GenRank.com 공식 서비스가 아닌 공모전 출품작이에요. GenRank.com이 이 시트나 특정 기관을 보증하지 않아요.' }),
        h('li', { text: '저장한 예산 설정·상담 후보·기록·체크리스트는 이 브라우저(localStorage)에만 남고 어디로도 전송되지 않아요.' }),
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
        h('li', { text: '변환 로직 단위 테스트(node --test): 합의 수·4주 언급률·평균 언급 순서·주간 변화·인용 출처 집계·메타 생성·원문 응답 대조를 검증해요.' }),
        h('li', { text: '예산 계산 단위 테스트(node --test): 등급·감경·이용 형태별 법정 본인부담금, 비급여 합산, 가족 예산 대비 적정·초과 판정을 검증해요.' }),
        h('li', { text: '스냅샷 정합성 테스트: 115개 지역 시트 전부에서 화면 수치와 같은 주 원문 응답에서 다시 센 수가 100% 일치하는지 검증해요.' }),
        h('li', { text: 'Playwright E2E 테스트(데스크톱 + 모바일 375×812): 홈·예산 시뮬레이터·검색·미측정 지역 안내·지역 시트·돌봄 조건별 원문 근거와 인용 URL·후보 담기/빼기·전화 상담 기록지와 예산 판정·공유 요약문 복사(실패 폴백 포함)·인쇄 시트·느린 응답 스켈레톤/지연 배너·500 오류/오프라인 오류와 재시도·전국 인용 출처·방법론·없는 주소·콘솔 에러 0건·가로 넘침 0건을 확인해요.' }),
        h('li', { text: '테스트는 저장소의 scripts/tests에 있고 npm test / npm run test:e2e로 실행할 수 있어요.' }),
      ),
    ),
  );

  page.appendChild(main);
  page.appendChild(siteFooter(meta));
  root.replaceChildren(page);
}
