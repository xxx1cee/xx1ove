export type ActiveTab = 'events' | 'calendar' | 'plans' | 'profile';

export type PhotoQualityMode = 'balanced' | 'original' | 'compact';
export type ThemeMode = 'light' | 'dark' | 'system';
export type BgMode = 'solid' | 'pattern' | 'image';
export type BgPatternKey = 'cats' | 'dots' | 'paws' | 'hearts' | 'grid' | 'clouds';
export type StickerStyle = 'washi' | 'minimal' | 'none';
export type FontFamilyMode = 'system' | 'rounded' | 'serif';
export type FontScaleMode = 'sm' | 'md' | 'lg';
export type AppLanguage = 'zh-CN' | 'zh-TW' | 'en';

export interface CloudSyncConfig {
  serverUrl: string;
  token?: string;
  coupleId?: string | null;
  deviceId?: string;
  lastSyncAt?: number;
}

export interface LocalAccountProfile {
  id: string;
  nickname: string;
  identifier: string; // 邮箱或自定义账号标识
  inviteCode: string; // 本机专属邀请码
  loggedInAt: number;
  cloudBacked?: boolean;
}

export interface PartnerInvite {
  id: string;
  direction: 'outgoing' | 'incoming';
  targetNickname: string;
  targetCode: string;
  createdAt: number;
}

export interface PartnerBinding {
  id: string;
  nickname: string;
  code: string;
  boundAt: number;
}

export interface AccountSpaceState {
  account?: LocalAccountProfile | null;
  partner?: PartnerBinding | null;
  pendingInvite?: PartnerInvite | null;
  cloudSync?: CloudSyncConfig | null;
}

export type ExpectationStatus = 'exceeded' | 'met' | 'regret';
export type AnniversaryMode = 'memorial' | 'countdown';

export type AnniversaryColorKey =
  | 'peach'
  | 'butter'
  | 'sky'
  | 'lavender'
  | 'mint'
  | 'caramel'
  | 'sakura'
  | 'coral'
  | (string & {});

export type JournalIconKey =
  | 'bear'
  | 'heart'
  | 'sakura'
  | 'cat'
  | 'camera'
  | 'cake'
  | 'plane'
  | 'cloud';

export type JournalCoverColorKey =
  | 'butter'
  | 'peach'
  | 'sky'
  | 'lavender'
  | 'mint'
  | 'sakura'
  | 'caramel'
  | 'aqua'
  | (string & {});

export interface JournalBook {
  id: string;
  name: string;
  icon: JournalIconKey;
  coverColor: JournalCoverColorKey;
  coverMediaId?: string; // 可选：自定义上传的纯照片封面
  passwordHash?: string; // 可选：单本手账访问密码哈希（同步给伴侣校验）
  ownerUserId?: string; // 创建者/锁管理者的账号 ID（仅创建者可设置/修改/关闭密码）
  ownerNickname?: string; // 创建者昵称
  lockUpdatedAt?: number; // 密码锁状态最后变更时间（用于云端双向权威合并）
  createdAt: number;
}

export interface MediaAsset {
  id: string;
  blob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  mimeType: string;
  size: number;
  contentHash?: string;
  createdAt: number;
}

export interface AuthorRef {
  userId?: string;
  nickname: string;
}

export interface InteractionLike {
  userId: string;
  nickname: string;
  createdAt: number;
}

export interface InteractionComment {
  id: string;
  userId: string;
  nickname: string;
  text: string;
  createdAt: number;
}

export type ActivityTargetType = 'event' | 'note' | 'plan' | 'letter';
export type ActivityAction = 'create' | 'edit' | 'like' | 'comment';

export interface PartnerActivity {
  id: string;
  journalId?: string;
  actorUserId: string;
  actorNickname: string;
  action: ActivityAction;
  targetType: ActivityTargetType;
  targetId: string;
  targetTitle: string;
  snippet?: string;
  createdAt: number;
  updatedAt: number;
  readByMe?: boolean;
}

export interface JournalEvent {
  id: string;
  journalId?: string; // 所属手账本 ID（缺省归属默认手账本）
  title: string;
  calendarLabel?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  summary: string;
  content: string;
  coverMediaId?: string;
  mediaIds: string[];
  photoNotes?: Record<string, string>; // 每张照片下方独立的备注
  location?: string;
  sourcePlanId?: string;
  accentColor?: string;
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EventDraft {
  id?: string;
  journalId?: string;
  title: string;
  calendarLabel: string;
  startDate: string;
  endDate: string;
  summary: string;
  content: string;
  coverMediaId?: string;
  mediaIds: string[];
  photoNotes: Record<string, string>;
  location: string;
  sourcePlanId?: string;
  accentColor?: string;
}

export interface PlanChecklistItem {
  id: string;
  text: string;
  done: boolean;
  rating: number; // 0 = 未评，1~5 颗星
  expectation?: ExpectationStatus;
  note?: string;
  photoMediaId?: string; // 完成项右侧附带的小图片
}

export interface LovePlan {
  id: string;
  journalId?: string; // 所属手账本 ID（缺省归属默认手账本）
  title: string;
  targetStartDate: string; // YYYY-MM-DD
  targetEndDate: string; // YYYY-MM-DD
  location?: string;
  description?: string; // 计划简介/备忘内容
  status: 'planning' | 'completed';
  items: PlanChecklistItem[];
  overallFeedback: string;
  convertedEventId?: string;
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface QuickNote {
  id: string;
  journalId?: string; // 所属手账本 ID
  content: string;
  mood?: string; // 可爱心情贴纸 emoji
  paperColor?: AnniversaryColorKey; // 便利贴纸颜色（预设或色轮 Hex）
  photoMediaId?: string; // 可选：随手附 1 张小图
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LoveLetter {
  id: string;
  journalId?: string; // 所属手账本 ID
  title: string;
  content: string;
  fromName?: string;
  toName?: string;
  unlockDate?: string; // YYYY-MM-DD（为空或 <= 今天即可直接拆封，否则为定时信件）
  envelopeColor?: AnniversaryColorKey; // 信封底色（预设或色轮 Hex）
  sealIcon?: string; // 火漆印章小图案
  openedAt?: number; // 首次拆封时间戳
  replyNote?: string; // 信件下方的回信 / 读后批注
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AnniversaryItem {
  id: string;
  label: string;
  date: string; // YYYY-MM-DD（支持完整年月日选择）
  monthDay: string; // MM-DD（自动同步，供日历每年角标）
  mode: AnniversaryMode; // 'memorial' 已经xx天 | 'countdown' 还有xx天
  icon: string;
  color?: AnniversaryColorKey; // 日历格子与顶部胶囊的专属底色
}

export interface AppSettings {
  id: 'main';
  loveStartDate: string; // YYYY-MM-DD
  coupleTitle: string; // 兼容字段，与当前手账本名称保持同步
  featuredBannerId?: string; // 兼容字段，与 featuredBannerIds[0] 同步
  featuredBannerIds?: string[]; // 首页顶部展示的纪念日 ID 列表（0 个 = 不显示，最多 3 个）
  anniversaries: AnniversaryItem[];
  journals: JournalBook[];
  activeJournalId: string;
  photoQuality?: PhotoQualityMode;
  themeMode?: ThemeMode;
  bgMode?: BgMode;
  bgColor?: string;
  bgColorDark?: string;
  bgPattern?: BgPatternKey;
  bgImageMediaId?: string;
  bgImageOverlay?: number;
  bgImageBlur?: number;
  bgImageDarkDim?: boolean;
  stickerStyle?: StickerStyle;
  fontFamily?: FontFamilyMode;
  fontScale?: FontScaleMode;
  language?: AppLanguage;
  accountSpace?: AccountSpaceState;
  hasSeededDemo: boolean;
}
