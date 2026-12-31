import type { EventDraft, ExpectationStatus, LovePlan } from '../types/models';
import { getShortCalendarLabel, normalizeDateRange } from './dateUtils';

export const EXPECTATION_LABELS: Record<ExpectationStatus, string> = {
  exceeded: '超出预期',
  met: '达到预期',
  regret: '小遗憾',
};

export function getPlanStats(plan: LovePlan): {
  total: number;
  done: number;
  ratedCount: number;
  avgRating: number;
} {
  const total = plan.items.length;
  const done = plan.items.filter((i) => i.done).length;
  const rated = plan.items.filter((i) => i.rating > 0);
  const avgRating =
    rated.length > 0
      ? Math.round((rated.reduce((sum, i) => sum + i.rating, 0) / rated.length) * 10) / 10
      : 0;
  return { total, done, ratedCount: rated.length, avgRating };
}

/**
 * 将计划转换为「新建事件手账」预填草稿：
 * - 不把清单打星文本硬塞进事件正文（事件内可通过「关联计划」一键跳回原计划看评价）
 * - 自动带入标题、日期、地点、一句话摘要，并把已完成项上附带的小图片顺手带到风景图文里
 */
export function buildEventDraftFromPlan(plan: LovePlan): EventDraft {
  const { startDate, endDate } = normalizeDateRange(plan.targetStartDate, plan.targetEndDate);

  const mediaIds: string[] = [];
  const photoNotes: Record<string, string> = {};
  for (const item of plan.items) {
    if (item.photoMediaId && !mediaIds.includes(item.photoMediaId)) {
      mediaIds.push(item.photoMediaId);
      const caption = item.note?.trim() || item.text;
      if (caption) photoNotes[item.photoMediaId] = caption;
    }
  }

  return {
    journalId: plan.journalId,
    title: plan.title,
    calendarLabel: getShortCalendarLabel({ title: plan.title }),
    startDate: startDate,
    endDate: endDate,
    summary: plan.overallFeedback.trim().slice(0, 80),
    content: '',
    coverMediaId: mediaIds[0],
    mediaIds,
    photoNotes,
    location: plan.location ?? '',
    sourcePlanId: plan.id,
  };
}
