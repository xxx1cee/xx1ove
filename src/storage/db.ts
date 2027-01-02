import Dexie, { type Table } from 'dexie';
import type {
  AnniversaryColorKey,
  AppLanguage,
  AppSettings,
  BgMode,
  BgPatternKey,
  FontFamilyMode,
  FontScaleMode,
  JournalBook,
  JournalCoverColorKey,
  JournalEvent,
  JournalIconKey,
  LoveLetter,
  LovePlan,
  MediaAsset,
  PartnerActivity,
  PhotoQualityMode,
  QuickNote,
  StickerStyle,
  ThemeMode,
} from '../types/models';
import {
  deriveAnniversaryPaletteFromHex,
  deriveJournalCoverFromHex,
  isHexColor,
  normalizeHex,
} from '../utils/colorUtils';

export const DEFAULT_JOURNAL_ID = 'journal_default';

export interface AnniversaryColorPreset {
  key: AnniversaryColorKey;
  label: string;
  bg: string;
  border: string;
  shadow: string;
  text: string;
  swatch: string;
}

export const ANNIVERSARY_COLORS: AnniversaryColorPreset[] = [
  {
    key: 'peach',
    label: '蜜桃粉',
    bg: '#FDE2DC',
    border: '#EB9789',
    shadow: '#F4BEB4',
    text: '#9C3B31',
    swatch: '#FFA596',
  },
  {
    key: 'sakura',
    label: '樱花粉',
    bg: '#FDE3EE',
    border: '#E99BBA',
    shadow: '#F4C1D6',
    text: '#983760',
    swatch: '#FFACD0',
  },
  {
    key: 'butter',
    label: '奶油黄',
    bg: '#FFF0B8',
    border: '#E4BA4E',
    shadow: '#EED484',
    text: '#7A5413',
    swatch: '#FFE07D',
  },
  {
    key: 'mint',
    label: '抹茶青',
    bg: '#DEF2E0',
    border: '#8AC292',
    shadow: '#B7DFBD',
    text: '#2D6037',
    swatch: '#A7D9AE',
  },
  {
    key: 'sky',
    label: '晴空蓝',
    bg: '#DCF0FD',
    border: '#89BEE6',
    shadow: '#B6D9F2',
    text: '#2B5B80',
    swatch: '#9ECFF2',
  },
  {
    key: 'lavender',
    label: '芋泥紫',
    bg: '#EDE1FA',
    border: '#B89BDF',
    shadow: '#D3C0EE',
    text: '#5A3E82',
    swatch: '#C9B1EB',
  },
  {
    key: 'caramel',
    label: '焦糖奶',
    bg: '#F7E2C9',
    border: '#D1A06F',
    shadow: '#E4C19B',
    text: '#734821',
    swatch: '#E3B88C',
  },
  {
    key: 'coral',
    label: '珊瑚橘',
    bg: '#FFE4D4',
    border: '#EA9E76',
    shadow: '#F3C5AB',
    text: '#94451E',
    swatch: '#FFB38A',
  },
];

export const DARK_ANNIVERSARY_COLORS: Record<string, Omit<AnniversaryColorPreset, 'key' | 'label'>> = {
  peach: {
    bg: '#3B2623',
    border: '#7C4D46',
    shadow: '#1A1110',
    text: '#FFB4A7',
    swatch: '#FFA596',
  },
  sakura: {
    bg: '#3A252F',
    border: '#7B4A62',
    shadow: '#1A1015',
    text: '#FFB8D6',
    swatch: '#FFACD0',
  },
  butter: {
    bg: '#382F1D',
    border: '#7A6438',
    shadow: '#19140C',
    text: '#FFE28B',
    swatch: '#FFE07D',
  },
  mint: {
    bg: '#203324',
    border: '#446E4E',
    shadow: '#0E1710',
    text: '#B2E4B9',
    swatch: '#A7D9AE',
  },
  sky: {
    bg: '#1E2F3D',
    border: '#426887',
    shadow: '#0E161D',
    text: '#A8D9FB',
    swatch: '#9ECFF2',
  },
  lavender: {
    bg: '#2F253D',
    border: '#634E82',
    shadow: '#15101D',
    text: '#D8C2FA',
    swatch: '#C9B1EB',
  },
  caramel: {
    bg: '#372A1E',
    border: '#72563E',
    shadow: '#19130D',
    text: '#EDC59A',
    swatch: '#E3B88C',
  },
  coral: {
    bg: '#3C291F',
    border: '#7A523D',
    shadow: '#1B120E',
    text: '#FFC09A',
    swatch: '#FFB38A',
  },
};

export function getAnniversaryColorPreset(
  key?: AnniversaryColorKey,
  isDark = false,
): AnniversaryColorPreset {
  if (key && isHexColor(key)) {
    const derived = deriveAnniversaryPaletteFromHex(key, isDark);
    return {
      key: normalizeHex(key),
      label: '自定义',
      ...derived,
    };
  }
  const base =
    ANNIVERSARY_COLORS.find((c) => c.key === key) ?? ANNIVERSARY_COLORS[0];
  if (isDark) {
    const dark = DARK_ANNIVERSARY_COLORS[base.key] ?? DARK_ANNIVERSARY_COLORS.peach;
    return {
      key: base.key,
      label: base.label,
      ...dark,
    };
  }
  return base;
}

export const JOURNAL_COVER_COLORS: Array<{
  key: JournalCoverColorKey;
  label: string;
  bg: string;
  softBg: string;
  border: string;
}> = [
  { key: 'butter', label: '奶油黄', bg: '#FFE38D', softBg: '#FFF7D6', border: '#E4BC56' },
  { key: 'peach', label: '蜜桃粉', bg: '#FFB3A6', softBg: '#FDECE8', border: '#EB9789' },
  { key: 'sakura', label: '樱花粉', bg: '#FFBBD8', softBg: '#FEF0F6', border: '#E89AB9' },
  { key: 'caramel', label: '焦糖奶', bg: '#EBC8A4', softBg: '#FAF0E5', border: '#CFA274' },
  { key: 'mint', label: '抹茶青', bg: '#C5E5C6', softBg: '#EAF6EA', border: '#8CC293' },
  { key: 'aqua', label: '海盐薄荷', bg: '#BCE5E3', softBg: '#EAF7F6', border: '#84C4C0' },
  { key: 'sky', label: '晴空蓝', bg: '#C6E2F6', softBg: '#EBF5FC', border: '#8CBEE4' },
  { key: 'lavender', label: '芋泥紫', bg: '#DFCEF8', softBg: '#F3ECFC', border: '#B99EE0' },
];

const DARK_JOURNAL_SOFT_BG: Record<string, { softBg: string; border: string }> = {
  butter: { softBg: '#352D1E', border: '#8E7541' },
  peach: { softBg: '#382522', border: '#91574E' },
  sakura: { softBg: '#38242D', border: '#905570' },
  caramel: { softBg: '#35291E', border: '#896647' },
  mint: { softBg: '#203224', border: '#4E7D57' },
  aqua: { softBg: '#1E3231', border: '#4B7D7A' },
  sky: { softBg: '#1E2D3A', border: '#4C7496' },
  lavender: { softBg: '#2E253A', border: '#6E5990' },
};

export function getJournalCoverPreset(
  key?: JournalCoverColorKey,
  isDark = false,
) {
  if (key && isHexColor(key)) {
    const derived = deriveJournalCoverFromHex(key, isDark);
    return {
      key: normalizeHex(key),
      label: '自定义',
      ...derived,
    };
  }
  const base =
    JOURNAL_COVER_COLORS.find((c) => c.key === key) ?? JOURNAL_COVER_COLORS[0];
  if (isDark) {
    const dark = DARK_JOURNAL_SOFT_BG[base.key] ?? DARK_JOURNAL_SOFT_BG.butter;
    return {
      ...base,
      softBg: dark.softBg,
      border: dark.border,
    };
  }
  return base;
}

const VALID_JOURNAL_ICONS: JournalIconKey[] = [
  'bear',
  'heart',
  'sakura',
  'cat',
  'camera',
  'cake',
  'plane',
  'cloud',
];

const PRESET_ANN_KEYS = new Set<string>(ANNIVERSARY_COLORS.map((c) => c.key));
const PRESET_COVER_KEYS = new Set<string>(JOURNAL_COVER_COLORS.map((c) => c.key));

export const DEFAULT_JOURNAL_BOOK: JournalBook = {
  id: DEFAULT_JOURNAL_ID,
  name: '我们的恋爱手账',
  icon: 'bear',
  coverColor: 'butter',
  createdAt: 0,
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'main',
  loveStartDate: '2025-05-20',
  coupleTitle: '我们的恋爱手账',
  featuredBannerId: 'ann-love',
  featuredBannerIds: ['ann-love'],
  anniversaries: [
    {
      id: 'ann-love',
      label: '在一起',
      date: '2025-05-20',
      monthDay: '05-20',
      mode: 'memorial',
      icon: '💕',
      color: 'peach',
    },
    {
      id: 'ann-birthday',
      label: '她的生日',
      date: '2026-12-14',
      monthDay: '12-14',
      mode: 'countdown',
      icon: '🎂',
      color: 'butter',
    },
  ],
  journals: [DEFAULT_JOURNAL_BOOK],
  activeJournalId: DEFAULT_JOURNAL_ID,
  photoQuality: 'balanced',
  themeMode: 'light',
  bgMode: 'solid',
  bgColor: 'cream',
  bgColorDark: undefined,
  bgPattern: 'cats',
  bgImageOverlay: 0.72,
  bgImageBlur: 2,
  bgImageDarkDim: true,
  stickerStyle: 'washi',
  fontFamily: 'system',
  fontScale: 'md',
  language: 'zh-CN',
  accountSpace: {
    account: null,
    partner: null,
    pendingInvite: null,
  },
  hasSeededDemo: false,
};

/** 兼容旧版存储数据：补全纪念日颜色（支持预设与自定义色轮 Hex）、多手账本与封面图 */
export function normalizeSettings(raw?: Partial<AppSettings> | null): AppSettings {
  if (!raw) return DEFAULT_SETTINGS;
  const loveDate = raw.loveStartDate || DEFAULT_SETTINGS.loveStartDate;
  const rawList = Array.isArray(raw.anniversaries)
    ? raw.anniversaries
    : DEFAULT_SETTINGS.anniversaries;

  const anniversaries = rawList.map((item, idx) => {
    const fallbackDate =
      item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
        ? item.date
        : item.monthDay && /^\d{2}-\d{2}$/.test(item.monthDay)
          ? `${loveDate.slice(0, 4)}-${item.monthDay}`
          : loveDate;
    const monthDay = fallbackDate.slice(5);
    const inferredMode =
      item.mode === 'countdown' || item.mode === 'memorial'
        ? item.mode
        : item.label.includes('生日')
          ? 'countdown'
          : 'memorial';
    const inferredColor: AnniversaryColorKey =
      item.color && (PRESET_ANN_KEYS.has(item.color) || isHexColor(item.color))
        ? isHexColor(item.color)
          ? normalizeHex(item.color)
          : item.color
        : item.label.includes('生日')
          ? 'butter'
          : ANNIVERSARY_COLORS[idx % ANNIVERSARY_COLORS.length].key;

    return {
      ...item,
      date: fallbackDate,
      monthDay,
      mode: inferredMode,
      color: inferredColor,
    };
  });

  const validAnnIdSet = new Set(anniversaries.map((a) => a.id));
  let featuredBannerIds: string[];
  if (Array.isArray(raw.featuredBannerIds)) {
    featuredBannerIds = Array.from(
      new Set(raw.featuredBannerIds.filter((id) => validAnnIdSet.has(id))),
    ).slice(0, 3);
  } else if (raw.featuredBannerId && validAnnIdSet.has(raw.featuredBannerId)) {
    featuredBannerIds = [raw.featuredBannerId];
  } else {
    featuredBannerIds = anniversaries[0] ? [anniversaries[0].id] : [];
  }
  const featuredBannerId = featuredBannerIds[0];

  const rawJournals =
    Array.isArray(raw.journals) && raw.journals.length > 0
      ? raw.journals
      : [
          {
            ...DEFAULT_JOURNAL_BOOK,
            name: raw.coupleTitle?.trim() || DEFAULT_JOURNAL_BOOK.name,
          },
        ];

  const journals: JournalBook[] = rawJournals.map((j) => {
    const validColor: JournalCoverColorKey =
      j.coverColor && (PRESET_COVER_KEYS.has(j.coverColor) || isHexColor(j.coverColor))
        ? isHexColor(j.coverColor)
          ? normalizeHex(j.coverColor)
          : j.coverColor
        : 'butter';
    return {
      id: j.id || DEFAULT_JOURNAL_ID,
      name: j.name?.trim() || '未命名手账',
      icon: VALID_JOURNAL_ICONS.includes(j.icon) ? j.icon : 'bear',
      coverColor: validColor,
      coverMediaId: j.coverMediaId || undefined,
      passwordHash: j.passwordHash || undefined,
      ownerUserId: j.ownerUserId || undefined,
      ownerNickname: j.ownerNickname || undefined,
      lockUpdatedAt:
        typeof j.lockUpdatedAt === 'number' ? j.lockUpdatedAt : undefined,
      createdAt: typeof j.createdAt === 'number' ? j.createdAt : 0,
    };
  });

  const activeJournal =
    journals.find((j) => j.id === raw.activeJournalId) ?? journals[0];

  const validPhotoQuality: PhotoQualityMode =
    raw.photoQuality === 'original' ||
    raw.photoQuality === 'compact' ||
    raw.photoQuality === 'balanced'
      ? raw.photoQuality
      : 'balanced';

  const validThemeMode: ThemeMode =
    raw.themeMode === 'dark' || raw.themeMode === 'system' || raw.themeMode === 'light'
      ? raw.themeMode
      : 'light';

  const validBgMode: BgMode =
    raw.bgMode === 'pattern' || raw.bgMode === 'image' || raw.bgMode === 'solid'
      ? raw.bgMode
      : 'solid';

  const validPatterns: BgPatternKey[] = [
    'cats',
    'dots',
    'paws',
    'hearts',
    'grid',
    'clouds',
  ];
  const validBgPattern: BgPatternKey =
    raw.bgPattern && validPatterns.includes(raw.bgPattern)
      ? raw.bgPattern
      : 'cats';

  const validBgColor =
    typeof raw.bgColor === 'string' && raw.bgColor.trim().length > 0
      ? raw.bgColor.trim()
      : 'cream';

  const validBgColorDark =
    typeof raw.bgColorDark === 'string' && raw.bgColorDark.trim().length > 0
      ? raw.bgColorDark.trim()
      : undefined;

  const validBgImageOverlay =
    typeof raw.bgImageOverlay === 'number' &&
    Number.isFinite(raw.bgImageOverlay)
      ? Math.min(0.92, Math.max(0.3, raw.bgImageOverlay))
      : 0.72;

  const validBgImageBlur =
    typeof raw.bgImageBlur === 'number' && Number.isFinite(raw.bgImageBlur)
      ? Math.min(16, Math.max(0, Math.round(raw.bgImageBlur)))
      : 2;

  const validBgImageDarkDim =
    typeof raw.bgImageDarkDim === 'boolean' ? raw.bgImageDarkDim : true;

  const validStickerStyle: StickerStyle =
    raw.stickerStyle === 'minimal' ||
    raw.stickerStyle === 'none' ||
    raw.stickerStyle === 'washi'
      ? raw.stickerStyle
      : 'washi';

  const validFontFamily: FontFamilyMode =
    raw.fontFamily === 'rounded' ||
    raw.fontFamily === 'serif' ||
    raw.fontFamily === 'system'
      ? raw.fontFamily
      : 'system';

  const validFontScale: FontScaleMode =
    raw.fontScale === 'sm' || raw.fontScale === 'lg' || raw.fontScale === 'md'
      ? raw.fontScale
      : 'md';

  const validLanguage: AppLanguage =
    raw.language === 'zh-TW' || raw.language === 'en' || raw.language === 'zh-CN'
      ? raw.language
      : 'zh-CN';

  const rawCloudSync = raw.accountSpace?.cloudSync ?? null;
  const normalizedCloudSync =
    rawCloudSync &&
    rawCloudSync.serverUrl?.trim().replace(/\/+$/, '') ===
      'https://xx1ove-cloud-sync.xx1ove-cloud-sync.workers.dev'
      ? { ...rawCloudSync, serverUrl: 'https://sync.xx1ove.dpdns.org' }
      : rawCloudSync;

  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    id: 'main',
    loveStartDate: loveDate,
    coupleTitle: activeJournal.name,
    anniversaries,
    featuredBannerId,
    featuredBannerIds,
    journals,
    activeJournalId: activeJournal.id,
    photoQuality: validPhotoQuality,
    themeMode: validThemeMode,
    bgMode: validBgMode,
    bgColor: validBgColor,
    bgColorDark: validBgColorDark,
    bgPattern: validBgPattern,
    bgImageMediaId: raw.bgImageMediaId || undefined,
    bgImageOverlay: validBgImageOverlay,
    bgImageBlur: validBgImageBlur,
    bgImageDarkDim: validBgImageDarkDim,
    stickerStyle: validStickerStyle,
    fontFamily: validFontFamily,
    fontScale: validFontScale,
    language: validLanguage,
    accountSpace: {
      account: raw.accountSpace?.account ?? null,
      partner: raw.accountSpace?.partner ?? null,
      pendingInvite: raw.accountSpace?.pendingInvite ?? null,
      cloudSync: normalizedCloudSync,
    },
  };
}

export function resolveJournalId(journalId?: string): string {
  return journalId || DEFAULT_JOURNAL_ID;
}

export const MORANDI_ACCENTS = [
  '#DF7A6F', // 蜜桃豆沙
  '#E89BB5', // 樱花奶粉
  '#D8AC52', // 奶油鹅黄
  '#C9956B', // 焦糖奶茶
  '#7E9A84', // 鼠尾草绿
  '#74B0AE', // 海盐薄荷
  '#7B96AE', // 雾霾蓝
  '#A58BA9', // 芋泥奶紫
];

class XX1oveDatabase extends Dexie {
  events!: Table<JournalEvent, string>;
  plans!: Table<LovePlan, string>;
  notes!: Table<QuickNote, string>;
  letters!: Table<LoveLetter, string>;
  activities!: Table<PartnerActivity, string>;
  media!: Table<MediaAsset, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('xx1ove_db');
    this.version(1).stores({
      events: 'id, startDate, endDate, updatedAt',
      plans: 'id, status, targetStartDate, updatedAt',
      media: 'id, createdAt',
      settings: 'id',
    });
    this.version(2).stores({
      events: 'id, startDate, endDate, updatedAt',
      plans: 'id, status, targetStartDate, updatedAt',
      notes: 'id, journalId, createdAt',
      letters: 'id, journalId, unlockDate, createdAt',
      media: 'id, createdAt',
      settings: 'id',
    });
    this.version(3).stores({
      events: 'id, startDate, endDate, updatedAt',
      plans: 'id, status, targetStartDate, updatedAt',
      notes: 'id, journalId, createdAt',
      letters: 'id, journalId, unlockDate, createdAt',
      activities: 'id, journalId, targetType, targetId, createdAt, updatedAt',
      media: 'id, createdAt',
      settings: 'id',
    });
  }
}

export const db = new XX1oveDatabase();

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function cleanupOrphanMedia(candidateIds: Iterable<string>): Promise<void> {
  const candidates = new Set(candidateIds);
  if (candidates.size === 0) return;
  const [remainingEvents, allPlans, allNotes, settingsRow] = await Promise.all([
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.settings.get('main'),
  ]);
  const used = new Set<string>();
  for (const e of remainingEvents) {
    if (e.coverMediaId) used.add(e.coverMediaId);
    for (const m of e.mediaIds) used.add(m);
  }
  for (const p of allPlans) {
    for (const item of p.items) {
      if (item.photoMediaId) used.add(item.photoMediaId);
    }
  }
  for (const n of allNotes) {
    if (n.photoMediaId) used.add(n.photoMediaId);
  }
  if (settingsRow?.journals) {
    for (const j of settingsRow.journals) {
      if (j.coverMediaId) used.add(j.coverMediaId);
    }
  }
  if (settingsRow?.bgImageMediaId) {
    used.add(settingsRow.bgImageMediaId);
  }
  for (const mid of candidates) {
    if (!used.has(mid)) {
      await db.media.delete(mid);
    }
  }
}

export const eventRepo = {
  async listAll(): Promise<JournalEvent[]> {
    const items = await db.events.toArray();
    return items.sort((a, b) => {
      if (a.startDate !== b.startDate) return b.startDate.localeCompare(a.startDate);
      return b.createdAt - a.createdAt;
    });
  },

  async getById(id: string): Promise<JournalEvent | undefined> {
    return db.events.get(id);
  },

  async save(event: JournalEvent): Promise<JournalEvent> {
    const toSave: JournalEvent = {
      ...event,
      journalId: resolveJournalId(event.journalId),
    };
    await db.events.put(toSave);
    return toSave;
  },

  async remove(id: string): Promise<void> {
    const target = await db.events.get(id);
    if (!target) return;
    await db.transaction('rw', db.events, db.plans, db.notes, db.media, db.settings, async () => {
      await db.events.delete(id);
      if (target.sourcePlanId) {
        const plan = await db.plans.get(target.sourcePlanId);
        if (plan && plan.convertedEventId === id) {
          await db.plans.put({
            ...plan,
            convertedEventId: undefined,
            updatedAt: Date.now(),
          });
        }
      }
      await cleanupOrphanMedia([
        ...(target.coverMediaId ? [target.coverMediaId] : []),
        ...target.mediaIds,
      ]);
    });
  },
};

export const planRepo = {
  async listAll(): Promise<LovePlan[]> {
    const items = await db.plans.toArray();
    return items.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'planning' ? -1 : 1;
      if (a.targetStartDate !== b.targetStartDate) {
        return b.targetStartDate.localeCompare(a.targetStartDate);
      }
      return b.createdAt - a.createdAt;
    });
  },

  async save(plan: LovePlan): Promise<LovePlan> {
    const toSave: LovePlan = {
      ...plan,
      journalId: resolveJournalId(plan.journalId),
    };
    await db.plans.put(toSave);
    return toSave;
  },

  async remove(id: string): Promise<void> {
    const target = await db.plans.get(id);
    if (!target) return;
    await db.transaction('rw', db.events, db.plans, db.notes, db.media, db.settings, async () => {
      await db.plans.delete(id);
      const photoIds = target.items
        .map((i) => i.photoMediaId)
        .filter((m): m is string => Boolean(m));
      await cleanupOrphanMedia(photoIds);
    });
  },
};

export const noteRepo = {
  async listAll(): Promise<QuickNote[]> {
    const items = await db.notes.toArray();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  },

  async save(note: QuickNote): Promise<QuickNote> {
    const toSave: QuickNote = {
      ...note,
      journalId: resolveJournalId(note.journalId),
    };
    await db.notes.put(toSave);
    return toSave;
  },

  async remove(id: string): Promise<void> {
    const target = await db.notes.get(id);
    if (!target) return;
    await db.transaction('rw', db.events, db.plans, db.notes, db.media, db.settings, async () => {
      await db.notes.delete(id);
      if (target.photoMediaId) {
        await cleanupOrphanMedia([target.photoMediaId]);
      }
    });
  },
};

export const letterRepo = {
  async listAll(): Promise<LoveLetter[]> {
    const items = await db.letters.toArray();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  },

  async save(letter: LoveLetter): Promise<LoveLetter> {
    const toSave: LoveLetter = {
      ...letter,
      journalId: resolveJournalId(letter.journalId),
    };
    await db.letters.put(toSave);
    return toSave;
  },

  async remove(id: string): Promise<void> {
    await db.letters.delete(id);
  },
};

export function getCurrentActor(settings?: AppSettings | null): {
  userId: string;
  nickname: string;
} {
  const acc = settings?.accountSpace?.account;
  if (acc?.id && acc.nickname) {
    return { userId: acc.id, nickname: acc.nickname };
  }
  return { userId: 'local_me', nickname: '我' };
}

export const activityRepo = {
  async listAll(): Promise<PartnerActivity[]> {
    const items = await db.activities.toArray();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  },

  async record(
    input: Omit<PartnerActivity, 'id' | 'createdAt' | 'updatedAt' | 'readByMe'>,
  ): Promise<PartnerActivity> {
    const now = Date.now();
    const entry: PartnerActivity = {
      ...input,
      id: createId('act'),
      journalId: resolveJournalId(input.journalId),
      createdAt: now,
      updatedAt: now,
      readByMe: true,
    };
    await db.activities.put(entry);
    // 保留最近 120 条动态，避免无限膨胀
    const all = await this.listAll();
    if (all.length > 120) {
      const obsolete = all.slice(120).map((x) => x.id);
      await db.activities.bulkDelete(obsolete);
    }
    return entry;
  },

  async markRead(id: string): Promise<void> {
    const row = await db.activities.get(id);
    if (row && !row.readByMe) {
      await db.activities.put({ ...row, readByMe: true });
    }
  },

  async markAllRead(): Promise<void> {
    const all = await db.activities.toArray();
    const unread = all.filter((x) => !x.readByMe);
    if (unread.length === 0) return;
    await db.activities.bulkPut(unread.map((x) => ({ ...x, readByMe: true })));
  },
};

export const settingsRepo = {
  async get(): Promise<AppSettings> {
    const row = await db.settings.get('main');
    if (row) return normalizeSettings(row);
    await db.settings.put(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  },

  async save(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
    const current = await this.get();
    const next = normalizeSettings({ ...current, ...patch, id: 'main' });
    await db.settings.put(next);
    return next;
  },
};

/** 删除一本手账本（至少保留 1 本），同时清理该手账本名下的事件、计划与封面照片 */
export async function deleteJournalBook(journalId: string): Promise<AppSettings> {
  const current = await settingsRepo.get();
  if (current.journals.length <= 1) {
    return current;
  }
  const targetBook = current.journals.find((j) => j.id === journalId);
  const remainingJournals = current.journals.filter((j) => j.id !== journalId);
  const nextActiveId =
    current.activeJournalId === journalId
      ? remainingJournals[0].id
      : current.activeJournalId;

  const candidateMedia: string[] = [];
  if (targetBook?.coverMediaId) candidateMedia.push(targetBook.coverMediaId);

  await db.transaction(
    'rw',
    [db.events, db.plans, db.notes, db.letters, db.media, db.settings],
    async () => {
      const [allEvents, allPlans, allNotes, allLetters] = await Promise.all([
        db.events.toArray(),
        db.plans.toArray(),
        db.notes.toArray(),
        db.letters.toArray(),
      ]);

      for (const ev of allEvents) {
        if (resolveJournalId(ev.journalId) === journalId) {
          if (ev.coverMediaId) candidateMedia.push(ev.coverMediaId);
          candidateMedia.push(...ev.mediaIds);
          await db.events.delete(ev.id);
        }
      }

      for (const pl of allPlans) {
        if (resolveJournalId(pl.journalId) === journalId) {
          for (const item of pl.items) {
            if (item.photoMediaId) candidateMedia.push(item.photoMediaId);
          }
          await db.plans.delete(pl.id);
        }
      }

      for (const note of allNotes) {
        if (resolveJournalId(note.journalId) === journalId) {
          if (note.photoMediaId) candidateMedia.push(note.photoMediaId);
          await db.notes.delete(note.id);
        }
      }

      for (const letter of allLetters) {
        if (resolveJournalId(letter.journalId) === journalId) {
          await db.letters.delete(letter.id);
        }
      }

      const nextSettings = normalizeSettings({
        ...current,
        journals: remainingJournals,
        activeJournalId: nextActiveId,
      });
      await db.settings.put(nextSettings);

      await cleanupOrphanMedia(candidateMedia);
    },
  );

  return settingsRepo.get();
}

export async function clearDemoData(): Promise<{ removedEvents: number; removedPlans: number }> {
  const [events, plans, notes, letters] = await Promise.all([
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.letters.toArray(),
  ]);
  const demoEvents = events.filter((e) => e.isDemo);
  const demoPlans = plans.filter((p) => p.isDemo);
  const demoNotes = notes.filter((n) => n.isDemo);
  const demoLetters = letters.filter((l) => l.isDemo);

  for (const ev of demoEvents) {
    await eventRepo.remove(ev.id);
  }
  for (const pl of demoPlans) {
    await planRepo.remove(pl.id);
  }
  for (const nt of demoNotes) {
    await noteRepo.remove(nt.id);
  }
  for (const lt of demoLetters) {
    await letterRepo.remove(lt.id);
  }
  return { removedEvents: demoEvents.length, removedPlans: demoPlans.length };
}
