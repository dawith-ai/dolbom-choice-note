#!/usr/bin/env node
// Playwright E2E tests for 돌봄 준비 시트 · 데스크톱(1440×900)와 모바일(375×812).
//
// 실행:
//   npm run build && npm run test:e2e
//   E2E_BASE_URL=https://dolbom-choice-note.pages.dev/ npm run test:e2e   # 배포본 검증
//   E2E_SHOTS_DIR=../genrank-dolbom/evidence npm run test:e2e             # 스크린샷 저장
//
// 브라우저: CHROME_BIN 또는 Playwright 설치본(~/.cache/ms-playwright)을 자동으로 찾는다.

import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const SHOT_DIR = process.env.E2E_SHOTS_DIR ? path.resolve(process.cwd(), process.env.E2E_SHOTS_DIR) : '';
const STAMP = `${new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '')}`;

const meta = JSON.parse(readFileSync(path.join(ROOT, 'public/data/meta.json'), 'utf8'));
const gangnamNote = JSON.parse(readFileSync(path.join(ROOT, 'public/data/regions/services-care-senior/seoul-gangnam.json'), 'utf8'));
const nationalSnap = JSON.parse(readFileSync(path.join(ROOT, 'public/data/categories/services-care-senior.json'), 'utf8'));
const catByKey = (key) => meta.categories.find((c) => c.key === key);
const bankNote = gangnamNote;
const bankTop = bankNote.topCandidates.map((id) => bankNote.candidates.find((c) => c.id === id));

const PLAN_KEY = 'dolbom-plan:v1';
const DEFAULT_PLAN = {
  grade: '3',
  careType: 'facility',
  reduction: 'none',
  meal: true,
  mealDaily: 10500,
  premiumRoom: false,
  premiumRoomDaily: 6667,
  budget: null,
};

function findChromium() {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  try {
    const p = chromium.executablePath();
    if (p && existsSync(p)) return p;
  } catch {
    /* Playwright 빌드가 설치되어 있지 않은 경우 아래에서 찾는다 */
  }
  const cacheRoot = path.join(os.homedir(), '.cache', 'ms-playwright');
  const candidates = [];
  if (existsSync(cacheRoot)) {
    for (const dir of readdirSync(cacheRoot)) {
      const version = Number((dir.match(/(\d+)$/) || [])[1] || 0);
      const shell = path.join(cacheRoot, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      const chrome = path.join(cacheRoot, dir, 'chrome-linux64', 'chrome');
      if (existsSync(shell)) candidates.push({ version, shell: 1, dir, file: shell });
      if (existsSync(chrome)) candidates.push({ version, shell: 0, dir, file: chrome });
    }
  }
  candidates.sort((a, b) => b.version - a.version || b.shell - a.shell || b.dir.localeCompare(a.dir));
  if (candidates.length) return candidates[0].file;
  throw new Error('Chromium을 찾지 못했어요. `npx playwright install chromium`을 실행하거나 CHROME_BIN을 지정해 주세요.');
}

function launchEnv() {
  const extraLibs = [
    '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu',
    '/workspace/.chrome-sz2/lib',
    '/workspace/deblibs/root/usr/lib/x86_64-linux-gnu',
    '/workspace/dashwork/libs/usr/lib/x86_64-linux-gnu',
    '/workspace/wh-libs/root/usr/lib/x86_64-linux-gnu',
  ].filter((d) => existsSync(d));
  if (!extraLibs.length) return process.env;
  return {
    ...process.env,
    LD_LIBRARY_PATH: [...extraLibs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'),
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startPreview() {
  if (process.env.E2E_BASE_URL) {
    return { base: `${process.env.E2E_BASE_URL.replace(/\/+$/, '')}/`, close: async () => {} };
  }
  if (!existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html이 없어요. 먼저 `npm run build`를 실행해 주세요.');
  }
  const { preview } = await import('vite');
  const port = await freePort();
  const server = await preview({
    root: ROOT,
    preview: { port, strictPort: true, host: '127.0.0.1' },
    logLevel: 'silent',
  });
  return { base: `http://127.0.0.1:${port}/`, close: async () => server.close() };
}

const results = [];
let currentSuite = '';

function suite(name) {
  currentSuite = name;
  console.log(`\n▶ ${name}`);
}

async function step(name, fn) {
  try {
    await fn();
    results.push({ suite: currentSuite, name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push({ suite: currentSuite, name, ok: false, error });
    console.log(`  ✗ ${name}`);
    console.log(`      ${String(error?.message ?? error).split('\n').slice(0, 4).join('\n      ')}`);
  }
}

function watch(page, bucket) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') bucket.push(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => bucket.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    // 화면 이동으로 진행 중인 요청이 취소되는 것은 서비스 오류가 아니다.
    const reason = req.failure()?.errorText ?? 'unknown';
    if (reason === 'net::ERR_ABORTED') return;
    bucket.push(`requestfailed: ${req.url()} (${reason})`);
  });
}

async function noOverflow(page, label) {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    bw: document.body.scrollWidth,
    cw: document.documentElement.clientWidth,
    iw: window.innerWidth,
  }));
  assert.ok(
    m.sw <= m.iw && m.bw <= m.iw,
    `${label}: 가로 넘침 (document ${m.sw}px, body ${m.bw}px, viewport ${m.iw}px)`,
  );
}

async function go(page, base, route) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
}

async function activeInfo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    return {
      tag: el.tagName,
      id: el.id || null,
      key: el.dataset ? el.dataset.focusKey || null : null,
      text: (el.textContent || '').trim().slice(0, 40),
    };
  });
}

function shotPath(name) {
  if (!SHOT_DIR) return '';
  mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, `${name}-${STAMP}.png`);
}

async function capture(page, name, fullPage = false) {
  const file = shotPath(name);
  if (!file) return '';
  await page.screenshot({ path: file, fullPage });
  return file;
}

async function setPlan(page, plan) {
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [PLAN_KEY, { ...DEFAULT_PLAN, ...plan }]);
}

async function clearNoteStorage(page) {
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('dolbom-choice-note:')) localStorage.removeItem(key);
    }
  });
}

const TOAST_COPY_OK = '가족 공유 요약문을 복사했어요';
const TOAST_COPY_FAIL = '복사에 실패했어요';
const SHEET_NOUN = '요양 상담 준비 시트';

async function runDesktop(browser, base) {
  const bucket = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const origin = new URL(base).origin;
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin }).catch(() => {});
  const page = await context.newPage();
  watch(page, bucket);

  suite('데스크톱 1440×900');

  await step('홈: 새 제목·히어로·측정 주·출처·업종 탭·지역 수 (AI 합의·순위표 간판 없음)', async () => {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.hero-title');
    assert.match(await page.title(), /부모님 요양 준비 시트/);
    const title = await page.textContent('.hero-title');
    assert.ok(title.includes('부모님 요양 준비 시트') && title.includes('장기요양 비용 계산부터 입소 상담 기록까지'), `히어로 제목: ${title}`);
    assert.equal((await page.textContent('.week-chip')).trim(), `측정 주 ${meta.weekStart}`);
    assert.equal((await page.textContent('.source-chip')).trim(), '출처: GenRank.com');
    assert.equal(await page.locator('.tab').count(), meta.categories.length);
    assert.equal(await page.locator('.tab').first().getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    const footer = await page.textContent('.source-line');
    assert.ok(footer.includes('출처: GenRank.com') && footer.includes(`측정 주 ${meta.weekStart}`), '푸터 출처·측정 주');
    const body = await page.textContent('body');
    for (const banned of ['AI 6곳이 같은 곳을 말하나', '합의 카드', '순위표', 'AI 합의']) {
      assert.equal(body.includes(banned), false, `홈에 남은 옛 간판 문구: ${banned}`);
    }
    assert.ok((await page.textContent('.brand-name')).trim() === '돌봄 준비 시트', '브랜드 이름');
    await noOverflow(page, '홈');
    await capture(page, 'home');
  });

  await step('홈: 첫 화면 히어로에 대상·상황 안내 (접지 않고 보임)', async () => {
    await page.waitForSelector('.hero-title');
    const target = (await page.textContent('.hero-target')).trim();
    assert.ok(target.includes('40~50대') && target.includes('보호자') && target.includes('준비 시트'), `히어로 대상 문구: ${target}`);
    const lede = (await page.textContent('.hero-lede')).trim();
    assert.ok(lede.includes('장기요양') && lede.includes('월 예상 예산') && lede.includes('상담 기록'), `히어로 상황 문구: ${lede}`);
    const box = await page.locator('.hero-target').boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height < 900, `히어로 대상 문구가 첫 화면 안에 있어야 함 (y=${box?.y})`);
    const titleBox = await page.locator('.hero-title').boundingBox();
    assert.ok(titleBox && titleBox.y < 900, '제목도 첫 화면 안');
    assert.ok(box.y < titleBox.y, '대상 문구가 제목 위에 있어야 함');
  });

  await step('홈: 히어로 바로 아래 1단계 월 예상 비용 시뮬레이터 (등급·감경·이용 형태·비급여·예산 즉시 계산)', async () => {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForSelector('.plan-card');
    // 히어로 다음 첫 본문 카드가 시뮬레이터여야 한다
    const firstCard = await page.evaluate(() => document.querySelector('main.home-main > section.card')?.id);
    assert.equal(firstCard, 'plan');
    const planBox = await page.locator('.plan-card').boundingBox();
    assert.ok(planBox && planBox.y < 900, `시뮬레이터가 첫 화면에 보여야 함 (y=${planBox?.y})`);
    assert.ok((await page.textContent('.plan-card h2')).includes('보호자 상황 입력 & 월 예상 비용 시뮬레이터'));

    const total = async () => (await page.locator('.plan-amount').getAttribute('data-plan-total')).trim();
    const waitTotal = (v) => page.waitForFunction((t) => document.querySelector('.plan-amount')?.getAttribute('data-plan-total') === t, String(v));

    // 기본: 3등급 시설 입소 일반(20%) 81,540×30×20% = 489,240 + 식대 10,500×30 = 315,000 → 804,240
    assert.equal(await total(), '804240');
    assert.equal(await page.locator('.plan-copay').getAttribute('data-plan-copay'), '489240');
    assert.equal(await page.locator('.plan-noncovered').getAttribute('data-plan-noncovered'), '315000');
    assert.match(await page.textContent('.plan-amount'), /804,240원/);
    assert.match(await page.textContent('.plan-row-copay'), /시설급여 30일 급여비용 2,446,200원 × 본인부담 20%/);
    assert.match(await page.textContent('.plan-notes'), /노인요양시설 1일 급여비용 81,540원 × 30일/);

    // 1등급 시설 → 93,070×30×20% = 558,420 + 315,000 = 873,420
    await page.selectOption('#ltc-grade', '1');
    await waitTotal(873420);
    // 1등급 재가 방문 → 2,512,900×15% = 376,935 + 315,000 = 691,935
    await page.selectOption('#ltc-type', 'home');
    await waitTotal(691935);
    assert.match(await page.textContent('.plan-row-copay'), /본인부담 15%/);
    // 60% 감경 → 2,512,900×6% = 150,774 + 315,000 = 465,774
    await page.selectOption('#ltc-reduction', '60');
    await waitTotal(465774);
    // 주야간보호도 재가급여 15%: 1등급 일반 376,935 + 315,000
    await page.selectOption('#ltc-reduction', 'none');
    await page.selectOption('#ltc-type', 'daycare');
    await waitTotal(691935);
    assert.match(await page.textContent('.plan-notes'), /주야간보호는 재가급여/);
    // 인지지원등급 + 시설 → 대상 아님
    await page.selectOption('#ltc-grade', 'cognition');
    await page.selectOption('#ltc-type', 'facility');
    await page.waitForSelector('.plan-result.invalid');
    assert.match(await page.textContent('.plan-warning'), /인지지원등급은 시설급여 대상이 아니에요/);

    // 3등급 시설로 되돌리고 비급여·예산 조작
    await page.selectOption('#ltc-grade', '3');
    await page.selectOption('#ltc-type', 'facility');
    await waitTotal(804240);
    await page.fill('#plan-meal-daily', '8000');
    await waitTotal(240000 + 489240);
    assert.equal(await page.locator('.plan-noncovered').getAttribute('data-plan-noncovered'), '240000');
    await page.uncheck('#plan-meal');
    await waitTotal(489240);
    assert.equal(await page.locator('#plan-meal-daily').isDisabled(), true, '식대 미선택 시 하루 금액 비활성');
    await page.check('#plan-room');
    await waitTotal(489240 + 6667 * 30);
    assert.match(await page.textContent('.plan-row-noncovered'), /상급침실 이용료/);
    // 예산 900,000 → 여유 / 500,000 → 초과
    await page.fill('#plan-budget', '900000');
    await page.waitForSelector('.plan-budget-line.fit');
    assert.match(await page.textContent('.plan-budget-line'), /900,000원 대비 여유/);
    await page.fill('#plan-budget', '500000');
    await page.waitForSelector('.plan-budget-line.over');
    assert.match(await page.textContent('.plan-budget-line'), /초과/);
    // 새로고침해도 유지
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.plan-card');
    assert.equal(await page.locator('#ltc-grade').inputValue(), '3');
    assert.equal(await page.locator('#ltc-type').inputValue(), 'facility');
    assert.equal(await page.locator('#plan-budget').inputValue(), '500000');
    assert.equal(await page.locator('.plan-amount').getAttribute('data-plan-total'), String(489240 + 6667 * 30));
    await noOverflow(page, '홈 시뮬레이터');
    await capture(page, 'home-plan');
    // 다음 시험을 위해 기본값으로 되돌린다
    await page.evaluate(() => localStorage.removeItem('dolbom-plan:v1'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.plan-card');
  });

  await step('홈 검색: 측정 지역 필터·띄어쓰기·동 이름(일산→고양시)', async () => {
    await page.fill('.search-input', '강남');
    await page.waitForSelector('.region-chip');
    assert.equal(await page.locator('.region-chip').count(), 1);
    assert.equal((await page.textContent('.region-chip-name')).trim(), '강남구');
    assert.match(await page.textContent('.search-count'), /1개 지역/);
    assert.match(await page.textContent('.region-chip-sub'), /근거 응답 6\/6/);

    await page.fill('.search-input', '성남 분당');
    assert.equal(await page.locator('.region-chip').count(), 1);
    assert.match(await page.textContent('.region-chip-name'), /성남시 분당구/);

    await page.fill('.search-input', '일산');
    assert.equal(await page.locator('.region-chip').count(), 1);
    assert.equal((await page.textContent('.region-chip-name')).trim(), '고양시');

    await page.fill('.search-input', '   ');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    assert.match(await page.textContent('.search-count'), /전체/);

    await page.click('.search-clear');
    assert.equal(await page.inputValue('.search-input'), '');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);

    await page.fill('.search-input', '강남');
    await page.locator('.search-input').press('Escape');
    assert.equal(await page.inputValue('.search-input'), '');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
  });

  await step('홈 검색: 미측정 지역(양천구) → 가까운 측정 지역·다른 업종 안내', async () => {
    await page.fill('.search-input', '양천');
    await page.waitForSelector('.guide-panel');
    const title = await page.textContent('.guide-title');
    assert.ok(title.includes('양천구') && title.includes('아직 없어요'), `안내 제목: ${title}`);
    const other = page.locator('.guide-other-link');
    assert.equal(await other.count(), 1);
    assert.ok((await other.getAttribute('href')).includes('#/r/services-care-postpartum/seoul-yangcheon'));
    assert.match(await other.textContent(), /산후조리원·산후도우미/);
    const nearbyNames = await page.locator('.guide-panel .region-chip-name').allTextContents();
    assert.ok(nearbyNames.length >= 4 && nearbyNames.length <= 8, `가까운 지역 수 ${nearbyNames.length}`);
    assert.equal(nearbyNames[0], '영등포구');
    assert.ok(nearbyNames.includes('은평구'), '은평구가 가까운 측정 지역에 있어야 함');
    assert.equal((await page.locator('.guide-panel .region-chip-rel').first().textContent()).trim(), '인접');
    await noOverflow(page, '미측정 안내');
    await capture(page, 'guide-yangcheon');

    await page.click('.guide-panel button.btn-ghost');
    assert.equal(await page.locator('.guide-panel').count(), 0);
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
  });

  await step('홈 검색: 없는 검색어는 빈 상태와 초기화 버튼', async () => {
    await page.fill('.search-input', '없는지역xyz');
    await page.waitForSelector('.empty-state');
    assert.match(await page.textContent('.empty-state'), /없는지역xyz/);
    await page.click('.empty-state button');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    assert.equal(await page.inputValue('.search-input'), '');
  });

  await step('업종 탭: 키보드 화살표 전환과 포커스 유지', async () => {
    await page.locator('.tab').first().focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.tab.active')?.textContent?.includes('방문요양·간병'));
    assert.equal(await page.locator('.tab').nth(1).getAttribute('aria-selected'), 'true');
    assert.equal((await page.locator('.picker-card .pill').textContent()).trim(), `${catByKey('services-care-homecare').regionCount}개 지역`);
    let active = await activeInfo(page);
    assert.equal(active.key, 'tab-services-care-homecare');
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => document.querySelector('.tab.active')?.textContent?.includes('요양원·요양병원'));
    active = await activeInfo(page);
    assert.equal(active.key, 'tab-services-care-senior');
  });

  await step('지역 시트: 상담 후보 시트·근거 응답 수·스냅샷 숫자 일치', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    assert.equal((await page.textContent('main h1')).trim(), `${bankNote.regionFullName} ${SHEET_NOUN}`);
    assert.equal(await page.locator('.candidate').count(), 3);
    const names = await page.locator('.candidate .cand-name').allTextContents();
    assert.deepEqual(names, bankTop.map((c) => c.name));
    const firstCount = (await page.locator('.candidate').first().locator('.evidence-count b').textContent()).trim();
    assert.equal(firstCount, `${bankTop[0].aiCountWeek}곳`);
    const stats = await page.locator('.candidate').first().locator('.cand-stats b').allTextContents();
    assert.equal(stats[0].trim(), `${Math.round(bankTop[0].mentionRate4w * 100)}%`);
    assert.equal(stats[1].trim(), `${bankTop[0].meanRank4w}번째`);
    assert.equal(stats[2].trim(), `${bankTop[0].avgRankWeek}번째`);
    const filled = await page.locator('.slot.filled').count();
    assert.equal(filled, 3);
    const slotNames = await page.locator('.slot-body strong').allTextContents();
    assert.deepEqual(slotNames, bankTop.map((c) => c.name));
    assert.match(await page.textContent('.source-line'), new RegExp(`측정 주 ${bankNote.weekStart}`));
    assert.match(await page.title(), /돌봄 준비 시트/);
    const text = await page.textContent('main');
    for (const banned of ['합의', '순위표', 'AI 6곳이 같은']) {
      assert.equal(text.includes(banned), false, `지역 시트에 남은 옛 문구: ${banned}`);
    }
    await noOverflow(page, '지역 시트');
    await capture(page, 'region-gangnam');
  });

  await step('지역 시트: 근거 구분 뱃지 (응답 6곳 모두 언급 연속·새로 등장·1곳만 언급)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    const firstBadges = (await page.locator('.candidate').first().locator('.badge').allTextContents()).map((t) => t.trim());
    const streak = (() => {
      let n = 0;
      for (let i = bankTop[0].weekly.length - 1; i >= 0; i -= 1) {
        if (bankTop[0].weekly[i].aiCount === bankNote.models.length) n += 1;
        else break;
      }
      return n;
    })();
    assert.ok(streak >= 2, '강남 1위는 6곳 연속 언급 후보');
    assert.ok(firstBadges.some((t) => t.includes(`응답 ${bankNote.models.length}곳 모두 언급 ${streak}주 연속`)), `강남 1위 뱃지: ${firstBadges}`);
    assert.ok(await page.locator('.candidate .badge[data-badge="all-streak"]').count() >= 1);

    await go(page, base, '#/r/services-care-postpartum/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    const newBadge = page.locator('.candidate:has(.badge-new)').first();
    assert.equal((await newBadge.locator('.badge-new').textContent()).trim(), '이번 주 새로 등장');
    assert.equal((await newBadge.locator('.cand-name').textContent()).trim(), '청담 마리더블레스');
    assert.match(await newBadge.locator('.badge-new').getAttribute('title'), /지난주에는 상위 10곳 밖/);

    await go(page, base, '#/r/services-care-postpartum/yeosu');
    await page.waitForSelector('.evidence-card');
    assert.equal((await page.locator('.candidate .badge-single').first().textContent()).trim(), '1곳만 언급');
    assert.match(await page.locator('.candidate .badge-single').first().getAttribute('title'), /1곳만/);
    await noOverflow(page, '단독 언급 뱃지');

    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
  });

  await step('지역 시트: 직접 주소 새로고침 유지', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.candidate').count(), 3);
    assert.equal((await page.textContent('main h1')).trim(), `${bankNote.regionFullName} ${SHEET_NOUN}`);
    await noOverflow(page, '지역 시트 새로고침');
  });

  await step('지역 시트: 후보 빼기→다른 후보 담기→새로고침 유지·포커스 유지', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    await clearNoteStorage(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');

    const removed = bankTop[1];
    await page.locator('.slot.filled .slot-remove').nth(1).click();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    let active = await activeInfo(page);
    assert.equal(active.key, `pick-${removed.id}`, '빼기 후 해당 후보의 담기 버튼으로 포커스');
    assert.equal((await page.locator(`[data-focus-key="pick-${removed.id}"]`).textContent()).trim(), '+ 담기');

    await page.locator('details.others-card summary').click();
    await page.waitForSelector('details.others-card[open]');
    const otherButton = page.locator('.other-row .pick-btn').first();
    const otherRowName = (await page.locator('.other-row .other-main strong').first().textContent()).trim();
    const otherKey = await otherButton.getAttribute('data-focus-key');
    await otherButton.click();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    const slotNames = await page.locator('.slot-body strong').allTextContents();
    assert.equal(slotNames[2], otherRowName);
    assert.notEqual(await page.locator('details.others-card').getAttribute('open'), null, '담은 뒤에도 나머지 후보 펼침 유지');
    active = await activeInfo(page);
    assert.equal(active.key, otherKey);
    await noOverflow(page, '지역 시트 담기');

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), [bankTop[0].name, bankTop[2].name, otherRowName]);
  });

  await step('지역 시트: 4곳째 담기 제한·전체 빼기 유지·근거 상위 3곳 복원', async () => {
    const removed = bankTop[1];
    await page.locator(`[data-focus-key="pick-${removed.id}"]`).click();
    await page.waitForSelector('.notice');
    assert.match(await page.textContent('.notice'), /3곳까지 담을 수 있어요/);
    assert.equal(await page.locator('.slot.filled').count(), 3);

    while ((await page.locator('.slot.filled .slot-remove').count()) > 0) {
      await page.locator('.slot.filled .slot-remove').first().click();
    }
    assert.equal(await page.locator('.slot.filled').count(), 0);
    assert.ok(await page.locator('.slot-empty').count() >= 1);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.slot.filled').count(), 0, '후보를 모두 뺀 상태는 새로고침해도 유지');

    await page.locator('[data-focus-key="reset-picks"]').click();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), bankTop.map((c) => c.name));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal(await page.locator('[data-focus-key="reset-picks"]').count(), 0, '근거 상위 3곳과 같으면 복원 버튼 숨김');
  });

  await step('지역 시트: 저장소가 손상되어도 기본 3곳·예산 기본값으로 복구(파싱 예외)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    const key = `dolbom-choice-note:v1:${bankNote.category}:${bankNote.regionSlug}`;
    for (const bad of ['{broken json', 'null', '"string"', JSON.stringify({ picked: ['bogus', 123, null], checks: [42, 'nope'], memos: 'oops', calls: 'oops', need: 5 })]) {
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, bad]);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.evidence-card');
      assert.equal(await page.locator('.slot.filled').count(), 3, `손상된 저장값(${bad.slice(0, 16)}) → 기본 3곳`);
      assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), bankTop.map((c) => c.name));
      assert.equal(await page.locator('.call-verdict').count(), 3, '저장된 상담 기록 손상 복구');
    }
    for (const bad of ['{broken json', 'null', '"string"', JSON.stringify({ grade: '9', careType: 'x', reduction: 'y', mealDaily: -5, budget: -100 })]) {
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [PLAN_KEY, bad]);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.evidence-card');
      assert.match(await page.textContent('.plan-summary-live'), /3등급 · 시설 입소\(요양원\) · 일반/, `손상된 예산 저장값 복구: ${bad.slice(0, 20)}`);
    }
    await page.evaluate((k) => localStorage.removeItem(k), key);
    await page.evaluate(() => localStorage.removeItem('dolbom-plan:v1'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
  });

  await step('지역 시트: 상담 후보 근거 비교 카드 (2~3곳 나란히 비교·우세 표시)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    await page.waitForSelector('.compare-table');
    assert.equal(await page.locator('.compare-table thead th').count(), 4, '항목 열 + 후보 3곳');
    assert.deepEqual(
      (await page.locator('.compare-table thead .compare-name').allTextContents()).map((t) => t.trim()),
      bankTop.map((c) => c.name),
    );
    assert.ok((await page.locator('.compare-table tbody tr').count()) >= 8, '비교 행 수');
    const row = (label) => page.locator('.compare-table tbody tr').filter({ has: page.locator('th', { hasText: label }) });
    const aiRow = await row('근거 응답 수').locator('td b').allTextContents();
    assert.deepEqual(aiRow.map((t) => t.trim()), bankTop.map((c) => `같은 주 응답 ${bankNote.models.length}곳 중 ${c.aiCountWeek}곳`));
    const rateRow = await row('4주 언급률').locator('td b').allTextContents();
    assert.deepEqual(rateRow.map((t) => t.trim()), bankTop.map((c) => `${Math.round(c.mentionRate4w * 100)}%`));
    const deltaRow = (await row('지난주 대비').locator('td').allTextContents()).join(' | ');
    assert.equal(deltaRow.includes('++'), false, `지난주 대비 표기: ${deltaRow}`);
    assert.ok(deltaRow.includes('▲ +1곳'), `증가 표기: ${deltaRow}`);
    assert.ok((await page.locator('.compare-table td.best').count()) >= 1, '우세 값 강조');
    assert.ok((await page.locator('.compare-table .badge').count()) >= 1, '비교 표 안의 뱃지');
    await noOverflow(page, '상담 후보 근거 비교');
    await page.locator('.compare-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'compare-card');

    await page.locator('.slot.filled .slot-remove').first().click();
    await page.locator('.slot.filled .slot-remove').first().click();
    await page.waitForSelector('.compare-hint');
    assert.equal(await page.locator('.compare-table').count(), 0);
    assert.match(await page.textContent('.compare-hint'), /2곳 이상/);

    await page.locator('[data-focus-key="reset-picks"]').click();
    await page.waitForSelector('.compare-table');
    assert.equal(await page.locator('.slot.filled').count(), 3);
  });

  await step('지역 시트: 1단계 예산 요약·다시 계산 (홈에서 정한 예산이 이어지고 기록 판정도 갱신)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.plan-summary-card');
    await setPlan(page, { grade: '3', careType: 'facility', reduction: 'none', budget: 900000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.plan-summary-card');
    const live = await page.textContent('.plan-summary-live');
    assert.ok(live.includes('3등급') && live.includes('시설 입소(요양원)') && live.includes('804,240원'), `예산 요약: ${live}`);
    assert.ok(live.includes('우리 가족 월 예산 900,000원 대비 여유 95,760원'), `예산 여유: ${live}`);
    // 상담 기록에 비급여 420,000을 넣으면 489,240 + 420,000 = 909,240 > 900,000 → 초과 9,240
    await page.locator('.call-row').first().locator('.call-noncovered').fill('420000');
    await page.waitForSelector('.call-verdict[data-call-verdict="over"]');
    assert.equal(await page.locator('.call-verdict').first().getAttribute('data-call-total'), '909240');
    assert.match(await page.locator('.call-verdict').first().textContent(), /예산 초과/);
    // 다시 계산: 1등급 재가 방문(376,935) + 420,000 = 796,935 ≤ 900,000 → 적정
    await page.locator('details.plan-reopen summary').click();
    await page.waitForSelector('.plan-summary-card .plan-card');
    await page.selectOption('.plan-summary-card #ltc-grade', '1');
    await page.selectOption('.plan-summary-card #ltc-type', 'home');
    await page.waitForFunction(() => document.querySelector('.plan-summary-live')?.textContent?.includes('1등급 · 재가 방문(방문요양)'));
    await page.waitForSelector('.call-verdict[data-call-verdict="fit"]');
    assert.equal(await page.locator('.call-verdict').first().getAttribute('data-call-total'), String(376935 + 420000));
    assert.match(await page.textContent('.plan-summary-live'), /우리 가족 월 예산 900,000원 대비 여유 208,065원/);
    assert.match(await page.locator('.call-verdict').first().locator('.call-verdict-detail').textContent(), /여유 103,065원/);
    await noOverflow(page, '지역 예산 요약');
    await page.locator('.plan-summary-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'region-plan');
    // 새로고침해도 유지
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.plan-summary-card');
    assert.match(await page.textContent('.plan-summary-live'), /1등급 · 재가 방문\(방문요양\)/);
    assert.equal(await page.locator('.call-verdict').first().getAttribute('data-call-total'), String(376935 + 420000));
    // 다음 시험을 위해 상담 기록의 비급여 입력은 비운다 (판정은 확인 전으로 돌아감)
    await page.locator('.call-row').first().locator('.call-noncovered').fill('');
    await page.waitForSelector('.call-verdict[data-call-verdict="pending"]');
  });

  await step('지역 시트: 돌봄 조건별 원문 근거 & 인용 검증 (조건 칩→문장·출처 URL·담기·저장)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.needs-card');
    assert.ok((await page.locator('.need-chip').count()) >= 5, '돌봄 조건 칩');
    assert.equal(await page.locator('.need-result').count(), 0, '초기에는 조건 미선택');

    const kw = ['재활', '뇌졸중', '뇌경색', '편마비', '물리치료'];
    const matched = bankNote.responses.filter((r) => r.status === 'ok' && kw.some((k) => r.text.includes(k)));
    const expectWithCitation = bankNote.candidates.filter((c) => {
      const hit = matched.filter((r) => r.entities.some((e) => e.id === c.id));
      if (!hit.length) return false;
      return hit.some((r) => r.citations.some((ci) => ci.url && /^https?:\/\//i.test(ci.url)));
    }).length;

    await page.locator('.need-chip[data-need-id="rehab"]').click();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.equal(await page.locator('.need-result').getAttribute('data-need-matched'), String(matched.length));
    assert.equal(await page.locator('.need-result').getAttribute('data-need-with-citation'), String(expectWithCitation));
    assert.match(await page.textContent('.need-summary'), new RegExp(`응답 ${matched.length}곳`));
    assert.match(await page.textContent('.need-summary'), new RegExp(`출처 URL이 확인된 후보 ${expectWithCitation}곳`));
    assert.equal(await page.locator('.need-chip.active').getAttribute('aria-pressed'), 'true');
    const items = page.locator('.need-item');
    assert.ok((await items.count()) >= 3, '조건 근거 후보 행');
    // 출처 URL이 확인된 후보가 앞에 온다
    assert.equal(await items.first().getAttribute('data-need-has-citation'), 'true');
    for (let i = 0; i < 3; i += 1) {
      const row = items.nth(i);
      const id = await row.getAttribute('data-need-candidate');
      const c = bankNote.candidates.find((x) => x.id === id);
      const expectedCount = matched.filter((r) => r.entities.some((e) => e.id === c.id)).length;
      assert.equal((await row.locator('.need-name').textContent()).trim(), c.name);
      assert.match(await row.locator('.need-count').textContent(), new RegExp(`${matched.length}곳 중 ${expectedCount}곳 함께 언급`));
      assert.match(await row.locator('.need-models').textContent(), /곳에서 언급/);
      assert.match(await row.locator('.need-cite-badge').textContent(), /출처 URL 확인 \d+개|출처 URL 없음/);
      if ((await row.getAttribute('data-need-has-citation')) === 'true') {
        const hrefs = await row.locator('.need-cites a.need-cite').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
        assert.ok(hrefs.length >= 1 && hrefs.every((h) => /^https?:\/\//.test(h)), '인용 출처 URL은 http(s) 링크');
        assert.equal(Number(await row.locator('.need-cite-badge').getAttribute('data-need-cite-count')) > 0, true);
      }
      // 이름이 들어간 실제 문장 근거가 있거나, 없다는 안내가 있어야 한다
      const quotes = await row.locator('.need-quote-text').allTextContents();
      const noquote = await row.locator('.need-noquote').count();
      assert.ok(quotes.length > 0 || noquote === 1, '문장 근거 또는 없다는 안내');
      if (quotes.length > 0) assert.ok(quotes[0].trim().length > 15, '원문 문장 인용');
    }
    // 담기 토글: 이미 담긴 첫 후보를 빼고 다시 담기
    const firstPick = items.first().locator('.need-pick');
    await firstPick.click();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    await page.locator('.need-item').first().locator('.need-pick').click();
    assert.equal(await page.locator('.slot.filled').count(), 3);

    // 다른 조건으로 바꾸면 갱신
    await page.locator('.need-chip[data-need-id="dementia"]').click();
    await page.waitForSelector('.need-result[data-need="dementia"]');
    assert.equal(await page.locator('.need-chip.active').getAttribute('data-need-id'), 'dementia');
    // 재활로 되돌리고 새로고침해도 유지
    await page.locator('.need-chip[data-need-id="rehab"]').click();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.equal(await page.locator('.need-chip.active').getAttribute('data-need-id'), 'rehab');
    await noOverflow(page, '돌봄 조건별 원문 근거');
    await page.locator('.needs-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'needs-card');
  });

  await step('지역 시트: 전화 상담 기록지·예산 적합성 판정 (입력 즉시 적정/초과·저장)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.call-sheet-card');
    await setPlan(page, { grade: '3', careType: 'facility', reduction: 'none', meal: true, mealDaily: 10500, premiumRoom: false, budget: 1000000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.call-sheet-card');
    assert.match(await page.textContent('.call-sheet-card h2'), /전화 상담 기록지 & 예산 적합성 판정/);
    assert.equal(await page.locator('.call-row').count(), 3);

    const row = page.locator('.call-row').first();
    // 처음에는 확인 전 (법정 489,240 + 예산 1,000,000 기준)
    assert.equal(await row.locator('.call-verdict').getAttribute('data-call-verdict'), 'pending');
    assert.match(await row.locator('.call-verdict-badge').textContent(), /확인 전/);
    assert.match(await row.locator('.call-verdict-detail').textContent(), /법정 본인부담금 489,240원/);
    assert.match(await row.locator('.call-verdict-detail').textContent(), /우리 가족 월 예산 1,000,000원/);

    // 실제 확인된 월 비급여 420,000 → 489,240 + 420,000 = 909,240 ≤ 1,000,000 → 적정 (여유 90,760)
    await row.locator('.call-noncovered').fill('420000');
    await page.waitForSelector('.call-row:first-child .call-verdict[data-call-verdict="fit"]');
    assert.equal(await row.locator('.call-verdict').getAttribute('data-call-total'), '909240');
    assert.match(await row.locator('.call-verdict-badge').textContent(), /예산 적정/);
    assert.match(await row.locator('.call-verdict-detail').textContent(), /여유 90,760원/);

    // 공실·대기, 면회/식사/프로그램 메모, 상담 날짜
    await row.locator('.call-wait').selectOption('week');
    await row.locator('.call-visit').fill('주 2회, 사전 예약');
    await row.locator('.call-meal').fill('경관식 가능, 간식 포함');
    await row.locator('.call-program').fill('주 3회 재활');
    await row.locator('.call-contact').fill('12/22 김상담');
    await noOverflow(page, '전화 상담 기록지');
    await page.locator('.call-sheet-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'call-sheet');

    // 새로고침해도 기록·판정 유지
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.call-sheet-card');
    const row2 = page.locator('.call-row').first();
    assert.equal(await row2.locator('.call-noncovered').inputValue(), '420000');
    assert.equal(await row2.locator('.call-wait').inputValue(), 'week');
    assert.equal(await row2.locator('.call-visit').inputValue(), '주 2회, 사전 예약');
    assert.equal(await row2.locator('.call-meal').inputValue(), '경관식 가능, 간식 포함');
    assert.equal(await row2.locator('.call-program').inputValue(), '주 3회 재활');
    assert.equal(await row2.locator('.call-contact').inputValue(), '12/22 김상담');
    assert.equal(await row2.locator('.call-verdict').getAttribute('data-call-verdict'), 'fit');

    // 비급여 600,000 → 1,089,240 > 1,000,000 → 초과 (+89,240)
    await row2.locator('.call-noncovered').fill('600000');
    await page.waitForSelector('.call-row:first-child .call-verdict[data-call-verdict="over"]');
    assert.equal(await row2.locator('.call-verdict').getAttribute('data-call-total'), '1089240');
    assert.match(await row2.locator('.call-verdict-badge').textContent(), /예산 초과/);
    assert.match(await row2.locator('.call-verdict-detail').textContent(), /초과 89,240원/);
    // 인쇄 시트에도 판정이 반영된다
    assert.match(await page.textContent('.print-sheet .print-calls'), /예산 초과/);

    // 420,000으로 되돌려 둔다 (공유문 검증용)
    await row2.locator('.call-noncovered').fill('420000');
    await page.waitForSelector('.call-row:first-child .call-verdict[data-call-verdict="fit"]');
  });

  await step('지역 시트: 가족 공유 요약문 복사 → 클립보드 내용 검증', async () => {
    await page.locator('.checklist input[type="checkbox"]').first().check();
    const active = await activeInfo(page);
    assert.equal(active.key, 'check-hira', '체크 후 같은 체크박스로 포커스');
    await page.locator('[data-focus-key="copy-note"]').click();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(text.includes(`[돌봄 준비 시트] ${bankNote.regionFullName}`), '복사본 제목');
    assert.ok(text.includes('[1단계] 우리 가족 월 예상 예산'), '복사본 1단계');
    assert.ok(text.includes('법정 본인부담금 489,240원'), '복사본 법정 본인부담금');
    assert.ok(text.includes('비급여 합산 315,000원') && text.includes('월 예상 예산 합계 804,240원'), '복사본 비급여·총액');
    assert.ok(text.includes('우리 가족 월 예산 1,000,000원 대비 여유 195,760원'), '복사본 예산 대비');
    assert.ok(text.includes('[2단계] 돌봄 조건별 원문 근거 & 인용 검증'), '복사본 2단계');
    assert.ok(text.includes('상황별 원문 근거') || text.includes('돌봄 조건별 원문 근거'), '복사본 조건 근거');
    assert.ok(text.includes('조건: 뇌졸중·재활'), '복사본 고른 조건');
    assert.ok(text.includes('출처 URL'), '복사본 출처 URL');
    assert.ok(text.includes('[3단계] 상담 후보와 전화 상담 기록'), '복사본 3단계');
    assert.ok(text.includes(bankTop[0].name), '복사본 후보');
    assert.ok(text.includes('예산 적정 (여유 90,760원)'), '복사본 판정');
    assert.ok(text.includes('공실·대기 1주 이내'), '복사본 대기 기간');
    assert.ok(text.includes('확인된 월 비급여 420,000원'), '복사본 확인 비급여');
    assert.ok(text.includes('면회·외출: 주 2회, 사전 예약'), '복사본 면회 메모');
    assert.ok(text.includes('식사: 경관식 가능, 간식 포함'), '복사본 식사 메모');
    assert.ok(text.includes('프로그램: 주 3회 재활'), '복사본 프로그램 메모');
    assert.ok(text.includes('[x]'), '복사본 체크 상태');
    assert.ok(text.includes('전화 상담 중 물어볼 것'), '복사본 체크리스트');
    assert.ok(text.includes('출처: GenRank.com') && text.includes(`측정 주 ${bankNote.weekStart}`), '복사본 출처');
  });

  await step('지역 시트: 복사 실패 시 미리보기 자동 열림·글 선택 폴백', async () => {
    if ((await page.locator('details.note-preview').getAttribute('open')) !== null) {
      await page.locator('details.note-preview summary').click();
      await page.waitForFunction(() => !document.querySelector('details.note-preview')?.hasAttribute('open'));
    }
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('blocked')) },
      });
      Document.prototype.execCommand = () => false;
    });
    await page.locator('[data-focus-key="copy-note"]').click();
    await page.waitForFunction((needle) => document.querySelector('.toast')?.textContent?.includes(needle), TOAST_COPY_FAIL);
    assert.match(await page.textContent('.toast'), /복사에 실패했어요/);
    assert.notEqual(await page.locator('details.note-preview').getAttribute('open'), null, '미리보기 자동 열림');
    const selection = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    assert.ok(selection.includes('[돌봄 준비 시트]'), '공유 요약문이 선택되어 있어야 함');
    assert.equal((await activeInfo(page)).tag, 'PRE');
  });

  await step('지역 시트: 인쇄 시트 (@media print): 방문·병원 제출용 시트·체크리스트만 표시, 인쇄 버튼 동작', async () => {
    await page.emulateMedia({ media: 'print' });
    const display = await page.evaluate(() => {
      const d = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).display : 'missing';
      };
      return {
        evidence: d('.evidence-card'),
        movers: d('.movers-card'),
        cites: d('.cite-card'),
        compare: d('.compare-card'),
        needs: d('.needs-card'),
        raw: d('.raw-card'),
        planSummary: d('.plan-summary-card'),
        callSheet: d('.call-sheet-card'),
        planCard: d('.plan-card'),
        hero: d('.question-hero'),
        topbar: d('.topbar'),
        preview: d('.note-preview'),
        checklist: d('.checklist-card'),
        printSheet: d('.print-sheet'),
        printHead: d('.print-sheet .print-head'),
        printHostOrder: getComputedStyle(document.querySelector('.print-sheet-host')).order,
        askBox: d('.ask-box'),
      };
    });
    assert.equal(display.evidence, 'none');
    assert.equal(display.movers, 'none');
    assert.equal(display.cites, 'none');
    assert.equal(display.compare, 'none');
    assert.equal(display.needs, 'none');
    assert.equal(display.raw, 'none');
    assert.equal(display.planSummary, 'none');
    assert.equal(display.callSheet, 'none');
    assert.equal(display.planCard, 'none');
    assert.equal(display.hero, 'none');
    assert.equal(display.topbar, 'none');
    assert.equal(display.preview, 'none');
    assert.equal(display.askBox, 'none');
    assert.notEqual(display.checklist, 'none');
    assert.notEqual(display.printSheet, 'none');
    assert.notEqual(display.printHead, 'none');
    assert.equal(display.printHostOrder, '-1', '인쇄 시트가 체크리스트보다 먼저');

    const sheetText = await page.textContent('.print-sheet');
    assert.ok(sheetText.includes('방문·병원 제출용 인쇄 시트'), '인쇄 시트 머리말');
    assert.ok(sheetText.includes(bankNote.regionFullName) && sheetText.includes('출처: GenRank.com') && sheetText.includes(bankNote.weekStart));
    assert.ok(sheetText.includes('1단계 · 월 예상 예산') && sheetText.includes('법정 본인부담금 489,240원'), '인쇄 1단계 예산');
    assert.ok(sheetText.includes('2단계 · 돌봄 조건별 원문 근거') && sheetText.includes('뇌졸중·재활') && sheetText.includes('출처 URL'), '인쇄 2단계 근거');
    assert.ok(sheetText.includes('3단계 · 상담 후보와 전화 상담 기록') && sheetText.includes(bankTop[0].name), '인쇄 3단계 후보');
    assert.ok(sheetText.includes('예산 적정') && sheetText.includes('면회·외출: 주 2회, 사전 예약'), '인쇄 상담 기록·판정');
    await noOverflow(page, '인쇄 모드');
    await capture(page, 'print-sheet', true);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => {
      window.__printed = 0;
      window.print = () => {
        window.__printed += 1;
      };
    });
    await page.locator('[data-focus-key="print-note"]').click();
    assert.equal(await page.evaluate(() => window.__printed), 1);
  });

  await step('지역 시트(산후조리원 양천구): 로드·장기요양 미적용·가까운 지역 시트 이동', async () => {
    await go(page, base, '#/r/services-care-postpartum/seoul-yangcheon');
    await page.waitForSelector('.evidence-card');
    const h1 = await page.textContent('main h1');
    assert.ok(h1.includes('산후조리'), `제목: ${h1}`);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
    assert.equal(await page.locator('.candidate').count(), 3);
    assert.match(await page.textContent('.plan-summary-live'), /장기요양보험 대상이 아니에요/);
    await page.locator('details.plan-reopen summary').click();
    await page.waitForSelector('.plan-summary-card .plan-card');
    assert.equal(await page.locator('.plan-summary-card #ltc-grade').count(), 0, '산후조리에는 장기요양 입력 없음');
    assert.equal(await page.locator('.plan-summary-card #plan-budget').count(), 1, '가족 월 예산 입력은 있음');
    // 가족 월 예산 1,500,000 → 2,000,000 기록 시 초과
    await page.fill('.plan-summary-card #plan-budget', '1500000');
    await page.locator('.call-row').first().locator('.call-noncovered').fill('2000000');
    await page.waitForSelector('.call-verdict[data-call-verdict="over"]');
    assert.match(await page.locator('.call-verdict').first().textContent(), /초과 500,000원/);
    await noOverflow(page, '양천구 산후조리원 시트');
    const nearby = page.locator('.nearby-card .region-chip');
    assert.ok((await nearby.count()) >= 4, '가까운 지역 시트 칩');
    const targetHref = await nearby.first().getAttribute('href');
    const targetName = (await nearby.first().locator('.region-chip-name').textContent()).trim();
    await nearby.first().click();
    await page.waitForFunction((href) => location.hash === href, targetHref);
    await page.waitForFunction(
      (name) => (document.querySelector('.topbar-title')?.textContent ?? '').includes(name) && Boolean(document.querySelector('.evidence-card')),
      targetName,
    );
    assert.equal(await page.locator('.candidate').count(), 3);
    await noOverflow(page, '가까운 지역 이동');
    await page.evaluate(() => { localStorage.removeItem('dolbom-plan:v1'); localStorage.removeItem('dolbom-choice-note:v1:services-care-postpartum:seoul-yangcheon'); });
  });

  await step('경로형 딥링크(/r/...) → 해시 라우트로 열림·새로고침 유지', async () => {
    await page.goto(`${base}r/services-care-senior/seoul-gangnam`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.ok(page.url().includes('#/r/services-care-senior/seoul-gangnam'), `변환된 주소: ${page.url()}`);
    assert.equal((await page.textContent('main h1')).trim(), `${bankNote.regionFullName} ${SHEET_NOUN}`);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.candidate').count(), 3);
  });

  await step('미측정 지역 딥링크(#/r/.../seoul-yangcheon) → 안내·다른 업종 시트 이동', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-yangcheon');
    await page.waitForSelector('.guide-page');
    const h1 = await page.textContent('main h1');
    assert.ok(h1.includes('양천구') && h1.includes('아직 없어요'), `안내 제목: ${h1}`);
    const nearbyNames = await page.locator('.guide-page .nearby-card .region-chip-name').allTextContents();
    assert.equal(nearbyNames[0], '영등포구');
    assert.ok(nearbyNames.includes('은평구'));
    await noOverflow(page, '미측정 딥링크');
    const link = page.locator('.guide-page .guide-other-link').first();
    assert.ok((await link.getAttribute('href')).includes('#/r/services-care-postpartum/seoul-yangcheon'));
    await link.click();
    await page.waitForSelector('.evidence-card');
    assert.match(await page.textContent('main h1'), /산후조리/);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
  });

  await step('없는 주소: 지역·업종·라우트 모두 안내 화면(콘솔 오류 없이)', async () => {
    await go(page, base, '#/r/services-care-senior/does-not-exist');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /이 지역 시트가 없어요/);

    await go(page, base, '#/r/no-such-category/seoul-gangnam');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /이 업종의 시트가 없어요/);

    await go(page, base, '#/c/no-such-category');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /이 업종의 전국 자료가 없어요/);

    await go(page, base, '#/no-such-route');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /찾는 페이지가 없어요/);

    await page.click('.state-card .btn-primary');
    await page.waitForSelector('.hero-title');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
  });

  await step('전국 인용 출처: 3개 업종 로드·인용/질문·스냅샷 일치 (순위표 없음)', async () => {
    for (const cat of meta.categories) {
      await go(page, base, `#/c/${cat.key}`);
      await page.waitForSelector('.question-list');
      assert.match(await page.textContent('main h1'), new RegExp(`${cat.shortName} 전국 인용 출처와 질문 수요`));
      assert.equal(await page.locator('.rank-list').count(), 0, '순위표 없음');
      assert.ok((await page.locator('.cite-list li').count()) >= 1, `${cat.key} 인용 출처`);
      assert.ok((await page.locator('.question-list li').count()) >= 1, `${cat.key} 질문`);
      assert.equal((await page.textContent('.week-stamp .source-chip')).trim(), '출처: GenRank.com');
      await noOverflow(page, `전국 ${cat.key}`);
      if (cat.key === 'services-care-senior') {
        assert.equal(await page.locator('.question-list li').count(), nationalSnap.questions.length);
        assert.equal(await page.locator('.cite-list li').count(), Math.min(12, nationalSnap.citations.domains.length));
        await capture(page, 'category-national');
      }
    }
  });

  await step('방법론·안내: 출처·1~3단계·지표·패널·오류 처리·AI 도구 사용 범위·검증 섹션', async () => {
    await go(page, base, '#/about');
    await page.waitForSelector('.about-card');
    const headings = (await page.locator('.about-card h2').allTextContents()).map((t) => t.trim());
    for (const expected of [
      '데이터 출처와 갱신',
      '1단계 · 월 예상 예산 계산',
      '2단계 · 돌봄 조건별 원문 근거와 인용 검증',
      '3단계 · 전화 상담 기록지와 가족 공유·인쇄 시트',
      '지표 뜻 (우리 계산)',
      'AI 서비스 패널',
      '지역 범위',
      '지역 질문이 없는 곳은 이렇게 안내해요',
      '연결이 끊기거나 오류가 나도 멈추지 않아요',
      '꼭 알아 두세요',
      'AI 도구 사용 범위',
      '검증',
    ]) {
      assert.ok(headings.includes(expected), `방법론 섹션 누락: ${expected}`);
    }
    const body = await page.textContent('main');
    assert.ok(body.includes('출처') && body.includes('GenRank.com'), '출처 표기');
    assert.ok(body.includes('국민건강보험공단') && body.includes('2026.1.1'), '장기요양 기준 표기');
    assert.ok(body.includes('Anthropic Claude'), 'AI 도구 사용 범위');
    assert.ok(body.includes('Playwright'), '검증 섹션');
    await noOverflow(page, '방법론');
  });

  await step('접근성: 건너뛰기 링크·이름 없는 버튼 0개·포커스 이동', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll('button, a')].filter((el) => {
        const label = (el.getAttribute('aria-label') || el.textContent || '').trim();
        const visible = el.offsetParent !== null || el.classList.contains('skip-link');
        return visible && !label;
      }).length,
    );
    assert.equal(unnamed, 0, '접근성 이름이 없는 버튼/링크');
    await page.evaluate(() => document.body.focus());
    await page.keyboard.press('Tab');
    let active = await activeInfo(page);
    assert.equal(active.id, 'skip-link');
    await page.keyboard.press('Enter');
    active = await activeInfo(page);
    assert.equal(active.tag, 'MAIN');
  });

  await step('콘솔 에러·경고·페이지 에러·실패 요청 0건 (데스크톱 전체 흐름)', async () => {
    assert.deepEqual(bucket, [], `콘솔/네트워크 오류:\n${bucket.join('\n')}`);
  });

  await context.close();
}

async function runMobile(browser, base) {
  const bucket = [];
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
  });
  const origin = new URL(base).origin;
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin }).catch(() => {});
  const page = await context.newPage();
  watch(page, bucket);

  suite('모바일 375×812');

  await step('홈: 가로 넘침 0·출처·측정 주·지역 카드·히어로 대상 안내·시뮬레이터', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    await noOverflow(page, '모바일 홈');
    assert.equal((await page.textContent('.source-chip')).trim(), '출처: GenRank.com');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    const target = (await page.textContent('.hero-target')).trim();
    assert.ok(target.includes('40~50대') && target.includes('보호자'), `모바일 히어로 대상 문구: ${target}`);
    const box = await page.locator('.hero-target').boundingBox();
    assert.ok(box && box.y + box.height < 812, `모바일 첫 화면 안에 대상 문구 (y=${box?.y})`);
    await page.waitForSelector('.plan-card');
    assert.ok((await page.locator('.plan-amount').getAttribute('data-plan-total')) === '804240');
    await capture(page, 'home-mobile');
  });

  await step('탭 터치 전환 → 양천구 검색: 업종별 측정 여부에 따라 결과·안내가 달라짐', async () => {
    await page.locator('.tab').nth(2).tap();
    await page.waitForFunction(() => document.querySelector('.tab.active')?.textContent?.includes('산후조리원'));
    await page.fill('.search-input', '양천');
    await page.waitForSelector('.region-chip');
    assert.equal((await page.textContent('.region-chip-name')).trim(), '양천구');
    assert.equal(await page.locator('.guide-panel').count(), 0);
    await noOverflow(page, '모바일 산후조리원 양천구 검색');

    await page.locator('.tab').nth(0).tap();
    await page.waitForSelector('.guide-panel');
    assert.match(await page.textContent('.guide-title'), /양천구.*아직 없어요/);
    await noOverflow(page, '모바일 미측정 안내');
    await capture(page, 'guide-yangcheon-mobile', true);
  });

  await step('미측정 안내에서 다른 업종 양천구 시트로 이동·가로 넘침 0', async () => {
    await page.locator('.guide-other-link').first().tap();
    await page.waitForSelector('.evidence-card');
    assert.match(await page.textContent('main h1'), /산후조리/);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
    assert.equal(await page.locator('.candidate').count(), 3);
    await noOverflow(page, '모바일 양천구 산후조리원 시트');
    await capture(page, 'region-yangcheon-pp-mobile');
  });

  await step('모바일 전체 흐름: 예산 입력→검색→강남 시트→조건 근거→담기/빼기→상담 기록·판정→원문 검증→공유문 복사', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    // 1단계: 가족 월 예산 1,000,000 입력 (3등급 시설 일반 법정 489,240 + 식대 315,000 = 804,240)
    await page.fill('#plan-budget', '1000000');
    await page.waitForSelector('.plan-budget-line.fit');
    await page.locator('.search-input').scrollIntoViewIfNeeded();
    await page.fill('.search-input', '강남');
    await page.waitForSelector('.region-chip');
    assert.equal((await page.textContent('.region-chip-name')).trim(), '강남구');
    await page.locator('.region-chip').first().tap();
    await page.waitForSelector('.evidence-card');
    await clearNoteStorage(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    await noOverflow(page, '모바일 전체 흐름: 시트');

    // 2단계: 돌봄 조건 근거
    await page.locator('.needs-card').scrollIntoViewIfNeeded();
    await page.locator('.need-chip[data-need-id="rehab"]').tap();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.ok((await page.locator('.need-item').count()) >= 3);
    assert.ok((await page.locator('.need-quote-text').first().textContent()).trim().length > 15, '모바일 원문 문장');
    assert.ok((await page.locator('.need-cite').count()) >= 1, '모바일 인용 출처 URL');
    await noOverflow(page, '모바일 전체 흐름: 조건 근거');

    // 담기/빼기 터치
    await page.locator('.evidence-card').scrollIntoViewIfNeeded();
    await page.locator('.candidate .pick-btn').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    await page.locator('.candidate .pick-btn').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    await page.waitForSelector('.compare-table');

    // 3단계: 상담 기록·판정
    await page.locator('.call-sheet-card').scrollIntoViewIfNeeded();
    const row = page.locator('.call-row').first();
    await row.locator('.call-noncovered').fill('420000');
    await page.waitForSelector('.call-row:first-child .call-verdict[data-call-verdict="fit"]');
    assert.match(await row.locator('.call-verdict-detail').textContent(), /여유 90,760원/);
    await row.locator('.call-wait').selectOption('week');
    await row.locator('.call-visit').fill('목욕 보조·면회 시간 확인');
    await noOverflow(page, '모바일 전체 흐름: 상담 기록');
    await capture(page, 'mobile-call-sheet');

    // 체크리스트
    await page.locator('.checklist input[type="checkbox"]').first().tap();

    // 같은 주 응답 원문 검증 펼치기
    await page.locator('.raw-card').scrollIntoViewIfNeeded();
    assert.equal(await page.locator('.raw-verify-summary').getAttribute('data-raw-match'), '3/3');
    await page.locator('.raw-model summary').first().tap();
    await page.waitForSelector('.raw-model[open] .raw-text');
    assert.ok((await page.locator('.raw-model[open] .raw-text').textContent()).length > 50, '모바일 원문 텍스트');
    await noOverflow(page, '모바일 전체 흐름: 원문 검증');

    // 공유 요약문 미리보기 → 복사
    await page.locator('details.note-preview summary').tap();
    const preview = await page.locator('details.note-preview pre.share-text').textContent();
    assert.ok(preview.includes('월 예상 예산 합계 804,240원'), '모바일 미리보기 예산');
    assert.ok(preview.includes('돌봄 조건별 원문 근거'), '모바일 미리보기 조건 근거');
    assert.ok(preview.includes('예산 적정 (여유 90,760원)'), '모바일 미리보기 판정');
    assert.ok(preview.includes('면회·외출: 목욕 보조·면회 시간 확인'), '모바일 미리보기 메모');
    await page.locator('[data-focus-key="copy-note"]').tap();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copied.includes('[돌봄 준비 시트]'), '모바일 복사본 제목');
    assert.ok(copied.includes(bankTop[0].name), '모바일 복사본 후보');
    assert.ok(copied.includes('법정 본인부담금 489,240원'), '모바일 복사본 법정');
    assert.ok(copied.includes('예산 적정'), '모바일 복사본 판정');
    assert.ok(copied.includes('출처: GenRank.com'), '모바일 복사본 출처');
    await noOverflow(page, '모바일 전체 흐름: 복사');
    await capture(page, 'mobile-full-flow');
  });

  await step('모바일 지역 시트: 담기/빼기/새로고침 유지·기록·체크·인쇄', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.evidence-card');
    await clearNoteStorage(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    await noOverflow(page, '모바일 강남 시트');
    await capture(page, 'region-gangnam-mobile');

    await page.locator('.slot.filled .slot-remove').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    await page.locator('details.others-card summary').tap();
    await page.waitForSelector('details.others-card[open]');
    const otherName = (await page.locator('.other-row .other-main strong').first().textContent()).trim();
    await page.locator('.other-row .pick-btn').first().tap();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal((await page.locator('.slot-body strong').allTextContents())[2], otherName);

    await page.locator('.call-row').first().locator('.call-noncovered').fill('350000');
    await page.locator('.call-row').first().locator('.call-contact').fill('12/23 박담당');
    await page.locator('.checklist input[type="checkbox"]').nth(1).check();

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal((await page.locator('.slot-body strong').allTextContents())[2], otherName);
    assert.equal(await page.locator('.call-row').first().locator('.call-noncovered').inputValue(), '350000');
    assert.equal(await page.locator('.call-row').first().locator('.call-contact').inputValue(), '12/23 박담당');
    assert.equal(await page.locator('.checklist input[type="checkbox"]').nth(1).isChecked(), true);
    await noOverflow(page, '모바일 시트 상태 유지');

    await page.locator('.call-sheet-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'region-gangnam-call-mobile');

    await page.locator('[data-focus-key="copy-note"]').tap();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));

    await page.emulateMedia({ media: 'print' });
    const printState = await page.evaluate(() => ({
      evidence: getComputedStyle(document.querySelector('.evidence-card')).display,
      callSheet: getComputedStyle(document.querySelector('.call-sheet-card')).display,
      printSheet: getComputedStyle(document.querySelector('.print-sheet')).display,
      head: getComputedStyle(document.querySelector('.print-sheet .print-head')).display,
      checklist: getComputedStyle(document.querySelector('.checklist-card')).display,
    }));
    assert.equal(printState.evidence, 'none');
    assert.equal(printState.callSheet, 'none');
    assert.notEqual(printState.printSheet, 'none');
    assert.notEqual(printState.head, 'none');
    assert.notEqual(printState.checklist, 'none');
    await page.emulateMedia({ media: 'screen' });
  });

  await step('모바일 지역 시트: 딥링크 새로고침·뒤로 가기', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.evidence-card');
    assert.equal((await page.textContent('main h1')).trim(), `${bankNote.regionFullName} ${SHEET_NOUN}`);
    await page.locator('.icon-btn').tap();
    await page.waitForSelector('.hero-title');
    assert.equal(new URL(page.url()).hash, '#/');
    await noOverflow(page, '모바일 홈 복귀');
  });

  await step('전국 인용 출처(모바일): 가로 넘침 0·뒤로 가기', async () => {
    await go(page, base, '#/c/services-care-senior');
    await page.waitForSelector('.cite-list');
    await noOverflow(page, '모바일 전국');
    assert.equal(await page.locator('.rank-list').count(), 0);
    assert.ok((await page.locator('.cite-list li').count()) >= 1);
    assert.ok((await page.locator('.question-list li').count()) >= 1);
    await capture(page, 'category-national-mobile');
    await page.locator('.icon-btn').tap();
    await page.waitForSelector('.hero-title');
  });

  await step('방법론(모바일): 가로 넘침 0·섹션 확인', async () => {
    await go(page, base, '#/about');
    await page.waitForSelector('.about-card');
    await noOverflow(page, '모바일 방법론');
    assert.ok((await page.locator('.about-card').count()) >= 12);
    await capture(page, 'about-mobile');
  });

  await step('미측정 지역 딥링크(모바일): 가까운 측정 지역으로 이동', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-yangcheon');
    await page.waitForSelector('.guide-page');
    await noOverflow(page, '모바일 미측정 딥링크');
    await page.locator('.guide-page .nearby-chip').first().tap();
    await page.waitForFunction(
      () => (document.querySelector('.topbar-title')?.textContent ?? '').includes('영등포구') && Boolean(document.querySelector('.evidence-card')),
    );
    assert.match(await page.textContent('.topbar-title'), /영등포구/);
    await noOverflow(page, '모바일 가까운 지역 시트');
  });

  await step('콘솔 에러·경고·페이지 에러·실패 요청 0건 (모바일 전체 흐름)', async () => {
    assert.deepEqual(bucket, [], `콘솔/네트워크 오류:\n${bucket.join('\n')}`);
  });

  await context.close();
}

async function runResilience(browser, base) {
  suite('느린 응답·오류 처리 (page.route 모킹)');

  await step('느린 응답(3초 지연): 스켈레톤 + 지연 안내 배너 → 화면 표시', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.route('**/data/meta.json*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await route.continue();
    });
    const t0 = Date.now();
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.skeleton-card');
    assert.ok((await page.locator('.skeleton-list .skeleton').count()) >= 5, '스켈레톤 자리 표시');
    assert.match(await page.textContent('.loading-message'), /불러오는 중/);
    assert.equal(await page.locator('.delay-banner').isVisible(), false, '처음에는 지연 배너 숨김');
    await page.waitForSelector('.delay-banner:not([hidden])', { timeout: 2500 });
    assert.match(await page.textContent('.delay-banner'), /응답이 조금 늦어지고 있어요/);
    await capture(page, 'slow-skeleton-delay');
    await page.waitForSelector('.hero-title', { timeout: 10000 });
    const elapsed = Date.now() - t0;
    assert.ok(elapsed >= 2500, `3초 지연이 반영돼야 함 (${elapsed}ms)`);
    assert.equal(await page.locator('.skeleton-card').count(), 0, '로딩 화면 제거');
    await ctx.close();
  });

  await step('지역 시트 느린 응답(2초 지연): 스켈레톤 → 지연 배너 → 콘텐츠', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.route('**/data/regions/services-care-senior/seoul-gangnam.json*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    await page.goto(`${base}#/r/services-care-senior/seoul-gangnam`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.skeleton-card');
    await page.waitForSelector('.delay-banner:not([hidden])', { timeout: 2400 });
    await page.waitForSelector('.evidence-card', { timeout: 10000 });
    assert.equal(await page.locator('.skeleton-card').count(), 0);
    await ctx.close();
  });

  await step('서버 오류(HTTP 500): 오류 화면 안내 + 다시 시도로 복구', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    const pattern = '**/data/regions/services-care-senior/seoul-gangnam.json*';
    await page.route(pattern, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"mock 500"}' }));
    await page.goto(`${base}#/r/services-care-senior/seoul-gangnam`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.error-card');
    assert.equal(await page.locator('.error-card').getAttribute('data-error-kind'), 'server');
    assert.match(await page.textContent('.error-card'), /서버에 문제가 생겼어요 \(HTTP 500\)/);
    assert.match(await page.textContent('.error-detail'), /HTTP 500/);
    const retry = page.locator('[data-focus-key="retry"]');
    assert.equal((await retry.textContent()).trim(), '다시 시도');
    await capture(page, 'error-500');
    await noOverflow(page, 'HTTP 500 오류 화면');
    await page.unroute(pattern);
    await retry.click();
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.error-card').count(), 0, '재시도 후 정상 화면');
    await ctx.close();
  });

  await step('오프라인: 연결 끊김 안내 + 다시 시도로 복구', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    await ctx.setOffline(true);
    await page.evaluate(() => {
      location.hash = '#/r/services-care-senior/seoul-gangnam';
    });
    await page.waitForSelector('.error-card');
    assert.equal(await page.locator('.error-card').getAttribute('data-error-kind'), 'offline');
    assert.match(await page.textContent('.error-card'), /인터넷에 연결되어 있지 않아요/);
    await capture(page, 'error-offline');
    await ctx.setOffline(false);
    await page.locator('[data-focus-key="retry"]').click();
    await page.waitForSelector('.evidence-card');
    assert.equal(await page.locator('.error-card').count(), 0);
    await ctx.close();
  });

  await step('네트워크 실패(연결 거부): 오류 화면 안내 + 다시 시도로 복구', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    const pattern = '**/data/regions/services-care-postpartum/seoul-yangcheon.json*';
    await page.route(pattern, (route) => route.abort('connectionrefused'));
    await page.goto(`${base}#/r/services-care-postpartum/seoul-yangcheon`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.error-card');
    assert.equal(await page.locator('.error-card').getAttribute('data-error-kind'), 'timeout');
    assert.match(await page.textContent('.error-card'), /서버 응답이 없거나 네트워크가 끊겼어요/);
    await page.unroute(pattern);
    await page.locator('[data-focus-key="retry"]').click();
    await page.waitForSelector('.evidence-card');
    await ctx.close();
  });
}

async function main() {
  const { base, close } = await startPreview();
  const executablePath = findChromium();
  console.log(`\n돌봄 준비 시트 E2E · ${base}`);
  console.log(`Chromium: ${executablePath}`);
  if (SHOT_DIR) console.log(`스크린샷 폴더: ${SHOT_DIR} (${STAMP})`);

  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    env: launchEnv(),
  });

  try {
    await runDesktop(browser, base);
    await runMobile(browser, base);
    await runResilience(browser, base);
  } finally {
    await browser.close();
    await close();
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`결과: ${passed}/${results.length} 통과 · ${failed.length} 실패`);
  if (failed.length) {
    console.log('\n실패 항목:');
    for (const f of failed) console.log(`  ✗ [${f.suite}] ${f.name}\n    ${String(f.error?.stack ?? f.error).split('\n').slice(0, 6).join('\n    ')}`);
  }
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
