// Static snapshot loader. The website only reads JSON files committed to
// public/data: it never calls the GenRank API and never holds the API key.

import type { CategorySnapshot, Meta, RegionNote } from './types';

export class DataError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DataError';
    this.status = status;
  }
}

let dataStamp = '';

/** 정적 JSON 응답을 기다리는 최대 시간. 넘으면 0번 상태(시간 초과)로 오류 화면을 보여 준다. */
const FETCH_TIMEOUT_MS = 12000;

function dataBase(): URL {
  return new URL(`${import.meta.env.BASE_URL}data/`, window.location.origin);
}

async function fetchJson<T>(relative: string): Promise<T> {
  const url = new URL(relative, dataBase());
  if (dataStamp) url.searchParams.set('v', dataStamp);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url.toString(), { signal: controller.signal });
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      throw new DataError('서버 응답이 없어요 (응답 시간 초과)', 0);
    }
    throw new DataError('네트워크에 연결하지 못했어요', 0);
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) throw new DataError(`요청 실패 (HTTP ${res.status})`, res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new DataError('응답 형식이 올바르지 않아요', res.status);
  }
}

let metaPromise: Promise<Meta> | null = null;

export function loadMeta(): Promise<Meta> {
  if (!metaPromise) {
    metaPromise = fetchJson<Meta>('meta.json').then((meta) => {
      dataStamp = String(meta.generatedAt ?? '').replace(/[^0-9TZ-]/g, '').slice(0, 19);
      return meta;
    });
    metaPromise.catch(() => {
      metaPromise = null;
    });
  }
  return metaPromise;
}

export function loadRegionNote(category: string, slug: string): Promise<RegionNote> {
  return fetchJson<RegionNote>(`regions/${encodeURIComponent(category)}/${encodeURIComponent(slug)}.json`);
}

export function loadCategorySnapshot(key: string): Promise<CategorySnapshot> {
  return fetchJson<CategorySnapshot>(`categories/${encodeURIComponent(key)}.json`);
}
