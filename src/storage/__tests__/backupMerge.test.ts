import { describe, expect, it } from 'vitest';
import type { JournalEvent, LoveLetter, LovePlan, QuickNote } from '../../types/models';
import { mergeBackupDatasets } from '../backupMerge';
import { DEFAULT_JOURNAL_BOOK, DEFAULT_JOURNAL_ID, DEFAULT_SETTINGS, normalizeSettings } from '../db';

function makeEvent(partial: Partial<JournalEvent> & { id: string; title: string }): JournalEvent {
  return {
    journalId: DEFAULT_JOURNAL_ID,
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    summary: '测试简介',
    content: '测试正文',
    mediaIds: [],
    photoNotes: {},
    createdAt: 1000,
    updatedAt: 1000,
    ...partial,
  };
}

function makePlan(partial: Partial<LovePlan> & { id: string; title: string }): LovePlan {
  return {
    journalId: DEFAULT_JOURNAL_ID,
    targetStartDate: '2027-01-10',
    targetEndDate: '2027-01-11',
    status: 'planning',
    items: [],
    overallFeedback: '',
    createdAt: 1000,
    updatedAt: 1000,
    ...partial,
  };
}

function makeNote(partial: Partial<QuickNote> & { id: string; content: string }): QuickNote {
  return {
    journalId: DEFAULT_JOURNAL_ID,
    createdAt: 1000,
    updatedAt: 1000,
    ...partial,
  };
}

function makeLetter(partial: Partial<LoveLetter> & { id: string; title: string }): LoveLetter {
  return {
    journalId: DEFAULT_JOURNAL_ID,
    content: '给你的信',
    createdAt: 1000,
    updatedAt: 1000,
    ...partial,
  };
}

describe('backupMerge 智能去重合并', () => {
  it('一模一样的事件、计划、随笔、信件自动去重只保留一份，新增条目正常加入', () => {
    const sharedEv = makeEvent({ id: 'evt_1', title: '海边看日落', mediaIds: ['img_a'], coverMediaId: 'img_a' });
    const dupContentEv = makeEvent({ id: 'evt_clone', title: '海边看日落', mediaIds: ['img_a_dup'], coverMediaId: 'img_a_dup' });
    const newEv = makeEvent({ id: 'evt_2', title: '山顶露营', startDate: '2026-12-25', endDate: '2026-12-26', mediaIds: ['img_b'], coverMediaId: 'img_b' });

    const local = {
      settings: normalizeSettings(DEFAULT_SETTINGS),
      events: [sharedEv],
      plans: [makePlan({ id: 'plan_1', title: '去大理' })],
      notes: [makeNote({ id: 'note_1', content: '喝奶茶' })],
      letters: [makeLetter({ id: 'ltr_1', title: '冬日来信' })],
    };

    const incoming = {
      settings: normalizeSettings({
        ...DEFAULT_SETTINGS,
        journals: [
          DEFAULT_JOURNAL_BOOK,
          { id: 'journal_trip', name: '旅行相册', icon: 'plane', coverColor: 'sky', createdAt: 2000 },
        ],
      }),
      events: [sharedEv, dupContentEv, newEv],
      plans: [
        makePlan({ id: 'plan_1', title: '去大理' }),
        makePlan({ id: 'plan_2', title: '去滑雪', targetStartDate: '2027-02-01', targetEndDate: '2027-02-02' }),
      ],
      notes: [
        makeNote({ id: 'note_1', content: '喝奶茶' }),
        makeNote({ id: 'note_2', content: '晚霞超粉', createdAt: 2000 }),
      ],
      letters: [
        makeLetter({ id: 'ltr_1', title: '冬日来信' }),
        makeLetter({ id: 'ltr_2', title: '春日约定', createdAt: 3000 }),
      ],
    };

    const res = mergeBackupDatasets(local, incoming, new Map([['img_a_dup', 'img_a']]));
    expect(res.merged.events.map((e) => e.id).sort()).toEqual(['evt_1', 'evt_2']);
    expect(res.merged.plans.map((p) => p.id).sort()).toEqual(['plan_1', 'plan_2']);
    expect(res.merged.notes.map((n) => n.id).sort()).toEqual(['note_1', 'note_2']);
    expect(res.merged.letters.map((l) => l.id).sort()).toEqual(['ltr_1', 'ltr_2']);
    expect(res.merged.settings.journals.map((j) => j.id)).toEqual([DEFAULT_JOURNAL_ID, 'journal_trip']);
    expect(res.addedEvents).toBe(1);
    expect(res.addedPlans).toBe(1);
    expect(res.addedNotes).toBe(1);
    expect(res.addedLetters).toBe(1);
    expect(res.skippedDuplicates).toBe(5);
  });

  it('同 ID 记录发生修改时，合并优先保留 updatedAt 更新的版本，并正确重映射去重后的照片 ID', () => {
    const local = {
      settings: normalizeSettings({ ...DEFAULT_SETTINGS, photoQuality: 'original' }),
      events: [
        makeEvent({
          id: 'evt_1',
          title: '旧标题',
          mediaIds: ['img_local'],
          coverMediaId: 'img_local',
          photoNotes: { img_local: '旧备注' },
          updatedAt: 1000,
        }),
      ],
      plans: [],
      notes: [],
      letters: [],
    };

    const incoming = {
      settings: normalizeSettings({ ...DEFAULT_SETTINGS, photoQuality: 'compact' }),
      events: [
        makeEvent({
          id: 'evt_1',
          title: '修改后的新标题',
          mediaIds: ['img_dup_hash', 'img_new'],
          coverMediaId: 'img_dup_hash',
          photoNotes: { img_dup_hash: '更新后的备注', img_new: '新图备注' },
          updatedAt: 5000,
        }),
      ],
      plans: [],
      notes: [],
      letters: [],
    };

    const res = mergeBackupDatasets(
      local,
      incoming,
      new Map([['img_dup_hash', 'img_local']]),
    );

    expect(res.merged.events).toHaveLength(1);
    expect(res.merged.events[0].title).toBe('修改后的新标题');
    expect(res.merged.events[0].coverMediaId).toBe('img_local');
    expect(res.merged.events[0].mediaIds).toEqual(['img_local', 'img_new']);
    expect(res.merged.events[0].photoNotes).toEqual({
      img_local: '更新后的备注',
      img_new: '新图备注',
    });
    // 合并时保留本机原有的清晰度偏好不被覆盖
    expect(res.merged.settings.photoQuality).toBe('original');
    expect(res.updatedEvents).toBe(1);
  });
});
