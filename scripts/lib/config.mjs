// 돌봄 선택 노트 — snapshot collection configuration.
// All figures come from the official GenRank.com API v2 (Korean index).

export const API_BASE = 'https://www.genrank.com/api/v2';
export const SOURCE_NAME = 'GenRank.com';
export const SOURCE_URL = 'https://www.genrank.com/ko-kr';

// Care categories that have regional (region-scoped) questions in GenRank's Korean index.
// Verified 2026-12-21 via GET /regions + GET /categories?language=ko:
//   services-care-senior       52 region questions
//   services-care-homecare     11 region questions
//   services-care-postpartum   52 region questions
export const CATEGORIES = [
  {
    key: 'services-care-senior',
    name: '요양원 및 요양병원',
    shortName: '요양원·요양병원',
    tagline: '부모님께 요양원·요양병원을 처음 알아볼 때',
    emoji: '🏥',
  },
  {
    key: 'services-care-homecare',
    name: '방문요양 및 간병 서비스',
    shortName: '방문요양·간병',
    tagline: '부모님 댁 방문요양·간병을 알아볼 때',
    emoji: '🧑‍⚕️',
  },
  {
    key: 'services-care-postpartum',
    name: '산후조리원 및 산후도우미',
    shortName: '산후조리원·산후도우미',
    tagline: '산후조리원·산후도우미를 비교할 때',
    emoji: '🍼',
  },
];

// Care categories in the same family that have NO regional questions yet
// (regional_questions = 0 in /categories). Measured, shown on the methodology page.
export const NATIONAL_ONLY_KEYS = [
  { key: 'services-care-senior-housing', name: '실버타운' },
  { key: 'services-care-babysitting', name: '베이비시터 및 아이돌봄' },
];

// Panel surfaces used for call accounting in the logs (never shown to users as our metrics).
export const REQUEST_INTERVAL_MS = 2100; // 30 req/min allowed → ~28.5 req/min
export const SNAPSHOT_WEEKS = 4; // history window
