# 돌봄 선택 노트: 심사 기준별 대응 요약

- 배포 주소: https://dolbom-choice-note.pages.dev/
- 데이터: GenRank.com API v2 (한국 인덱스) · 측정 주 2026-12-20 · 방법론 v7.2 · 115개 지역 노트
- 실행: `npm install && npm run build && npm run preview` (정적 스냅샷만 읽음, API 키 불필요)
- 검증: `npm test` (단위 테스트 14개) · `npm run test:e2e` (Playwright E2E 43개, 데스크톱 1440×900 + 모바일 375×812 + 지연·오류 모킹 5개)

## 1. 문제와 사용자 (15점)

- 첫 화면 최상단 히어로에 대상을 먼저 적는다: `부모님 요양·출산 돌봄을 처음 알아보는 40~50대 보호자를 위한 상담 전 비교 노트` (`src/views/home.ts` `hero-target`)
- 이어서 상황을 적는다: `광고·지인 소개에 의존하지 않고, 전화 상담 전에 후보 3곳과 물어볼 질문을 추립니다` (`src/views/home.ts` `hero-lede`)
- README 첫 문단에 같은 사용자·상황이 한 문장으로 있다.
- 확인: E2E `홈: 첫 화면 히어로에 대상·상황 안내` (375×812에서도 첫 화면 안에 보이는지 검사)

## 2. 독창성 (25점)

순위표·체크리스트에서 그치지 않고, 보호자의 실제 상담 전 질문에 답하는 세 가지 쓰임을 더했다.

1. **장기요양등급별 예상 본인부담금 간이 계산기** (`src/ltcRates.ts`, `src/views/ltcCard.ts`)
   - 등급(1~5등급·인지지원) × 이용 유형(시설 입소 20%, 재가 방문 15%) × 감경(일반·40%·60%·의료급여 면제)
   - 2026.1.1 기준 국민건강보험공단 월 한도액·노인요양시설 1일 급여비용과 보건복지부 고시(2026.1.1 시행)·시행령 제15조의8을 따른다.
   - 비급여(식대·상급침실·이·미용·간병비)와 한도 초과분은 전액 본인부담, 요양병원은 건강보험이라고 화면에 안내한다.
   - 계산 결과가 노트 복사·인쇄 요약문에 함께 들어간다 (`src/content.ts` `buildNoteText`, `src/views/region.ts` `.print-ltc`).
2. **우리 상황으로 원문 근거 찾기** (`src/needs.ts`, `src/views/needsCard.ts`)
   - 보호자의 상황(치매·인지장애, 뇌졸중·재활, 암·완화의료, 야간·응급 상주, 모유·수유 등 업종별 칩)을 고르면
     같은 주 AI 응답 원문(`responses[].text`)에서 그 상황 키워드가 나온 답변만 골라
     상위 후보별 "상황 응답 N곳 중 M곳 함께 언급 · 최고 순위"와 후보 이름이 들어간 실제 문장을 인용한다.
   - 고른 상황과 근거 요약이 노트 복사에 함께 들어간다.
3. **후보 구분 뱃지 + 1:1 비교 카드** (`src/badges.ts`, `src/views/badge.ts`, `src/views/compareCard.ts`)
   - 뱃지: AI 6곳 연속 언급(2주 이상), 6곳 모두 언급, 신규 진입, 단독 언급
   - 담은 후보 2~3곳을 언급 AI 수·AI별 순위·4주 언급률·4주 평균 순위·이번 주 평균/최고 순위·지난주 대비·4주 추이로 나란히 비교하고 항목별 앞선 값을 표시한다.

## 3. 데이터 활용 (20점)

- 모든 화면 숫자는 `public/data`의 주간 스냅샷 JSON에서만 렌더링한다 (하드코딩 수치 없음).
- 스냅샷은 `scripts/snapshot.mjs`가 `GET /regions`, `GET /categories/{key}/questions`, `GET /questions/{slug}/results`(responses[].response_text·entities·citations, cells_4w), `GET /questions/{slug}/history`, `GET /categories/{key}/rankings`·`/history`·`/citations`, `GET /models`로 만든다.
- **같은 주 AI 원문 응답 대조** (`src/views/rawCard.ts`): 지역 노트마다 같은 측정 주(2026-12-20) `results` 응답 6곳의 원문·언급 기관 목록·인용 출처 URL을 스냅샷에 담고, 화면의 합의 수·AI별 순위를 원문 응답에서 다시 센 수와 후보마다 대조해 `일치 ✓`로 표시한다.
- 화면 상단 측정 주·방법론, 모든 화면 하단 `출처: GenRank.com` (`src/views/common.ts` `siteFooter`, `src/views/home.ts` `source-chip`).
- 자동 검증: `scripts/tests/snapshot-consistency.test.mjs`가 115개 지역 노트 전수에서
  (1) 응답 6곳이 모두 같은 측정 주인지, (2) 후보별 화면 합의 수 = 원문 응답에서 다시 센 수인지,
  (3) AI별 순위 = 원문 언급 중 최소 순위인지, (4) 요약·상위 3곳·홈 대표 후보가 일치하는지 확인한다.

## 4. 완성도 (20점)

- **느린 응답**: 스켈레톤 자리 표시 (`src/views/common.ts` `loadingView`), 0.7초 초과 시 지연 안내 배너 (`src/main.ts` `SLOW_RESPONSE_NOTICE_MS`), 12초 타임아웃 (`src/data.ts` `FETCH_TIMEOUT_MS`).
- **오류 화면과 재시도**: 서버 오류(HTTP 500 등)·오프라인(`navigator.onLine = false`)·응답 시간 초과/네트워크 끊김(HTTP 0)을 구분해 안내하고 `다시 시도` 버튼으로 재요청한다 (`src/main.ts` `describeError`, `src/views/common.ts` `errorView`).
- **모바일 375×812 전체 흐름**: 검색 → 노트 열기 → 담기/빼기 → 메모 → 체크 → 장기요양 계산 → 상황별 원문 근거 → 원문 응답 대조 → 미리보기 → 복사 (E2E `모바일 전체 흐름` 단계).
- **모킹 E2E**: `page.route`로 3초 지연(스켈레톤·지연 배너), 2초 지연(지역 노트), HTTP 500, 오프라인, 연결 거부를 재현하고 오류 화면·다시 시도 복구까지 통과한다.
- 그 밖에 localStorage 손상 복구, 복사 실패 폴백, 인쇄 모드, 접근성(건너뛰기 링크·포커스 복원·이름 없는 버튼 0개), 미측정 지역(양천구) 안내를 E2E로 검증한다.

## 5. 직접 확인할 화면

1. 홈: 히어로 대상·상황 문구, 업종 탭, 지역 검색
2. `/#/r/services-care-senior/seoul-gangnam`: AI 6곳 합의 카드와 뱃지 → 상담 전 비교 후보 3곳 → 후보 1:1 비교 카드 → 장기요양 본인부담금 간이 계산기 → 우리 상황으로 원문 근거 찾기 → 같은 주 AI 원문 응답 대조
3. 홈에서 `양천구` 검색: 미측정 안내와 가까운 지역·다른 업종 연결
4. `/#/about`: 방법론·지표 뜻·검증·오류 처리 안내
