# 돌봄 선택 노트 — 우리 지역 요양·돌봄, AI 6곳이 같은 곳을 말하나

부모님의 요양원·요양병원·방문요양·산후조리원을 처음 알아보는 40~50대 자녀가, 광고나 지인 소개 대신 AI 6곳이 우리 지역에서 얼마나 겹쳐 추천하는지 확인해 상담 전 비교 후보 3곳과 물어볼 질문을 정리할 때 여는 노트입니다.

- **배포 주소**: https://dolbom-choice-note.pages.dev/ (Cloudflare Pages)
- **GitHub**: https://github.com/dawith-ai/dolbom-choice-note (MIT)
- **데이터 출처**: GenRank.com API v2 (한국 인덱스) · 측정 주 `2026-12-20` · 방법론 v7.2
- **업종**: 요양원·요양병원(52개 지역) · 방문요양·간병(11개 지역) · 산후조리원·산후도우미(52개 지역)

## 왜 이 노트인가

**지금은 이렇게 합니다.** 지인 소개·블로그 광고·네이버 검색 상단 광고에 기대거나, AI에게 물어봐도 한 서비스의 답만 보고 “AI마다 다른 말을 한다”는 걸 모릅니다. 광고성 블로그가 AI 답변에 자주 인용되는데, 그걸 한눈에 구분하기도 어렵습니다.

**이 노트로는 이렇게 달라집니다.**

1. 지역과 업종을 고르면, 이번 주 GenRank 한국 인덱스에서 **AI 6곳이 그 지역 질문에 실제로 언급한 기관**과 **몇 곳이 같은 곳을 말했는지(합의 수)** 를 카드로 보여줍니다.
2. 상위 후보를 **상담 전 비교 후보 3곳**에 담으면, 언급 수·언급한 AI 목록·4주 언급률·4주 평균 순위·직접 적은 확인 메모와 “전화 상담 전에 물어볼 것” 체크리스트를 한 장 노트로 **복사·인쇄(PDF)** 할 수 있습니다.
3. **지난주 대비 변화**(오른 곳·내려간 곳·상위 10곳 새 진입)와 **AI가 인용한 출처**(블로그·영상·공공기관 비중)를 함께 봐서, “왜 이 기관이 나왔는지”를 확인합니다.
4. **지역 질문이 없는 곳**(예: 요양원·요양병원의 양천구)을 검색하면 막다른 화면 대신 “아직 없다”고 알리고, **가까운 측정 지역**(서울 자치구 인접 관계: 영등포구 → 광명시·마포구 → 서초구·은평구 …)과 **그 지역이 측정된 다른 업종**(산후조리원·산후도우미 양천구) 노트로 이어 줍니다.
5. 이번 주를 지나면 매주 월요일 09:00(KST) 새 측정 주 스냅샷으로 갱신되어 **다시 열 이유**(새로 오른 곳·인용 변화)가 생깁니다.

## 화면

| 화면 | 주소 | 내용 |
|---|---|---|
| 홈 | `#/` | 한 줄 설명, 업종 탭(키보드 ←/→), 지역 검색(띄어쓰기·별칭·Escape 초기화), 지역별 1위 후보와 합의 수, 측정되지 않은 지역 안내, 이번 주 가장 많이 오른 후보, 전국 흐름 입구 |
| 지역 노트 | `#/r/{업종}/{지역}` | 질문 원문과 수요 점수 → **AI 6곳 합의 카드**(상위 3곳: 합의 수, AI별 순위, 4주 언급률·평균 순위, 4주 추이) → 상담 전 비교 후보 3곳 노트(메모·복사·인쇄) → 이번 주 변화 → 나머지 후보 → AI가 인용한 출처 → 전화 상담 전 체크리스트 → 가까운 지역 노트 |
| 전국 흐름 | `#/c/{업종}` | 전국 순위와 4주 순위 변화, 이번 주 인용 출처와 AI별 분포·지난주 대비 변화, 전국 질문과 검색 수요 |
| 방법론 | `#/about` | 데이터 출처·갱신, 우리 계산 지표, AI 패널과 가중치, 지역 범위와 미측정 지역 안내, 오류 처리, 한계와 고지, AI 도구 사용 범위, 검증 |

주소는 해시 라우트(`/#/r/…`)와 경로형 딥링크(`/r/…`)를 모두 지원해 새로고침·공유 링크가 같은 화면을 엽니다(Cloudflare Pages `_redirects`로 SPA 폴백). 모든 화면 하단에 `출처: GenRank.com` · 측정 주 · 방법론 버전을 표시하며, 화면의 숫자는 모두 `public/data`의 주간 스냅샷 JSON에서만 렌더링합니다 — 하드코딩한 수치가 없습니다.

## 쓰는 GenRank 데이터 (4축)

| 축 | 엔드포인트 | 화면 요소 |
|---|---|---|
| 지역 | `GET /regions`, `GET /categories/{key}/questions?region_id=` | 지역 목록·지역 질문 slug·공개 게이트·질문 수요 점수·검색 신호 |
| AI 서비스별 차이 | `GET /questions/{slug}/results?region_id=` (모델별 `responses[].entities`, `cells_4w`), `GET /models?scope=regional` | AI 6곳별 언급 여부·순위, 합의 수(우리 계산), 4주 언급률·평균 순위 |
| 순위·언급 변화 | `GET /questions/{slug}/history?region_id=&weeks=4`, `GET /categories/{key}/rankings`, `/history` | 지난주 대비 오른 곳·내려간 곳·새 진입, 전국 순위 변동, 4주 추이 |
| 인용 출처 | `GET /categories/{key}/citations`(이번 주·지난주), `/questions/{slug}/results`의 `citations` | 지역 질문에서 인용된 사이트, 업종 전국 인용 출처·유형·AI별 분포·지난주 대비 변화 |

### 우리 계산 지표 (GenRank 공식 수치 아님)

원수치(trials, mentions, answers, rank, score)는 GenRank.com이 공개한 값이고, 아래는 그 원수치로 계산해 화면에 “우리 계산”으로 표시한 지표입니다.

- **합의 수(이번 주 N곳)**: 이번 주 지역 질문에 대한 AI 패널 6개 서비스의 응답 중 그 기관을 직접 언급한 서비스 수. 6곳이면 ‘만장일치’.
- **4주 언급률**: 최근 4주 × AI 6곳 = 24번의 기회 중 언급된 비율 (`mentions` 합 / `trials` 합). 4주 창 안에 이미 은퇴한 AI 서비스가 측정된 주가 있으면 현재 패널 6곳 기준으로 계산에서 제외합니다.
- **4주 평균 순위**: 언급된 답변에서의 순위 평균 (모델별 `mean_rank × mentions` 가중 평균).
- **지난주 대비**: 같은 질문의 지난주 `history`(상위 10곳)와 비교한 언급 AI 서비스 수 차이. 지난주 상위 10곳 밖은 비교하지 않고 ‘상위 10곳 밖’으로 표시.
- **인용 출처 집계**: `responses[].citations`를 도메인별로 묶어 “답변 6곳 중 N곳 인용”으로 표시.

GenRank.com의 카테고리 `rankings`·`history`·`matrix`는 전국 전용이라 지역에는 쓰지 않았고, 지역 결과는 질문별 `results`·`history`에서만 계산했습니다. 순위·점수를 “GenRank.com의 조사 결과”처럼 바꿔 부르지 않습니다.

## 빠르게 내려받아 재현하기

```bash
npm install && npm run build   # tsc --noEmit && vite build → dist/
npm run preview                # http://localhost:4173 — 커밋된 스냅샷을 그대로 읽음 (API 키 불필요)
npm run dev                    # http://localhost:5173 (개발 모드)

npm test                       # 변환 로직 단위 테스트 (node --test, 5개)
npm run test:e2e               # Playwright E2E 31개 (데스크톱 1440×900 + 모바일 375×812)
                               # 브라우저가 없으면: npx playwright install chromium (또는 CHROME_BIN 지정)
```

- 정적 배포에는 환경변수가 필요 없습니다. `npm run build` 산출물 `dist/`를 Cloudflare Pages에 그대로 올립니다.
- 배포본·라이브 주소를 그대로 검증하려면 `E2E_BASE_URL=https://dolbom-choice-note.pages.dev/ npm run test:e2e`, 스크린샷 저장은 `E2E_SHOTS_DIR=../genrank-dolbom/evidence npm run test:e2e`.
- GitHub Actions 주간 수집(`.github/workflows/snapshot.yml`)에는 저장소 Secret `GENRANK_API_KEY`가 필요합니다.

### 스냅샷 구조

```
public/data/
  meta.json                              홈·지역 선택용 인덱스 (업종·지역 115개·이번 주 상승 후보·패널 가중치·지표 버전)
  categories/{key}.json                  전국: 질문·순위(상위 30)·4주 history·인용 출처·지난주 대비 변화
  regions/{key}/{region-slug}.json       지역 노트 115개: 질문·후보(합의 수·AI별 통계·4주 추이)·변화·인용 출처
scripts/
  snapshot.mjs                           GenRank API v2 → public/data 스냅샷 (주 1회 GitHub Actions)
  lib/genrank.mjs                        API 클라이언트 (레이트리밋 간격·429/503 재시도·ETag 캐시)
  lib/transform.mjs                      순수 변환 함수 (지표 계산·정렬·스냅샷 구성)
  lib/config.mjs                         업종·지역 설정
  tests/transform.test.mjs               node:test 단위 테스트
  tests/e2e.mjs                          Playwright E2E (데스크톱 + 모바일 375px)
src/
  main.ts                                해시 라우터 + 경로형 딥링크 변환·문서 제목·포커스 관리
  data.ts                                정적 스냅샷 JSON 로더 (API 호출·키 없음, DataError)
  regionGuide.ts                         미측정 지역 안내 (서울 25개 구 인접 관계·다른 업종 연결)
  content.ts                             체크리스트·노트 문구·localStorage 안전 로드·복사 폴백
  views/                                 home · region · category · about · guide · common
  ui.ts                                  DOM·포맷 helpers
  styles.css                             모바일 우선 스타일 + 인쇄(@media print) 스타일
public/_redirects                        Cloudflare Pages SPA 폴백 (경로형 딥링크)
```

### 스냅샷 수집 (한도 안에서)

- 한 번의 주간 수집: 약 **370회 호출** (지역 질문 115개 × 질문 목록/결과/history 3회 + 업종 전국 데이터 + 메타). 공모전 개발 트랙 한도(분당 30 · 일 1,000 · 월 10,000) 안에서, 요청 간격 약 2.1초(≈28회/분)로 보냅니다.
- **일요일(KST)에는 실행하지 않습니다.** 일요일은 주간 측정일이라 한도가 기본값(10/분·100/일)으로 내려가기 때문에, 워크플로 cron을 월요일 09:00 KST(`0 0 * * 1` UTC)로 두었고 스크립트도 일요일이면 스스로 중단합니다.
- 429/503은 `Retry-After`를 지켜 최대 5회 재시도하고, 응답 ETag를 캐시해 `If-None-Match`로 304를 받으면 본문을 재사용합니다.
- 수집 전 `/runs`로 이번 주 run이 완료됐는지 확인합니다.
- 브라우저는 API를 직접 호출하지 않습니다(CORS 없음·키 노출 방지). **API 키는 저장소·화면·스냅샷·빌드 산출물 어디에도 없습니다.** 키는 GitHub Actions Secret 또는 로컬 `GENRANK_API_KEY` 환경변수로만 수집 스크립트에 들어갑니다.

## 완성도·오류 처리

- **없는 주소**: 없는 지역·업종·라우트는 네트워크 요청 없이 안내 화면과 돌아가기 버튼을 보여 줍니다(콘솔 404 없음).
- **미측정 지역**: 검색 또는 딥링크(`#/r/services-care-senior/seoul-yangcheon`)로 들어오면 가까운 측정 지역 칩과 그 지역이 측정된 다른 업종 노트 링크를 보여 줍니다. 서울 자치구는 경계 인접(1-hop) → 2-hop → 서울 → 전국 순으로 정렬하고, 그 밖의 지역은 같은 시·도 우선으로 안내합니다.
- **저장 상태**: 후보 3곳·메모·체크리스트는 이 브라우저의 `localStorage`에만 저장합니다. 저장값이 깨졌거나 형식이 다르면 기본 후보 3곳으로 복구하고, 사용자가 후보를 모두 뺀 상태(빈 배열)는 새로고침해도 유지합니다.
- **복사 실패 폴백**: `navigator.clipboard`가 막혀 있으면 textarea 복사를 시도하고, 그것도 실패하면 미리보기를 자동으로 열어 노트 글을 범위 선택해 Ctrl+C로 복사할 수 있게 합니다.
- **인쇄·PDF**: `@media print`에서 상담 전 노트(지역·질문·측정 주·출처 헤더, 후보 3곳과 메모)와 체크리스트·질문 예시만 인쇄합니다.
- **접근성**: 건너뛰기 링크, `:focus-visible` 윤곽선, 업종 탭 로빙 포커스(←/→/Home/End), 다시 그린 뒤에도 누른 버튼·체크박스·담기 버튼으로 포커스 복원, `aria-pressed`·`aria-live`·`role=status`, 의미 있는 `aria-label`.
- **레이아웃**: 모바일 375×812에서 모든 화면 가로 넘침 0, 데스크톱 1440×900까지 확인(Playwright E2E).

## AI 도구 사용 범위

코드 작성·디벨롭·디버깅·테스트 보조·문서 정리에 Anthropic Claude 기반 AI 코딩 도구를 사용했습니다. 데이터 수집·가공은 GenRank.com 공식 API v2의 응답만 사용하며, 화면의 수치를 임의로 만들거나 바꾸지 않습니다.

## 출처·라이선스·한계

- GenRank.com Data는 GenRank.com 이용약관 제3조에 따라 출처를 표기해 이용했습니다. 출처 표기: `출처: GenRank.com` / `Source: GenRank.com`. 인덱스 전체를 재배포하지 않고 돌봄 업종의 선택한 결과(상위 항목)만 보여줍니다.
- AI 추천은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 특정 기관을 깎아내리는 표현은 쓰지 않고 언급된 사실만 보여줍니다. 실제 선택은 방문·전화 상담·공식 정보(건강보험심사평가원, 국민건강보험공단 장기요양기관 찾기 등)로 확인하세요.
- 지역별 언급 결과·합의 수·4주 지표는 질문 응답에서 계산한 우리 지표이며 GenRank.com의 공식 지역 순위가 아닙니다.
- GenRank.com 공식 서비스가 아닌 공모전 출품작입니다. GenRank.com이 이 노트나 특정 기관을 보증하지 않습니다.
- 저장한 후보·메모·체크리스트는 브라우저 밖으로 전송되지 않으며 개인정보를 수집하지 않습니다.
- 코드 라이선스: MIT (`LICENSE`).
