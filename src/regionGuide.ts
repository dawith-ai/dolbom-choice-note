// 지역 안내 로직: 현재 업종에서 지역 질문이 없는 곳(예: 요양원·요양병원의 양천구)을
// 검색했을 때 막다른 화면 대신 가까운 측정 지역과 그 지역이 측정된 다른 업종으로 잇는다.
// 모든 데이터는 meta.json의 스냅샷 목록(측정된 지역)만 사용한다.

import type { CategoryIndex, Meta, RegionSlim } from './types';

export const SEOUL_SIDO = '서울특별시';

// 서울 25개 자치구의 경계 인접 관계. 끝에 적은 경기도 시 이름은 그 시가 측정 지역일 때만 쓰인다.
export const SEOUL_ADJACENCY: Record<string, string[]> = {
  종로구: ['중구', '서대문구', '은평구', '성북구', '동대문구'],
  중구: ['종로구', '서대문구', '마포구', '용산구', '성동구', '동대문구'],
  용산구: ['중구', '마포구', '성동구', '동작구', '서초구'],
  성동구: ['중구', '용산구', '동대문구', '광진구', '강남구', '서초구'],
  광진구: ['동대문구', '중랑구', '성동구', '강동구', '송파구'],
  동대문구: ['종로구', '성북구', '중랑구', '광진구', '성동구', '중구'],
  중랑구: ['동대문구', '성북구', '노원구', '광진구'],
  성북구: ['종로구', '은평구', '강북구', '노원구', '중랑구', '동대문구'],
  강북구: ['도봉구', '노원구', '성북구', '은평구'],
  도봉구: ['강북구', '노원구'],
  노원구: ['도봉구', '강북구', '성북구', '중랑구'],
  은평구: ['종로구', '서대문구', '강북구', '성북구', '마포구'],
  서대문구: ['종로구', '은평구', '마포구', '중구'],
  마포구: ['서대문구', '은평구', '용산구', '영등포구', '강서구'],
  양천구: ['강서구', '구로구', '영등포구'],
  강서구: ['양천구', '구로구', '영등포구', '마포구'],
  구로구: ['양천구', '강서구', '영등포구', '금천구', '광명시'],
  금천구: ['구로구', '영등포구', '관악구', '안양시'],
  영등포구: ['양천구', '구로구', '금천구', '동작구', '용산구', '마포구', '강서구'],
  동작구: ['영등포구', '관악구', '서초구', '용산구'],
  관악구: ['동작구', '금천구', '서초구', '과천시'],
  서초구: ['동작구', '관악구', '강남구', '용산구', '성동구'],
  강남구: ['서초구', '송파구', '강동구', '성동구'],
  송파구: ['강남구', '강동구', '광진구', '성동구'],
  강동구: ['송파구', '강남구', '광진구', '하남시'],
};

const SEOUL_DISTRICTS = Object.keys(SEOUL_ADJACENCY);

function bareName(name: string): string {
  return name.replace(/(구|시|군)$/, '');
}

export function normalizeQuery(raw: string): string {
  return raw.replace(/\s+/g, '').trim().toLowerCase();
}

function seoulDistrictFromQuery(q: string): string | null {
  if (q.length < 2) return null;
  for (const name of SEOUL_DISTRICTS) {
    if (q === name.toLowerCase()) return name;
  }
  let best: { name: string; score: number } | null = null;
  for (const name of SEOUL_DISTRICTS) {
    const bare = bareName(name);
    if (bare.length < 2) continue;
    let score = 0;
    if (q === bare) score = 100;
    else if (q.includes(name)) score = 80;
    else if (q.includes(bare)) score = 60 + bare.length;
    if (score > 0 && (!best || score > best.score)) best = { name, score };
  }
  return best?.name ?? null;
}

export interface NearbyRegion {
  region: RegionSlim;
  relation: string;
  hops: number;
}

export interface OtherCategoryNote {
  categoryKey: string;
  categoryShortName: string;
  categoryEmoji: string;
  region: RegionSlim;
}

export interface RegionGuide {
  displayName: string;
  sidoName: string | null;
  /** 현재 업종에서 고를 수 있는 가까운 측정 지역 (가까운 순) */
  nearby: NearbyRegion[];
  /** 같은 지역이 측정된 다른 업종의 노트 */
  otherCategoryNotes: OtherCategoryNote[];
  /** 다른 업종에서라도 측정된 적 있는 지역인지 */
  knownFromOtherCategory: boolean;
}

function seoulHops(start: string): Map<string, number> {
  const dist = new Map<string, number>([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = dist.get(cur) ?? 0;
    for (const nb of SEOUL_ADJACENCY[cur] ?? []) {
      if (dist.has(nb)) continue;
      dist.set(nb, d + 1);
      if (SEOUL_ADJACENCY[nb]) queue.push(nb);
    }
  }
  return dist;
}

export function nearbyRegionsInCategory(
  meta: Meta,
  categoryKey: string,
  target: { name: string; sidoName: string; slug?: string },
): NearbyRegion[] {
  const cat = meta.categories.find((c) => c.key === categoryKey);
  if (!cat) return [];
  const pool = cat.regions.filter((r) => r.slug !== target.slug);
  const byName = (a: NearbyRegion, b: NearbyRegion) => a.hops - b.hops || a.region.name.localeCompare(b.region.name, 'ko');

  if (target.sidoName === SEOUL_SIDO && SEOUL_ADJACENCY[target.name]) {
    const hops = seoulHops(target.name);
    const ranked: NearbyRegion[] = [];
    const rest: NearbyRegion[] = [];
    for (const region of pool) {
      const hop = hops.get(region.name);
      if (hop !== undefined) {
        ranked.push({ region, hops: hop, relation: hop === 1 ? '인접' : hop === 2 ? '가까운 곳' : '서울' });
      } else {
        rest.push({ region, hops: 99, relation: region.sidoName === SEOUL_SIDO ? '서울' : '전국' });
      }
    }
    ranked.sort(byName);
    rest.sort((a, b) => a.region.name.localeCompare(b.region.name, 'ko'));
    return [...ranked, ...rest].slice(0, 10);
  }

  const sameSido: NearbyRegion[] = pool
    .filter((r) => r.sidoName === target.sidoName)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    .map((region) => ({ region, hops: 1, relation: '같은 시·도' }));
  const others: NearbyRegion[] = pool
    .filter((r) => r.sidoName !== target.sidoName)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    .map((region) => ({ region, hops: 99, relation: '전국' }));
  return [...sameSido, ...others].slice(0, 10);
}

interface RegionHit {
  region: RegionSlim;
  categories: CategoryIndex[];
}

function regionIndex(meta: Meta): RegionHit[] {
  const map = new Map<string, RegionHit>();
  for (const cat of meta.categories) {
    for (const region of cat.regions) {
      const existing = map.get(region.slug);
      if (existing) existing.categories.push(cat);
      else map.set(region.slug, { region, categories: [cat] });
    }
  }
  return [...map.values()];
}

function matchRegionByQuery(q: string, entries: RegionHit[]): RegionHit | null {
  if (!q) return null;
  for (const entry of entries) {
    const names = [entry.region.name, entry.region.fullName, bareName(entry.region.name)].map((n) => normalizeQuery(n));
    if (names.includes(q)) return entry;
  }
  if (q.length < 2) return null;
  let best: { hit: RegionHit; score: number } | null = null;
  for (const entry of entries) {
    const bare = normalizeQuery(bareName(entry.region.name));
    if (bare.length < 2) continue;
    let score = 0;
    if (q.includes(bare)) score = 50 + bare.length;
    else if (bare.includes(q)) score = 40 + q.length;
    if (score > 0 && (!best || score > best.score)) best = { hit: entry, score };
  }
  return best?.hit ?? null;
}

function buildGuide(
  meta: Meta,
  categoryKey: string,
  hit: RegionHit | null,
  fallbackName: string,
  fallbackSido: string | null,
): RegionGuide {
  if (hit) {
    const otherCategoryNotes: OtherCategoryNote[] = hit.categories
      .filter((c) => c.key !== categoryKey)
      .map((c) => ({
        categoryKey: c.key,
        categoryShortName: c.shortName,
        categoryEmoji: c.emoji,
        region: hit.region,
      }));
    return {
      displayName: hit.region.name,
      sidoName: hit.region.sidoName,
      nearby: nearbyRegionsInCategory(meta, categoryKey, {
        name: hit.region.name,
        sidoName: hit.region.sidoName,
        slug: hit.region.slug,
      }),
      otherCategoryNotes,
      knownFromOtherCategory: otherCategoryNotes.length > 0,
    };
  }
  return {
    displayName: fallbackName,
    sidoName: fallbackSido,
    nearby: nearbyRegionsInCategory(meta, categoryKey, { name: fallbackName, sidoName: fallbackSido ?? '' }),
    otherCategoryNotes: [],
    knownFromOtherCategory: false,
  };
}

/** 검색어로 측정되지 않은 지역 안내를 만든다. 지역으로 알아볼 수 없으면 null. */
export function guideForQuery(meta: Meta, categoryKey: string, rawQuery: string): RegionGuide | null {
  const q = normalizeQuery(rawQuery);
  if (!q) return null;
  const hit = matchRegionByQuery(q, regionIndex(meta));
  if (hit) return buildGuide(meta, categoryKey, hit, hit.region.name, hit.region.sidoName);
  const district = seoulDistrictFromQuery(q);
  if (district) return buildGuide(meta, categoryKey, null, district, SEOUL_SIDO);
  return null;
}

/** 슬러그(예: seoul-yangcheon)로 측정되지 않은 지역 안내를 만든다. 어디에서도 측정되지 않은 슬러그면 null. */
export function guideForSlug(meta: Meta, categoryKey: string, slug: string): RegionGuide | null {
  const hit = regionIndex(meta).find((e) => e.region.slug === slug) ?? null;
  if (!hit) return null;
  return buildGuide(meta, categoryKey, hit, hit.region.name, hit.region.sidoName);
}
