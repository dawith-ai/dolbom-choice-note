// Minimal GenRank API v2 client for the weekly snapshot job.
// - Reads the key from the GENRANK_API_KEY environment variable only.
// - Spaces requests for the per-minute limit (30/min on the contest development key).
// - Retries 429 / 503 / network errors using Retry-After.
// - Keeps a small on-disk ETag cache so unchanged answers can be revalidated with 304.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { API_BASE, REQUEST_INTERVAL_MS } from './config.mjs';

export class GenrankError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'GenrankError';
    this.status = status;
    this.code = code;
  }
}

export class BudgetExceeded extends Error {
  constructor(message) {
    super(message);
    this.name = 'BudgetExceeded';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class GenrankClient {
  constructor(options = {}) {
    const apiKey = options.apiKey ?? process.env.GENRANK_API_KEY ?? '';
    if (!apiKey) throw new Error('GENRANK_API_KEY 환경변수가 필요합니다. (.env.example 참고)');
    this.apiKey = apiKey;
    this.cacheDir = options.cacheDir ?? '.cache/genrank';
    this.minIntervalMs = options.minIntervalMs ?? REQUEST_INTERVAL_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? 6 * 60 * 60 * 1000;
    this.maxSeconds = options.maxSeconds ?? 0;
    this.fresh = options.fresh ?? false;
    this.log = options.log ?? ((line) => process.stderr.write(line + '\n'));

    this.requests = 0;
    this.cacheHits = 0;
    this.lastRequestAt = 0;
    this.startedAt = Date.now();
    this.limits = {};
  }

  remainingSeconds() {
    if (!this.maxSeconds) return Infinity;
    return this.maxSeconds - (Date.now() - this.startedAt) / 1000;
  }

  readLimits(headers) {
    const h = (name) => headers.get(name);
    const next = {
      rateLimit: h('x-ratelimit-limit') ?? this.limits.rateLimit,
      rateRemaining: h('x-ratelimit-remaining') ?? this.limits.rateRemaining,
      rateReset: h('x-ratelimit-reset') ?? this.limits.rateReset,
      quotaDayLimit: h('x-quota-limit') ?? this.limits.quotaDayLimit,
      quotaDayRemaining: h('x-quota-remaining') ?? this.limits.quotaDayRemaining,
      quotaMonthLimit: h('x-quota-month-limit') ?? this.limits.quotaMonthLimit,
      quotaMonthRemaining: h('x-quota-month-remaining') ?? this.limits.quotaMonthRemaining,
    };
    this.limits = next;
  }

  cachePath(url) {
    const key = createHash('sha1').update(url).digest('hex');
    return path.join(this.cacheDir, `${key}.json`);
  }

  async readCache(url) {
    try {
      const raw = await readFile(this.cachePath(url), 'utf8');
      const entry = JSON.parse(raw);
      return entry && entry.url === url ? entry : null;
    } catch {
      return null;
    }
  }

  async writeCache(url, entry) {
    await mkdir(this.cacheDir, { recursive: true });
    await writeFile(this.cachePath(url), JSON.stringify(entry));
  }

  async waitForSlot() {
    const wait = this.lastRequestAt + this.minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
  }

  /**
   * GET a GenRank API path with query params.
   * @returns parsed JSON body
   */
  async get(pathname, params = {}) {
    const url = new URL(API_BASE + pathname);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      url.searchParams.set(key, String(value));
    }
    const urlString = url.toString();

    const cached = this.fresh ? null : await this.readCache(urlString);
    if (cached && Date.now() - cached.fetchedAt < this.cacheTtlMs) {
      this.cacheHits += 1;
      return cached.body;
    }

    let attempt = 0;
    for (;;) {
      attempt += 1;
      if (this.remainingSeconds() <= 0) {
        throw new BudgetExceeded(`time budget (${this.maxSeconds}s) reached before ${pathname}`);
      }
      await this.waitForSlot();

      const headers = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'application/json',
        'User-Agent': 'dolbom-choice-note-snapshot/1.0 (+https://github.com/dawith-ai/dolbom-choice-note)',
      };
      if (cached?.etag) headers['If-None-Match'] = cached.etag;

      this.lastRequestAt = Date.now();
      this.requests += 1;

      let res;
      try {
        res = await fetch(urlString, { headers });
      } catch (error) {
        if (attempt <= 3) {
          this.log(`  network error on ${pathname} (${error.message}); retrying in 5s`);
          await sleep(5000);
          continue;
        }
        throw new GenrankError(`network error: ${error.message}`, 0, 'NETWORK');
      }

      this.readLimits(res.headers);
      const limitNote = `day ${this.limits.quotaDayRemaining ?? '?'}/${this.limits.quotaDayLimit ?? '?'} · month ${this.limits.quotaMonthRemaining ?? '?'}/${this.limits.quotaMonthLimit ?? '?'} · min left ${this.limits.rateRemaining ?? '?'}/${this.limits.rateLimit ?? '?'}`;
      this.log(`GET ${pathname}${url.search} → ${res.status} (${limitNote})`);

      if (res.status === 304 && cached) {
        await this.writeCache(urlString, { ...cached, fetchedAt: Date.now() });
        return cached.body;
      }

      if (res.status === 200) {
        const body = await res.json();
        const etag = res.headers.get('etag');
        await this.writeCache(urlString, { url: urlString, fetchedAt: Date.now(), etag, body });
        return body;
      }

      let payload = null;
      try {
        payload = await res.json();
      } catch {
        /* not JSON */
      }

      if (res.status === 429 || res.status === 503) {
        if (attempt > 5) throw new GenrankError(`HTTP ${res.status}: ${payload?.error ?? ''}`, res.status, payload?.code ?? 'HTTP');
        const retryAfter = Number(payload?.retry_after_seconds ?? res.headers.get('retry-after') ?? 0);
        const waitMs = Math.max(1, Math.ceil(retryAfter || 5)) * 1000 + 1500;
        this.log(`  ${res.status} ${payload?.code ?? ''} · waiting ${Math.round(waitMs / 1000)}s`);
        await sleep(waitMs);
        continue;
      }

      // 400 / 401 / 403 / 404 / 410 / 500 · not retryable
      throw new GenrankError(`HTTP ${res.status} ${payload?.code ?? ''}: ${payload?.error ?? ''}`.trim(), res.status, payload?.code ?? 'HTTP');
    }
  }

  summary() {
    return {
      requests: this.requests,
      cacheHits: this.cacheHits,
      limits: this.limits,
      elapsedSeconds: Math.round((Date.now() - this.startedAt) / 1000),
    };
  }
}
