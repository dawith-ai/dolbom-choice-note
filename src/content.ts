// Static, curated copy: phone-call checklists and the plain-language about text.
// None of the numbers here come from this file — every figure on the site is
// rendered from the weekly GenRank snapshot JSON.

import type { Candidate, RegionNote } from './types';
import { fmtPct, fmtRank } from './ui';

export interface ChecklistItem {
  id: string;
  text: string;
  link?: { label: string; url: string };
}

export interface CategoryContent {
  checklist: ChecklistItem[];
  askQuestions: string[];
}

export const CATEGORY_CONTENT: Record<string, CategoryContent> = {
  'services-care-senior': {
    checklist: [
      { id: 'hira', text: '건강보험심사평가원의 요양병원 평가 등급(적정성 평가)을 확인했나요?', link: { label: '건강보험심사평가원', url: 'https://www.hira.or.kr' } },
      { id: 'ltc', text: '국민건강보험공단 장기요양기관(요양원)으로 지정된 곳인지 확인했나요?', link: { label: '장기요양기관 찾기', url: 'https://www.longtermcare.or.kr' } },
      { id: 'need', text: '지금 필요한 케어(재활·치매·암·노인성 질환)를 이곳이 다루는지 물었나요?' },
      { id: 'cost', text: '입원비·간병비·식대 등 비급여까지 한 달 총액이 얼마인지, 추가 비용은 없는지 물었나요?' },
      { id: 'staff', text: '의사·간호사·요양보호사 인력 수와 야간 근무 배치를 확인했나요?' },
      { id: 'visit', text: '집·가족과의 거리, 면회·외출 규칙을 확인하고 직접 방문해 위생·식사를 봤나요?' },
      { id: 'contract', text: '계약 기간, 퇴원·환불 조건, 진료 기록을 받을 수 있는지 확인했나요?' },
    ],
    askQuestions: [
      '○○의 요양병원 평가 등급은 몇 등급인가요?',
      '어머니의 뇌졸중 재활(또는 치매) 환자를 지금 받을 수 있나요? 대기 기간은 얼마나 걸리나요?',
      '입원비·간병비·식대까지 한 달 총비용은 얼마이고, 추가로 내는 비급여 항목이 있나요?',
    ],
  },
  'services-care-homecare': {
    checklist: [
      { id: 'ltc', text: '장기요양기관으로 지정된 곳이고, 장기요양 등급 판정이 있어야 이용할 수 있다는 걸 확인했나요?', link: { label: '장기요양기관 찾기', url: 'https://www.longtermcare.or.kr' } },
      { id: 'staff', text: '방문하는 요양보호사·간병인의 자격과 경력, 담당자가 바뀔 때 어떻게 되는지 물었나요?' },
      { id: 'hours', text: '1회 방문 시간, 하루·한 달 이용 횟수와 본인부담금이 얼마인지 확인했나요?' },
      { id: 'scope', text: '어떤 급여(방문요양·방문간호·복지용구)를 제공하는지, 안 되는 것은 무엇인지 물었나요?' },
      { id: 'cover', text: '담당자가 아플 때 대체 인력이 오는지, 휴일·야간도 가능한지 확인했나요?' },
      { id: 'business', text: '사업자 정보·센터 위치와 실제 이용자 후기를 확인했나요?' },
      { id: 'visit', text: '직접 센터를 방문해 상담하고, 어머니의 상태(치매·거동)를 구체적으로 설명했나요?' },
    ],
    askQuestions: [
      '어머니가 장기요양 3등급인데, 방문요양을 주 몇 회·몇 시간까지 이용할 수 있나요?',
      '본인부담금은 월 얼마 정도이고, 급여 외 추가 비용은 있나요?',
      '담당 요양보호사를 바꿀 수 있나요? 치매 어르신 경험이 있는 분이 오시나요?',
    ],
  },
  'services-care-postpartum': {
    checklist: [
      { id: 'license', text: '시설 신고·사업자 정보를 확인했나요?' },
      { id: 'cost', text: '기본 이용료에 포함되지 않는 항목(식대·마사지·추가 시술·용품)은 없는지 확인했나요?' },
      { id: 'refund', text: '중도 퇴소·환불 규정과 계약금·위약금 조건을 확인했나요?' },
      { id: 'staff', text: '신생아실·산모실 인력과 교대 근무, 아기 관리 방식을 물었나요?' },
      { id: 'visit', text: '면회·외출 규칙, 방역 기준, 집과의 거리를 확인했나요?' },
      { id: 'admin', text: '산후도우미 이용 시에는 본인부담금과 신청 절차(행정복지센터)를 확인했나요?' },
      { id: 'contract', text: '예약금·잔금 일정과 계약서 내용을 꼼꼼히 봤나요?' },
    ],
    askQuestions: [
      '2주 이용 기준 총비용과 별도로 내야 하는 비용은 무엇인가요?',
      '신생아 1명당 관리 인력은 몇 명이고, 밤 시간에도 같은 기준인가요?',
      '중도 퇴소하면 환불은 어떻게 되나요?',
    ],
  },
};

export function checklistFor(category: string): CategoryContent {
  return CATEGORY_CONTENT[category] ?? { checklist: [], askQuestions: [] };
}

export interface StoredNote {
  picked: string[];
  checks: string[];
}

export function storageKey(note: RegionNote): string {
  return `dolbom-choice-note:v1:${note.category}:${note.regionSlug}`;
}

export function loadNote(note: RegionNote): StoredNote {
  const fallback: StoredNote = { picked: [...note.topCandidates], checks: [] };
  try {
    const raw = localStorage.getItem(storageKey(note));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredNote>;
    const validIds = new Set(note.candidates.map((c) => c.id));
    const picked = Array.isArray(parsed.picked) ? parsed.picked.filter((id) => validIds.has(id)).slice(0, 3) : [];
    const checks = Array.isArray(parsed.checks) ? parsed.checks.filter((x): x is string => typeof x === 'string') : [];
    return { picked: picked.length ? picked : fallback.picked, checks };
  } catch {
    return fallback;
  }
}

export function saveNote(note: RegionNote, value: StoredNote): void {
  try {
    localStorage.setItem(storageKey(note), JSON.stringify(value));
  } catch {
    /* private mode or storage full — the note still works for this visit */
  }
}

export function candidateLine(c: Candidate, index: number, modelCount = 6): string {
  const ai = `이번 주 AI ${modelCount}곳 중 ${c.aiCountWeek}곳 언급`;
  const rate = c.mentionRate4w === null ? '' : ` · 4주 언급률 ${fmtPct(c.mentionRate4w)}(${c.mentions4w}/${c.trials4w})`;
  const rank = c.meanRank4w === null ? '' : ` · 4주 평균 ${fmtRank(c.meanRank4w)}`;
  return `${index + 1}. ${c.name} — ${ai}${rate}${rank}`;
}

export function buildNoteText(note: RegionNote, picked: Candidate[], checks: string[]): string {
  const content = checklistFor(note.category);
  const lines: string[] = [];
  lines.push(`[돌봄 선택 노트] ${note.regionFullName} · ${note.question.text}`);
  lines.push(`측정 주 ${note.weekStart} · 출처: GenRank.com`);
  lines.push('');
  lines.push('상담 전 비교 후보 3곳');
  if (picked.length === 0) {
    lines.push('- 아직 담은 후보가 없어요.');
  } else {
    picked.forEach((c, i) => lines.push(candidateLine(c, i, note.models.length)));
  }
  lines.push('');
  lines.push('전화 상담 전에 물어볼 것');
  content.checklist.forEach((item, i) => {
    const mark = checks.includes(item.id) ? '[x]' : '[ ]';
    lines.push(`${i + 1}. ${mark} ${item.text}`);
  });
  lines.push('');
  lines.push('물어볼 질문 예시');
  content.askQuestions.forEach((q) => lines.push(`- ${q.replace('○○', picked[0]?.name ?? '○○')}`));
  lines.push('');
  lines.push('※ AI 추천은 품질·의료 수준 평가가 아니며 광고가 아닙니다. 실제 선택은 방문·상담·공식 정보 확인으로 하세요.');
  lines.push('※ 합의 수·4주 언급률·평균 순위는 GenRank.com 원수치로부터 계산한 우리 지표입니다. (측정 주 ' + note.weekStart + (note.methodologyVersion ? `, 방법론 v${note.methodologyVersion}` : '') + ')');
  return lines.join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea fallback */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
