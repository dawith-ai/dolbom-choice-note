// Static snapshot loader. The website only reads JSON files committed to
// public/data — it never calls the GenRank API and never holds the API key.

import type { CategorySnapshot, Meta, RegionNote } from './types';

let dataStamp = '';

function dataBase(): URL {
  return new URL('./data/', document.baseURI);
}

async function fetchJson<T>(relative: string): Promise<T> {
  const url = new URL(relative, dataBase());
  if (dataStamp) url.searchParams.set('v', dataStamp);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`요청 실패 (${res.status})`);
  return (await res.json()) as T;
}

let metaPromise: Promise<Meta> | null = null;

export function loadMeta(): Promise<Meta> {
  if (!metaPromise) {
    metaPromise = fetchJson<Meta>('meta.json').then((meta) => {
      dataStamp = meta.generatedAt.replace(/[^0-9TZ-]/g, '').slice(0, 19);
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

export function sourcePageUrl(meta: Meta): string {
  return meta.sourceUrl;
}
