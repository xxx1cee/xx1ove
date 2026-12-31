import type {
  AnniversaryItem,
  AppSettings,
  JournalBook,
  JournalEvent,
  LoveLetter,
  LovePlan,
  QuickNote,
} from '../types/models';
import { DEFAULT_SETTINGS, normalizeSettings, resolveJournalId } from './db';

export interface MergeableDataset {
  settings: AppSettings;
  events: JournalEvent[];
  plans: LovePlan[];
  notes: QuickNote[];
  letters: LoveLetter[];
}

export interface MergeResultSummary {
  merged: MergeableDataset;
  addedEvents: number;
  updatedEvents: number;
  addedPlans: number;
  updatedPlans: number;
  addedNotes: number;
  addedLetters: number;
  skippedDuplicates: number;
}

function remapId(id: string | undefined, remap: Map<string, string>): string | undefined {
  if (!id) return id;
  return remap.get(id) ?? id;
}

export function remapEventMedia(
  ev: JournalEvent,
  mediaIdRemap: Map<string, string>,
): JournalEvent {
  if (mediaIdRemap.size === 0) return ev;
  const nextMediaIds = Array.from(
    new Set(ev.mediaIds.map((id) => mediaIdRemap.get(id) ?? id)),
  );
  const nextPhotoNotes: Record<string, string> = {};
  if (ev.photoNotes) {
    for (const [k, v] of Object.entries(ev.photoNotes)) {
      const mapped = mediaIdRemap.get(k) ?? k;
      if (!nextPhotoNotes[mapped] || v.trim().length > nextPhotoNotes[mapped].trim().length) {
        nextPhotoNotes[mapped] = v;
      }
    }
  }
  return {
    ...ev,
    coverMediaId: remapId(ev.coverMediaId, mediaIdRemap),
    mediaIds: nextMediaIds,
    photoNotes: nextPhotoNotes,
  };
}

export function remapPlanMedia(
  plan: LovePlan,
  mediaIdRemap: Map<string, string>,
): LovePlan {
  if (mediaIdRemap.size === 0) return plan;
  return {
    ...plan,
    items: plan.items.map((item) => ({
      ...item,
      photoMediaId: remapId(item.photoMediaId, mediaIdRemap),
    })),
  };
}

export function remapNoteMedia(
  note: QuickNote,
  mediaIdRemap: Map<string, string>,
): QuickNote {
  if (mediaIdRemap.size === 0 || !note.photoMediaId) return note;
  return {
    ...note,
    photoMediaId: remapId(note.photoMediaId, mediaIdRemap),
  };
}

function eventFingerprint(ev: JournalEvent): string {
  return [
    resolveJournalId(ev.journalId),
    ev.startDate,
    ev.endDate,
    ev.title.trim(),
    ev.summary.trim(),
    ev.content.trim(),
  ].join('||');
}

function planFingerprint(plan: LovePlan): string {
  return [
    resolveJournalId(plan.journalId),
    plan.targetStartDate,
    plan.targetEndDate,
    plan.title.trim(),
    (plan.location ?? '').trim(),
  ].join('||');
}

function noteFingerprint(note: QuickNote): string {
  return [
    resolveJournalId(note.journalId),
    note.createdAt,
    note.content.trim(),
    note.photoMediaId ?? '',
  ].join('||');
}

function letterFingerprint(letter: LoveLetter): string {
  return [
    resolveJournalId(letter.journalId),
    letter.createdAt,
    letter.title.trim(),
    letter.content.trim(),
  ].join('||');
}

function mergeJournals(
  localJournals: JournalBook[],
  incomingJournals: JournalBook[],
  mediaIdRemap: Map<string, string>,
): JournalBook[] {
  const byId = new Map<string, JournalBook>();
  for (const j of localJournals) byId.set(j.id, j);
  for (const raw of incomingJournals) {
    const j: JournalBook = {
      ...raw,
      coverMediaId: remapId(raw.coverMediaId, mediaIdRemap),
    };
    if (!byId.has(j.id)) {
      byId.set(j.id, j);
    }
  }
  return Array.from(byId.values());
}

function mergeAnniversaries(
  localList: AnniversaryItem[],
  incomingList: AnniversaryItem[],
): AnniversaryItem[] {
  const byId = new Map<string, AnniversaryItem>();
  const fingerprints = new Set<string>();
  for (const a of localList) {
    byId.set(a.id, a);
    fingerprints.add(`${a.label.trim()}|${a.date}|${a.mode}`);
  }
  for (const a of incomingList) {
    const fp = `${a.label.trim()}|${a.date}|${a.mode}`;
    if (byId.has(a.id) || fingerprints.has(fp)) continue;
    byId.set(a.id, a);
    fingerprints.add(fp);
  }
  return Array.from(byId.values());
}

/**
 * 智能合并两份手账数据集：
 * - 同 ID：保留 updatedAt 更新的版本（相同时间视为重复跳过）
 * - 不同 ID 但内容指纹完全一致：自动去重只保留一份
 * - 缺失的新条目与新手账本：安全合并加入
 */
export function mergeBackupDatasets(
  local: MergeableDataset,
  incoming: MergeableDataset,
  mediaIdRemap: Map<string, string> = new Map(),
): MergeResultSummary {
  let addedEvents = 0;
  let updatedEvents = 0;
  let addedPlans = 0;
  let updatedPlans = 0;
  let addedNotes = 0;
  let addedLetters = 0;
  let skippedDuplicates = 0;

  // 1. Events
  const eventMap = new Map<string, JournalEvent>();
  const eventFps = new Set<string>();
  for (const ev of local.events) {
    eventMap.set(ev.id, ev);
    eventFps.add(eventFingerprint(ev));
  }
  for (const rawEv of incoming.events) {
    const ev = remapEventMedia(rawEv, mediaIdRemap);
    const existing = eventMap.get(ev.id);
    if (existing) {
      if ((ev.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        eventMap.set(ev.id, ev);
        updatedEvents += 1;
      } else {
        skippedDuplicates += 1;
      }
      continue;
    }
    const fp = eventFingerprint(ev);
    if (eventFps.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    eventMap.set(ev.id, ev);
    eventFps.add(fp);
    addedEvents += 1;
  }

  // 2. Plans
  const planMap = new Map<string, LovePlan>();
  const planFps = new Set<string>();
  for (const p of local.plans) {
    planMap.set(p.id, p);
    planFps.add(planFingerprint(p));
  }
  for (const rawPlan of incoming.plans) {
    const p = remapPlanMedia(rawPlan, mediaIdRemap);
    const existing = planMap.get(p.id);
    if (existing) {
      if ((p.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        planMap.set(p.id, p);
        updatedPlans += 1;
      } else {
        skippedDuplicates += 1;
      }
      continue;
    }
    const fp = planFingerprint(p);
    if (planFps.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    planMap.set(p.id, p);
    planFps.add(fp);
    addedPlans += 1;
  }

  // 3. Notes
  const noteMap = new Map<string, QuickNote>();
  const noteFps = new Set<string>();
  for (const n of local.notes) {
    noteMap.set(n.id, n);
    noteFps.add(noteFingerprint(n));
  }
  for (const rawNote of incoming.notes) {
    const n = remapNoteMedia(rawNote, mediaIdRemap);
    const existing = noteMap.get(n.id);
    if (existing) {
      if ((n.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        noteMap.set(n.id, n);
      } else {
        skippedDuplicates += 1;
      }
      continue;
    }
    const fp = noteFingerprint(n);
    if (noteFps.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    noteMap.set(n.id, n);
    noteFps.add(fp);
    addedNotes += 1;
  }

  // 4. Letters
  const letterMap = new Map<string, LoveLetter>();
  const letterFps = new Set<string>();
  for (const l of local.letters) {
    letterMap.set(l.id, l);
    letterFps.add(letterFingerprint(l));
  }
  for (const l of incoming.letters) {
    const existing = letterMap.get(l.id);
    if (existing) {
      if ((l.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        letterMap.set(l.id, l);
      } else {
        skippedDuplicates += 1;
      }
      continue;
    }
    const fp = letterFingerprint(l);
    if (letterFps.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    letterMap.set(l.id, l);
    letterFps.add(fp);
    addedLetters += 1;
  }

  // 5. Settings (保留本地当前手账本和清晰度偏好，安全合入新手账本与纪念日)
  const localNorm = normalizeSettings(local.settings);
  const incomingNorm = normalizeSettings(incoming.settings);
  const mergedSettings = normalizeSettings({
    ...DEFAULT_SETTINGS,
    ...localNorm,
    id: 'main',
    journals: mergeJournals(localNorm.journals, incomingNorm.journals, mediaIdRemap),
    anniversaries: mergeAnniversaries(
      localNorm.anniversaries,
      incomingNorm.anniversaries,
    ),
    hasSeededDemo: true,
  });

  return {
    merged: {
      settings: mergedSettings,
      events: Array.from(eventMap.values()),
      plans: Array.from(planMap.values()),
      notes: Array.from(noteMap.values()),
      letters: Array.from(letterMap.values()),
    },
    addedEvents,
    updatedEvents,
    addedPlans,
    updatedPlans,
    addedNotes,
    addedLetters,
    skippedDuplicates,
  };
}
