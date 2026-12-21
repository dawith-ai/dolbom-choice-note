// Snapshot data shapes: written by scripts/snapshot.mjs into public/data.
// Generated from the official GenRank.com API v2 (Korean index).

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  weight: number;
  effectiveFrom?: string | null;
}

export interface PerModelStats {
  modelId: string;
  rankWeek: number | null;
  mentions4w: number;
  trials4w: number;
  meanRank4w: number | null;
  mentionedPrev: boolean | null;
}

export interface WeeklyPoint {
  weekStart: string;
  aiCount: number | null;
  avgRank: number | null;
  inTop10: boolean;
}

export interface Candidate {
  id: string;
  name: string;
  aiCountWeek: number;
  aiCountPrev: number | null;
  deltaAiCount: number | null;
  prevInTop10: boolean;
  newInTop10: boolean;
  aiCount4w: number;
  mentions4w: number;
  trials4w: number;
  mentionRate4w: number | null;
  meanRank4w: number | null;
  avgRankWeek: number | null;
  bestRankWeek: number | null;
  consensus: 'all' | 'most' | 'half' | 'few' | 'none';
  perModel: PerModelStats[];
  weekly: WeeklyPoint[];
}

export interface Citation {
  domain: string;
  type: string | null;
  responses: number;
  models: string[];
  url: string | null;
  title: string | null;
}

export interface BriefCandidate {
  id: string;
  name: string;
  aiCountWeek: number;
  aiCountPrev: number | null;
  deltaAiCount: number | null;
  newInTop10: boolean;
}

export interface RawResponseEntity {
  id: string;
  name: string;
  rank: number | null;
}

export interface RawResponseCitation {
  url: string | null;
  domain: string | null;
  title: string | null;
  type: string | null;
}

/** 같은 주 GenRank API v2 `/questions/{slug}/results` 응답의 AI 원문 한 건. */
export interface RawResponse {
  modelId: string;
  status: string;
  weekStart: string;
  measuredAt: string | null;
  route: string | null;
  text: string;
  truncated: boolean;
  entities: RawResponseEntity[];
  citations: RawResponseCitation[];
}

export interface RegionNote {
  category: string;
  regionId: string;
  regionSlug: string;
  regionName: string;
  regionFullName: string;
  sidoName: string;
  weekStart: string;
  methodologyVersion: string | null;
  question: {
    slug: string;
    text: string;
    intent: string | null;
    rankScore: number | null;
    naverPcSignals: number | null;
    gate: { published: boolean; entities: number; weeks: number } | null;
    weeksMeasured: number | null;
  };
  models: ModelInfo[];
  entityCount: number;
  candidates: Candidate[];
  topCandidates: string[];
  citations: Citation[];
  citationsSummary: { domains: number; citedModels: number };
  movers: {
    up: BriefCandidate[];
    down: BriefCandidate[];
    newToTop10: BriefCandidate[];
  };
  responsesSummary: { modelId: string; status: string; entityCount: number; citationCount: number }[];
  /** 같은 측정 주의 AI 원문 응답 6곳 (원문·언급 목록·인용 URL). */
  responses: RawResponse[];
}

export interface CitationAnswer {
  modelId: string;
  asked: number;
  answers: number;
  citedAnswers: number;
}

export interface CitationType {
  type: string;
  byModel: { modelId: string; responses: number }[];
}

export interface CitationDomain {
  domain: string;
  type: string;
  responses: number;
  questions: number;
  models: number;
  byModel: { modelId: string; responses: number; questions: number; answers: number }[];
  urls: { url: string; title: string; responses: number }[];
}

export interface DomainDelta {
  domain: string;
  type: string | null;
  responses: number;
  delta?: number | null;
}

export interface CategorySnapshot {
  key: string;
  name: string;
  nameEn: string | null;
  weekStart: string;
  questions: {
    slug: string;
    text: string;
    intent: string | null;
    rankScore: number | null;
    naverPcSignals: number | null;
    weeksMeasured: number | null;
  }[];
  citations: {
    weekStart: string;
    weeks: string[];
    answers: CitationAnswer[];
    types: CitationType[];
    domains: CitationDomain[];
  };
  citationMovers: {
    prevWeekStart: string | null;
    newDomains: DomainDelta[];
    up: DomainDelta[];
    down: DomainDelta[];
    dropped: DomainDelta[];
  };
  rankings: { rank: number; previousRank: number | null; name: string; id: string; slug: string; score: number | null }[];
  history: {
    weeks: { weekStart: string; methodologyVersion: string | null }[];
    entities: { id: string; name: string; currentRank: number | null; ranks: (number | null)[] }[];
  };
  brandCount: number | null;
  regionalQuestionCount: number | null;
}

export interface RegionSlim {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  sidoName: string;
  questionText: string;
  entityCount: number;
  topName: string | null;
  topAiCount: number | null;
  topMentionRate: number | null;
}

export interface CategoryIndex {
  key: string;
  name: string;
  shortName: string;
  nameEn: string | null;
  tagline: string;
  emoji: string;
  nationalQuestionCount: number;
  brandCount: number | null;
  regionCount: number;
  leaders: { rank: number; name: string; previousRank: number | null }[];
  topDomains: { domain: string; type: string; responses: number }[];
  regions: RegionSlim[];
}

export interface Meta {
  source: string;
  sourceUrl: string;
  apiVersion: string;
  generatedAt: string;
  weekStart: string;
  weekEnd: string;
  methodologyVersion: string | null;
  modelsRegional: ModelInfo[];
  modelsNational: ModelInfo[];
  categories: CategoryIndex[];
  nationalOnly: { key: string; name: string; nationalQuestions: number | null; regionalQuestions: number | null; brands: number | null; note: string }[];
  regionCount: number;
  movers: {
    category: string;
    regionSlug: string;
    regionName: string;
    name: string;
    aiCountWeek: number;
    aiCountPrev: number | null;
    deltaAiCount: number;
    newInTop10: boolean;
  }[];
  collection?: {
    requests: number;
    cacheHits: number;
    limits: Record<string, string | undefined>;
    elapsedSeconds: number;
  };
}
