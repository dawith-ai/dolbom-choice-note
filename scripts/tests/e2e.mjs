#!/usr/bin/env node
// Playwright E2E tests for 돌봄 선택 노트 · 데스크톱(1440×900)와 모바일(375×812).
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
  const extraLibs = ['/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu', '/workspace/.chrome-sz2/lib'].filter((d) => existsSync(d));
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

const TOAST_COPY_OK = '노트를 복사했어요';
const TOAST_COPY_FAIL = '복사에 실패했어요';

async function runDesktop(browser, base) {
  const bucket = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const origin = new URL(base).origin;
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin }).catch(() => {});
  const page = await context.newPage();
  watch(page, bucket);

  suite('데스크톱 1440×900');

  await step('홈: 첫 화면·측정 주·출처·업종 탭·지역 수', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    assert.match(await page.title(), /돌봄 선택 노트/);
    assert.match(await page.textContent('.hero-title'), /AI 6곳이 같은 곳을 말하나/);
    assert.equal((await page.textContent('.week-chip')).trim(), `측정 주 ${meta.weekStart}`);
    assert.equal((await page.textContent('.source-chip')).trim(), '출처: GenRank.com');
    assert.equal(await page.locator('.tab').count(), meta.categories.length);
    assert.equal(await page.locator('.tab').first().getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    const footer = await page.textContent('.source-line');
    assert.ok(footer.includes('출처: GenRank.com') && footer.includes(`측정 주 ${meta.weekStart}`), '푸터 출처·측정 주');
    await noOverflow(page, '홈');
    await capture(page, 'home');
  });

  await step('홈: 첫 화면 히어로에 대상·상황 안내 (접지 않고 보임)', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    const target = (await page.textContent('.hero-target')).trim();
    assert.ok(target.includes('40~50대') && target.includes('보호자') && target.includes('상담 전 비교 노트'), `히어로 대상 문구: ${target}`);
    const lede = (await page.textContent('.hero-lede')).trim();
    assert.ok(lede.includes('광고·지인 소개') && lede.includes('후보 3곳') && lede.includes('질문'), `히어로 상황 문구: ${lede}`);
    const box = await page.locator('.hero-target').boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height < 900, `히어로 대상 문구가 첫 화면 안에 있어야 함 (y=${box?.y})`);
    const titleBox = await page.locator('.hero-title').boundingBox();
    assert.ok(titleBox && titleBox.y < 900, '제목도 첫 화면 안');
    assert.ok(box.y < titleBox.y, '대상 문구가 제목 위에 있어야 함');
  });

  await step('홈 검색: 측정 지역 필터·띄어쓰기·동 이름(일산→고양시)', async () => {
    await page.fill('.search-input', '강남');
    await page.waitForSelector('.region-chip');
    assert.equal(await page.locator('.region-chip').count(), 1);
    assert.equal((await page.textContent('.region-chip-name')).trim(), '강남구');
    assert.match(await page.textContent('.search-count'), /1개 지역/);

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
    assert.equal((await page.locator('.tab').nth(1).getAttribute('aria-selected')), 'true');
    assert.equal((await page.locator('.picker-card .pill').textContent()).trim(), `${catByKey('services-care-homecare').regionCount}개 지역`);
    let active = await activeInfo(page);
    assert.equal(active.key, 'tab-services-care-homecare');
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => document.querySelector('.tab.active')?.textContent?.includes('요양원·요양병원'));
    active = await activeInfo(page);
    assert.equal(active.key, 'tab-services-care-senior');
  });

  await step('지역 노트: 합의 카드·상위 3곳·스냅샷 숫자 일치', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    assert.equal((await page.textContent('main h1')).trim(), `“${bankNote.question.text}”`);
    assert.equal(await page.locator('.candidate').count(), 3);
    const names = await page.locator('.candidate .cand-name').allTextContents();
    assert.deepEqual(names, bankTop.map((c) => c.name));
    const firstCount = (await page.locator('.candidate').first().locator('.consensus-count b').textContent()).trim();
    assert.equal(firstCount, `${bankTop[0].aiCountWeek}곳`);
    const stats = await page.locator('.candidate').first().locator('.cand-stats b').allTextContents();
    assert.equal(stats[0].trim(), `${Math.round(bankTop[0].mentionRate4w * 100)}%`);
    assert.equal(stats[1].trim(), `${bankTop[0].meanRank4w}위`);
    const filled = await page.locator('.slot.filled').count();
    assert.equal(filled, 3);
    const slotNames = await page.locator('.slot-body strong').allTextContents();
    assert.deepEqual(slotNames, bankTop.map((c) => c.name));
    assert.match(await page.textContent('.source-line'), new RegExp(`측정 주 ${bankNote.weekStart}`));
    assert.match(await page.title(), /돌봄 선택 노트/);
    await noOverflow(page, '지역 노트');
    await capture(page, 'region-gangnam');
  });

  await step('지역 노트: 구분 뱃지 (AI 6곳 연속 언급·신규 진입·단독 언급)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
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
    assert.ok(firstBadges.some((t) => t.includes(`AI ${bankNote.models.length}곳 연속 언급 ${streak}주`)), `강남 1위 뱃지: ${firstBadges}`);
    assert.ok(await page.locator('.candidate .badge[data-badge="all-streak"]').count() >= 1);

    await go(page, base, '#/r/services-care-postpartum/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    const newBadge = page.locator('.candidate:has(.badge-new)').first();
    assert.equal((await newBadge.locator('.badge-new').textContent()).trim(), '신규 진입');
    assert.equal((await newBadge.locator('.cand-name').textContent()).trim(), '청담 마리더블레스');
    assert.match(await newBadge.locator('.badge-new').getAttribute('title'), /지난주에는 상위 10곳 밖/);

    await go(page, base, '#/r/services-care-postpartum/yeosu');
    await page.waitForSelector('.consensus-card');
    assert.equal((await page.locator('.candidate .badge-single').first().textContent()).trim(), '단독 언급');
    assert.match(await page.locator('.candidate .badge-single').first().getAttribute('title'), /1곳만/);
    await noOverflow(page, '단독 언급 뱃지');

    // 다음 단계(강남 새로고침 유지)를 위해 강남 노트로 돌아간다
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
  });

  await step('지역 노트: 직접 주소 새로고침 유지', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.candidate').count(), 3);
    assert.equal((await page.textContent('main h1')).trim(), `“${bankNote.question.text}”`);
    await noOverflow(page, '지역 노트 새로고침');
  });

  await step('지역 노트: 후보 빼기→다른 후보 담기→새로고침 유지·포커스 유지', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');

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
    await noOverflow(page, '지역 노트 담기');

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), [bankTop[0].name, bankTop[2].name, otherRowName]);
  });

  await step('지역 노트: 4곳째 담기 제한·전체 빼기 유지·추천 3곳 복원', async () => {
    // 현재 3곳 담김 상태 · 아직 안 담긴 상위 후보(2번째)를 누르면 제한 안내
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
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.slot.filled').count(), 0, '후보를 모두 뺀 상태는 새로고침해도 유지');

    await page.locator('[data-focus-key="reset-picks"]').click();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), bankTop.map((c) => c.name));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal(await page.locator('[data-focus-key="reset-picks"]').count(), 0, '추천 3곳과 같으면 복원 버튼 숨김');
  });

  await step('지역 노트: 저장소가 손상되어도 기본 3곳으로 복구(파싱 예외)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    const key = `dolbom-choice-note:v1:${bankNote.category}:${bankNote.regionSlug}`;
    for (const bad of ['{broken json', 'null', '"string"', JSON.stringify({ picked: ['bogus', 123, null], checks: [42, 'nope'], memos: 'oops' })]) {
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, bad]);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.consensus-card');
      assert.equal(await page.locator('.slot.filled').count(), 3, `손상된 저장값(${bad.slice(0, 16)}) → 기본 3곳`);
      assert.deepEqual(await page.locator('.slot-body strong').allTextContents(), bankTop.map((c) => c.name));
    }
    await page.evaluate((k) => localStorage.removeItem(k), key);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
  });

  await step('지역 노트: 후보 1:1 비교 카드 (2~3곳 나란히 비교·앞선 값 표시)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    await page.waitForSelector('.compare-table');
    assert.equal(await page.locator('.compare-table thead th').count(), 4, '항목 열 + 후보 3곳');
    assert.deepEqual(
      (await page.locator('.compare-table thead .compare-name').allTextContents()).map((t) => t.trim()),
      bankTop.map((c) => c.name),
    );
    assert.ok((await page.locator('.compare-table tbody tr').count()) >= 8, '비교 행 수');
    const row = (label) => page.locator('.compare-table tbody tr').filter({ has: page.locator('th', { hasText: label }) });
    const aiRow = await row('이번 주 언급 AI').locator('td b').allTextContents();
    assert.deepEqual(aiRow.map((t) => t.trim()), bankTop.map((c) => `AI ${bankNote.models.length}곳 중 ${c.aiCountWeek}곳`));
    const rateRow = await row('4주 언급률').locator('td b').allTextContents();
    assert.deepEqual(rateRow.map((t) => t.trim()), bankTop.map((c) => `${Math.round(c.mentionRate4w * 100)}%`));
    const deltaRow = (await row('지난주 대비').locator('td').allTextContents()).join(' | ');
    assert.equal(deltaRow.includes('++'), false, `지난주 대비 표기: ${deltaRow}`);
    assert.ok(deltaRow.includes('▲ +1곳'), `증가 표기: ${deltaRow}`);
    assert.ok((await page.locator('.compare-table td.best').count()) >= 1, '앞선 값 강조');
    assert.ok((await page.locator('.compare-table .badge').count()) >= 1, '비교 표 안의 뱃지');
    await noOverflow(page, '1:1 비교 카드');
    await page.locator('.compare-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'compare-card');

    // 1곳만 남으면 비교 안내만 보여 줌
    await page.locator('.slot.filled .slot-remove').first().click();
    await page.locator('.slot.filled .slot-remove').first().click();
    await page.waitForSelector('.compare-hint');
    assert.equal(await page.locator('.compare-table').count(), 0);
    assert.match(await page.textContent('.compare-hint'), /2곳 이상/);

    await page.locator('[data-focus-key="reset-picks"]').click();
    await page.waitForSelector('.compare-table');
    assert.equal(await page.locator('.slot.filled').count(), 3);
  });

  await step('지역 노트: 장기요양 본인부담금 간이 계산기 (등급·입소/방문·감경·저장)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.ltc-card');
    const amount = async () => (await page.locator('.ltc-amount').textContent()).trim();
    const waitAmount = (text) => page.waitForFunction((t) => document.querySelector('.ltc-amount')?.textContent?.trim() === t, text);
    // 기본: 3등급 시설 입소 81,540 × 30일 × 20% = 489,240원
    assert.equal(await amount(), '489,240원');
    assert.equal(await page.locator('.ltc-amount').getAttribute('data-ltc-copay'), '489240');
    assert.equal(await page.locator('.ltc-breakdown b').getAttribute('data-ltc-base'), '2446200');
    assert.match(await page.textContent('.ltc-card'), /3~5등급은 등급판정위원회/);
    assert.match(await page.textContent('.ltc-card'), /식사재료비\(식대\)/);
    assert.match(await page.textContent('.ltc-card'), /상급침실/);

    // 1등급 시설 → 93,070 × 30 × 20% = 558,420원
    await page.selectOption('#ltc-grade', '1');
    await waitAmount('558,420원');
    // 1등급 재가 방문 → 2,512,900 × 15% = 376,935원
    await page.selectOption('#ltc-type', 'home');
    await waitAmount('376,935원');
    assert.match(await page.textContent('.ltc-breakdown'), /15%/);
    // 60% 감경 → 2,512,900 × 6% = 150,774원
    await page.selectOption('#ltc-reduction', '60');
    await waitAmount('150,774원');
    // 인지지원등급 + 시설 → 대상 아님
    await page.selectOption('#ltc-grade', 'cognition');
    await page.selectOption('#ltc-type', 'facility');
    await page.waitForSelector('.ltc-result.invalid');
    assert.match(await page.textContent('.ltc-warning'), /인지지원등급은 시설급여 대상이 아니에요/);

    // 3등급 재가 방문 일반 → 1,528,200 × 15% = 229,230원으로 저장
    await page.selectOption('#ltc-grade', '3');
    await page.selectOption('#ltc-type', 'home');
    await page.selectOption('#ltc-reduction', 'none');
    await waitAmount('229,230원');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.ltc-card');
    assert.equal(await page.locator('#ltc-grade').inputValue(), '3');
    assert.equal(await page.locator('#ltc-type').inputValue(), 'home');
    assert.equal(await page.locator('#ltc-reduction').inputValue(), 'none');
    assert.equal(await amount(), '229,230원');

    // 미리보기에 계산 결과 포함
    await page.locator('details.note-preview summary').click();
    const preview = await page.locator('details.note-preview pre').textContent();
    assert.ok(preview.includes('장기요양 본인부담금 간이 계산'), '미리보기 장기요양 계산');
    assert.ok(preview.includes('예상 본인부담금 229,230원'), '미리보기 예상 본인부담금');
    assert.ok(preview.includes('비급여'), '미리보기 비급여 안내');
    await page.locator('details.note-preview summary').click();

    // 증빙 스크린샷 (강남 노트의 장기요양 계산기)
    await page.locator('.ltc-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await capture(page, 'region-ltc');
    await noOverflow(page, '장기요양 계산기');

    // 산후조리원 노트에는 장기요양 계산기가 없음
    await go(page, base, '#/r/services-care-postpartum/seoul-yangcheon');
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.ltc-card').count(), 0);
  });

  await step('지역 노트: 같은 주 AI 원문 응답 대조 (합의 수·순위·인용 일치)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.raw-card');
    assert.equal(await page.locator('.raw-verify-summary').getAttribute('data-raw-match'), '3/3');
    assert.match(await page.textContent('.raw-verify-summary'), /원문 응답 대조 3\/3 일치/);
    const checks = page.locator('.raw-check');
    assert.equal(await checks.count(), 3);
    assert.equal(await page.locator('.raw-match.ok').count(), 3);
    assert.equal(await page.locator('.raw-match.bad').count(), 0);
    for (let i = 0; i < 3; i += 1) {
      const counted = (await checks.nth(i).locator('.raw-counted').textContent()).trim();
      assert.equal(counted, `${bankTop[i].aiCountWeek}곳`, '원문에서 다시 센 합의 수');
      const screenText = (await checks.nth(i).locator('.raw-check-nums b').first().textContent()).trim();
      assert.equal(screenText, `${bankTop[i].aiCountWeek}곳`, '화면 합의 수');
    }
    const models = page.locator('.raw-model');
    assert.equal(await models.count(), bankNote.responses.length, '같은 주 원문 응답 6곳');
    for (const m of await page.locator('.raw-meta').allTextContents()) {
      assert.ok(m.includes(`week_start ${bankNote.weekStart}`), `같은 주 응답 표시: ${m.slice(0, 60)}`);
    }
    // 첫 원문 펼쳐 언급 목록·인용 URL·원문 확인
    await models.first().locator('summary').click();
    await page.waitForSelector('.raw-model[open] .raw-text');
    const openModel = models.first();
    const rawText = (await openModel.locator('.raw-text').textContent()).trim();
    assert.ok(rawText.length > 50, '원문 텍스트 길이');
    const first = bankNote.responses[0];
    assert.equal(await openModel.locator('.raw-entities li').count(), first.entities.length, '언급 목록 수');
    const safeCitations = first.citations.filter((c) => c.url && /^https?:\/\//i.test(c.url)).length;
    assert.equal(await openModel.locator('.raw-cites a').count(), safeCitations, '인용 URL 수');
    assert.ok((await openModel.locator('.raw-entities').textContent()).includes(first.entities[0].name), '원문 언급 기관 이름');
    assert.match(await openModel.locator('summary .pill').textContent(), new RegExp(`언급 ${first.entities.length}곳`));
    assert.equal(/[\u2014\u2013\u2015]/.test(await page.textContent('.raw-card')), false, '원문 대조 카드에 긴 줄표 없음');
    await noOverflow(page, '원문 응답 대조');
    await capture(page, 'region-raw');
  });

  await step('지역 노트: 우리 상황으로 원문 근거 찾기 (상황 칩→원문 문장·저장)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.needs-card');
    assert.ok((await page.locator('.need-chip').count()) >= 5, '상황 칩');
    assert.equal(await page.locator('.need-result').count(), 0, '초기에는 상황 미선택');
    // 같은 주 원문 응답에서 직접 센 기대값
    const kw = ['재활', '뇌졸중', '뇌경색', '편마비', '물리치료'];
    const matched = bankNote.responses.filter((r) => r.status === 'ok' && kw.some((k) => r.text.includes(k)));
    await page.locator('.need-chip[data-need-id="rehab"]').click();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.equal(await page.locator('.need-result').getAttribute('data-need-matched'), String(matched.length));
    assert.match(await page.textContent('.need-summary'), new RegExp(`응답 ${matched.length}곳`));
    assert.equal(await page.locator('.need-chip.active').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.need-item').count(), 3);
    for (let i = 0; i < 3; i += 1) {
      const c = bankTop[i];
      const expected = matched.filter((r) => r.entities.some((e) => e.id === c.id)).length;
      const row = page.locator('.need-item').nth(i);
      assert.equal((await row.locator('.need-name').textContent()).trim(), c.name);
      if (expected > 0) {
        assert.match(await row.locator('.need-count').textContent(), new RegExp(`${matched.length}곳 중 ${expected}곳 함께 언급`));
        assert.ok((await row.locator('.need-quote-text').first().textContent()).trim().length > 15, '원문 문장 인용');
      } else {
        assert.match(await row.locator('.need-count').textContent(), /함께 언급 없음/);
      }
    }
    // 다른 상황으로 바꾸면 선택이 갱신된다
    await page.locator('.need-chip[data-need-id="dementia"]').click();
    await page.waitForSelector('.need-result[data-need="dementia"]');
    assert.equal(await page.locator('.need-chip.active').getAttribute('data-need-id'), 'dementia');
    // 재활로 되돌리고 새로고침해도 유지
    await page.locator('.need-chip[data-need-id="rehab"]').click();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.equal(await page.locator('.need-chip.active').getAttribute('data-need-id'), 'rehab');
    await noOverflow(page, '상황별 원문 근거');
    await page.locator('.needs-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await capture(page, 'needs-card');
  });

  await step('지역 노트: 메모·체크리스트 저장, 미리보기 반영, 포커스 유지', async () => {
    await page.locator('.slot-memo').first().fill('면회 규칙 확인 · 상담 12/23');
    await page.locator('.checklist input[type="checkbox"]').first().check();
    let active = await activeInfo(page);
    assert.equal(active.key, 'check-hira', '체크 후 같은 체크박스로 포커스');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.slot-memo').first().inputValue(), '면회 규칙 확인 · 상담 12/23');
    assert.equal(await page.locator('.checklist input[type="checkbox"]').first().isChecked(), true);
    await page.locator('details.note-preview summary').click();
    const preview = await page.locator('details.note-preview pre').textContent();
    assert.ok(preview.includes(bankTop[0].name), '미리보기에 후보 이름');
    assert.ok(preview.includes('메모: 면회 규칙 확인 · 상담 12/23'), '미리보기에 메모');
    assert.ok(preview.includes('[x]'), '미리보기에 체크 상태');
    assert.ok(preview.includes('출처: GenRank.com') && preview.includes(`측정 주 ${bankNote.weekStart}`), '미리보기에 출처·측정 주');
    assert.ok(preview.includes('장기요양 본인부담금 간이 계산') && preview.includes('예상 본인부담금 229,230원'), '미리보기에 장기요양 계산');
  });

  await step('지역 노트: 노트 복사 → 클립보드 내용 검증', async () => {
    await page.locator('[data-focus-key="copy-note"]').click();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(text.includes(`[돌봄 선택 노트] ${bankNote.regionFullName}`), '복사본 제목');
    assert.ok(text.includes(bankTop[0].name), '복사본 후보');
    assert.ok(text.includes('메모: 면회 규칙 확인 · 상담 12/23'), '복사본 메모');
    assert.ok(text.includes('출처: GenRank.com') && text.includes(`측정 주 ${bankNote.weekStart}`), '복사본 출처');
    assert.ok(text.includes('전화 상담 전에 물어볼 것'), '복사본 체크리스트');
    assert.ok(text.includes('장기요양 본인부담금 간이 계산'), '복사본 장기요양 계산');
    assert.ok(text.includes('예상 본인부담금 229,230원'), '복사본 예상 본인부담금');
    assert.ok(text.includes('식사재료비(식대)'), '복사본 비급여 안내');
    assert.ok(text.includes('상황별 원문 근거 (뇌졸중·재활)'), '복사본 상황별 원문 근거');
    assert.ok(text.includes('곳 함께 언급'), '복사본 상황 근거 개수');
  });

  await step('지역 노트: 복사 실패 시 미리보기 자동 열림·글 선택 폴백', async () => {
    // 미리보기를 닫아 둔 상태에서 폴백이 다시 여는지 확인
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
    assert.ok(selection.includes('상담 전 비교 후보 3곳'), '노트 글이 선택되어 있어야 함');
    assert.equal((await activeInfo(page)).tag, 'PRE');
  });

  await step('지역 노트: 인쇄 모드에서 노트·체크리스트·헤더만 표시, 인쇄 버튼 동작', async () => {
    await page.emulateMedia({ media: 'print' });
    const display = await page.evaluate(() => {
      const d = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).display : 'missing';
      };
      return {
        consensus: d('.consensus-card'),
        movers: d('.movers-card'),
        cites: d('.cite-card'),
        compare: d('.compare-card'),
        ltc: d('.ltc-card'),
        needs: d('.needs-card'),
        raw: d('.raw-card'),
        hero: d('.question-hero'),
        topbar: d('.topbar'),
        preview: d('.note-preview'),
        note: d('.note-card'),
        checklist: d('.checklist-card'),
        printHead: d('.print-head'),
        printLtc: d('.print-ltc'),
        memoPrint: d('.slot-memo-print'),
      };
    });
    assert.equal(display.consensus, 'none');
    assert.equal(display.movers, 'none');
    assert.equal(display.cites, 'none');
    assert.equal(display.compare, 'none');
    assert.equal(display.ltc, 'none');
    assert.equal(display.needs, 'none');
    assert.equal(display.raw, 'none');
    assert.equal(display.hero, 'none');
    assert.equal(display.topbar, 'none');
    assert.equal(display.preview, 'none');
    assert.notEqual(display.note, 'none');
    assert.notEqual(display.checklist, 'none');
    assert.notEqual(display.printHead, 'none');
    assert.notEqual(display.printLtc, 'none');
    assert.notEqual(display.memoPrint, 'none');
    const printLtc = await page.textContent('.print-ltc');
    assert.ok(printLtc.includes('장기요양 본인부담금 간이 계산') && printLtc.includes('229,230원'), '인쇄 장기요양 요약');
    const head = await page.textContent('.print-head');
    assert.ok(head.includes(bankNote.regionFullName) && head.includes('출처: GenRank.com') && head.includes(bankNote.weekStart));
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

  await step('지역 노트(산후조리원 양천구): 로드·가까운 지역 노트 이동', async () => {
    await go(page, base, '#/r/services-care-postpartum/seoul-yangcheon');
    await page.waitForSelector('.consensus-card');
    const h1 = await page.textContent('main h1');
    assert.ok(h1.includes('산후조리원'), `질문: ${h1}`);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
    assert.equal(await page.locator('.candidate').count(), 3);
    await noOverflow(page, '양천구 산후조리원 노트');
    const nearby = page.locator('.nearby-card .region-chip');
    assert.ok((await nearby.count()) >= 4, '가까운 지역 노트 칩');
    const targetHref = await nearby.first().getAttribute('href');
    const targetName = (await nearby.first().locator('.region-chip-name').textContent()).trim();
    await nearby.first().click();
    await page.waitForFunction((href) => location.hash === href, targetHref);
    await page.waitForFunction(
      (name) => (document.querySelector('.topbar-title')?.textContent ?? '').includes(name) && Boolean(document.querySelector('.consensus-card')),
      targetName,
    );
    assert.equal(await page.locator('.candidate').count(), 3);
    await noOverflow(page, '가까운 지역 이동');
  });

  await step('경로형 딥링크(/r/...) → 해시 라우트로 열림·새로고침 유지', async () => {
    await page.goto(`${base}r/services-care-senior/seoul-gangnam`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.ok(page.url().includes('#/r/services-care-senior/seoul-gangnam'), `변환된 주소: ${page.url()}`);
    assert.equal((await page.textContent('main h1')).trim(), `“${bankNote.question.text}”`);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.candidate').count(), 3);
  });

  await step('미측정 지역 딥링크(#/r/.../seoul-yangcheon) → 안내·다른 업종 노트 이동', async () => {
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
    await page.waitForSelector('.consensus-card');
    assert.match(await page.textContent('main h1'), /산후조리원/);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
  });

  await step('없는 주소: 지역·업종·라우트 모두 안내 화면(콘솔 오류 없이)', async () => {
    await go(page, base, '#/r/services-care-senior/does-not-exist');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /이 지역 노트가 없어요/);

    await go(page, base, '#/r/no-such-category/seoul-gangnam');
    await page.waitForSelector('.state-card');
    assert.match(await page.textContent('.state-card'), /이 업종의 노트가 없어요/);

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

  await step('전국 흐름: 3개 업종 로드·순위/인용/질문·스냅샷 일치', async () => {
    for (const cat of meta.categories) {
      await go(page, base, `#/c/${cat.key}`);
      await page.waitForSelector('.rank-list');
      assert.match(await page.textContent('main h1'), new RegExp(`${cat.shortName} 전국 흐름`));
      assert.equal(await page.locator('.rank-row').count(), 15);
      assert.ok((await page.locator('.cite-list li').count()) >= 1, `${cat.key} 인용 출처`);
      assert.ok((await page.locator('.question-list li').count()) >= 1, `${cat.key} 질문`);
      assert.equal((await page.textContent('.week-stamp .source-chip')).trim(), '출처: GenRank.com');
      await noOverflow(page, `전국 ${cat.key}`);
      if (cat.key === 'services-care-senior') {
        const snap = JSON.parse(readFileSync(path.join(ROOT, 'public/data/categories/services-care-senior.json'), 'utf8'));
        assert.equal(await page.locator('.question-list li').count(), snap.questions.length);
        const firstRankName = (await page.locator('.rank-row .rank-top strong').first().textContent()).trim();
        assert.equal(firstRankName, snap.rankings[0].name);
        await capture(page, 'category-national');
      }
    }
  });

  await step('방법론·안내: 출처·지표·패널·오류 처리·AI 도구 사용 범위·검증 섹션', async () => {
    await go(page, base, '#/about');
    await page.waitForSelector('.about-card');
    const headings = (await page.locator('.about-card h2').allTextContents()).map((t) => t.trim());
    for (const expected of [
      '데이터 출처와 갱신',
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

  await step('홈: 가로 넘침 0·출처·측정 주·지역 카드·히어로 대상 안내', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    await noOverflow(page, '모바일 홈');
    assert.equal((await page.textContent('.source-chip')).trim(), '출처: GenRank.com');
    assert.equal(await page.locator('.region-chip').count(), catByKey('services-care-senior').regionCount);
    const target = (await page.textContent('.hero-target')).trim();
    assert.ok(target.includes('40~50대') && target.includes('보호자'), `모바일 히어로 대상 문구: ${target}`);
    const box = await page.locator('.hero-target').boundingBox();
    assert.ok(box && box.y + box.height < 812, `모바일 첫 화면 안에 대상 문구 (y=${box?.y})`);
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

  await step('미측정 안내에서 다른 업종 양천구 노트로 이동·가로 넘침 0', async () => {
    await page.locator('.guide-other-link').first().tap();
    await page.waitForSelector('.consensus-card');
    assert.match(await page.textContent('main h1'), /산후조리원/);
    assert.match(await page.textContent('.topbar-title'), /양천구/);
    assert.equal(await page.locator('.candidate').count(), 3);
    await noOverflow(page, '모바일 양천구 산후조리원 노트');
    await capture(page, 'region-yangcheon-pp-mobile');
  });

  await step('모바일 전체 흐름: 검색→강남구 노트→담기/빼기→메모→체크→장기요양 계산→원문 대조→미리보기→복사', async () => {
    await go(page, base, '');
    await page.waitForSelector('.hero-title');
    await page.fill('.search-input', '강남');
    await page.waitForSelector('.region-chip');
    assert.equal((await page.textContent('.region-chip-name')).trim(), '강남구');
    await page.locator('.region-chip').first().tap();
    await page.waitForSelector('.consensus-card');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    await noOverflow(page, '모바일 전체 흐름: 노트');

    // 담기/빼기 터치
    await page.locator('.candidate .pick-btn').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    await page.locator('.candidate .pick-btn').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    await page.waitForSelector('.compare-table');

    // 메모·체크
    await page.locator('.slot-memo').first().fill('목욕 보조·면회 시간 확인');
    await page.locator('.checklist input[type="checkbox"]').first().tap();

    // 장기요양 계산: 1등급 재가 방문 → 2,512,900 × 15% = 376,935원
    await page.selectOption('#ltc-grade', '1');
    await page.selectOption('#ltc-type', 'home');
    await page.waitForFunction(() => document.querySelector('.ltc-amount')?.textContent?.trim() === '376,935원');
    await page.locator('.ltc-card').scrollIntoViewIfNeeded();
    await capture(page, 'mobile-ltc');
    await noOverflow(page, '모바일 전체 흐름: 장기요양 계산');

    // 우리 상황으로 원문 근거 찾기 (터치)
    await page.locator('.needs-card').scrollIntoViewIfNeeded();
    await page.locator('.need-chip[data-need-id="rehab"]').tap();
    await page.waitForSelector('.need-result[data-need="rehab"]');
    assert.equal(await page.locator('.need-item').count(), 3);
    assert.ok((await page.locator('.need-quote-text').first().textContent()).trim().length > 15, '모바일 원문 문장');
    await noOverflow(page, '모바일 전체 흐름: 상황별 근거');

    // 같은 주 AI 원문 응답 대조 펼치기
    await page.locator('.raw-card').scrollIntoViewIfNeeded();
    assert.equal(await page.locator('.raw-verify-summary').getAttribute('data-raw-match'), '3/3');
    await page.locator('.raw-model summary').first().tap();
    await page.waitForSelector('.raw-model[open] .raw-text');
    assert.ok((await page.locator('.raw-model[open] .raw-text').textContent()).length > 50, '모바일 원문 텍스트');
    await noOverflow(page, '모바일 전체 흐름: 원문 대조');

    // 미리보기 → 복사
    await page.locator('details.note-preview summary').tap();
    const preview = await page.locator('details.note-preview pre').textContent();
    assert.ok(preview.includes('메모: 목욕 보조·면회 시간 확인'), '모바일 미리보기 메모');
    assert.ok(preview.includes('예상 본인부담금 376,935원'), '모바일 미리보기 장기요양 계산');
    assert.ok(preview.includes('상황별 원문 근거 (뇌졸중·재활)'), '모바일 미리보기 상황별 원문 근거');
    await page.locator('[data-focus-key="copy-note"]').tap();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copied.includes('[돌봄 선택 노트]'), '모바일 복사본 제목');
    assert.ok(copied.includes(bankTop[0].name), '모바일 복사본 후보');
    assert.ok(copied.includes('메모: 목욕 보조·면회 시간 확인'), '모바일 복사본 메모');
    assert.ok(copied.includes('장기요양 본인부담금 간이 계산'), '모바일 복사본 장기요양 계산');
    assert.ok(copied.includes('예상 본인부담금 376,935원'), '모바일 복사본 예상 본인부담금');
    assert.ok(copied.includes('상황별 원문 근거 (뇌졸중·재활)'), '모바일 복사본 상황별 원문 근거');
    await noOverflow(page, '모바일 전체 흐름: 복사');
    await capture(page, 'mobile-full-flow');
  });

  await step('지역 노트: 담기/빼기/새로고침 유지·메모·체크·인쇄(모바일)', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-gangnam');
    await page.waitForSelector('.consensus-card');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    await noOverflow(page, '모바일 강남 노트');
    await capture(page, 'region-gangnam-mobile');

    // 빼기 → 다른 후보 담기
    await page.locator('.slot.filled .slot-remove').nth(1).tap();
    assert.equal(await page.locator('.slot.filled').count(), 2);
    await page.locator('details.others-card summary').tap();
    await page.waitForSelector('details.others-card[open]');
    const otherName = (await page.locator('.other-row .other-main strong').first().textContent()).trim();
    await page.locator('.other-row .pick-btn').first().tap();
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal((await page.locator('.slot-body strong').allTextContents())[2], otherName);

    // 메모·체크
    await page.locator('.slot-memo').first().fill('목욕 보조 가능 여부 확인');
    await page.locator('.checklist input[type="checkbox"]').nth(1).check();

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal(await page.locator('.slot.filled').count(), 3);
    assert.equal((await page.locator('.slot-body strong').allTextContents())[2], otherName);
    assert.equal(await page.locator('.slot-memo').first().inputValue(), '목욕 보조 가능 여부 확인');
    assert.equal(await page.locator('.checklist input[type="checkbox"]').nth(1).isChecked(), true);
    await noOverflow(page, '모바일 노트 상태 유지');

    // 노트 카드 위치로 스크롤해 스크린샷
    await page.locator('.note-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await capture(page, 'region-gangnam-note-mobile');

    // 복사
    await page.locator('[data-focus-key="copy-note"]').tap();
    await page.waitForSelector('.toast.show');
    assert.match(await page.textContent('.toast'), new RegExp(TOAST_COPY_OK));

    // 인쇄 모드
    await page.emulateMedia({ media: 'print' });
    const printState = await page.evaluate(() => ({
      consensus: getComputedStyle(document.querySelector('.consensus-card')).display,
      note: getComputedStyle(document.querySelector('.note-card')).display,
      head: getComputedStyle(document.querySelector('.print-head')).display,
      checklist: getComputedStyle(document.querySelector('.checklist-card')).display,
    }));
    assert.equal(printState.consensus, 'none');
    assert.notEqual(printState.note, 'none');
    assert.notEqual(printState.head, 'none');
    assert.notEqual(printState.checklist, 'none');
    await page.emulateMedia({ media: 'screen' });
  });

  await step('지역 노트: 딥링크 새로고침·뒤로 가기', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.consensus-card');
    assert.equal((await page.textContent('main h1')).trim(), `“${bankNote.question.text}”`);
    await page.locator('.icon-btn').tap();
    await page.waitForSelector('.hero-title');
    assert.equal(new URL(page.url()).hash, '#/');
    await noOverflow(page, '모바일 홈 복귀');
  });

  await step('전국 흐름(모바일): 가로 넘침 0·뒤로 가기', async () => {
    await go(page, base, '#/c/services-care-senior');
    await page.waitForSelector('.rank-list');
    await noOverflow(page, '모바일 전국');
    assert.ok((await page.locator('.rank-row').count()) === 15);
    assert.ok((await page.locator('.cite-list li').count()) >= 1);
    await capture(page, 'category-national-mobile');
    await page.locator('.icon-btn').tap();
    await page.waitForSelector('.hero-title');
  });

  await step('방법론(모바일): 가로 넘침 0·섹션 확인', async () => {
    await go(page, base, '#/about');
    await page.waitForSelector('.about-card');
    await noOverflow(page, '모바일 방법론');
    assert.ok((await page.locator('.about-card').count()) >= 9);
    await capture(page, 'about-mobile');
  });

  await step('미측정 지역 딥링크(모바일): 가까운 측정 지역으로 이동', async () => {
    await go(page, base, '#/r/services-care-senior/seoul-yangcheon');
    await page.waitForSelector('.guide-page');
    await noOverflow(page, '모바일 미측정 딥링크');
    await page.locator('.guide-page .nearby-chip').first().tap();
    await page.waitForFunction(
      () => (document.querySelector('.topbar-title')?.textContent ?? '').includes('영등포구') && Boolean(document.querySelector('.consensus-card')),
    );
    assert.match(await page.textContent('.topbar-title'), /영등포구/);
    await noOverflow(page, '모바일 가까운 지역 노트');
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

  await step('지역 노트 느린 응답(2초 지연): 스켈레톤 → 지연 배너 → 콘텐츠', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.route('**/data/regions/services-care-senior/seoul-gangnam.json*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    await page.goto(`${base}#/r/services-care-senior/seoul-gangnam`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.skeleton-card');
    await page.waitForSelector('.delay-banner:not([hidden])', { timeout: 2400 });
    await page.waitForSelector('.consensus-card', { timeout: 10000 });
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
    await page.waitForSelector('.consensus-card');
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
    await page.waitForSelector('.consensus-card');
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
    await page.waitForSelector('.consensus-card');
    await ctx.close();
  });
}

async function main() {
  const { base, close } = await startPreview();
  const executablePath = findChromium();
  console.log(`\n돌봄 선택 노트 E2E · ${base}`);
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
