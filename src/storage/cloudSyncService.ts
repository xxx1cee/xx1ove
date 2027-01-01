import type {
  AnniversaryItem,
  AuthorRef,
  InteractionComment,
  InteractionLike,
  JournalBook,
  JournalEvent,
  LoveLetter,
  LovePlan,
  PartnerActivity,
  PartnerInvite,
  QuickNote,
} from '../types/models';
import { db, settingsRepo } from './db';
import { saveRestoredMediaBlob } from './mediaService';

export const PRODUCTION_CLOUD_SYNC_URL = 'https://sync.xx1ove.dpdns.org';
export const LEGACY_WORKERS_DEV_URL =
  'https://xx1ove-cloud-sync.xx1ove-cloud-sync.workers.dev';
export const LOCAL_CLOUD_SYNC_URL = 'http://127.0.0.1:8787';

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const DEFAULT_CLOUD_SYNC_URL =
  viteEnv?.VITE_SYNC_SERVER_URL?.trim() ||
  PRODUCTION_CLOUD_SYNC_URL;

const CHUNK_BYTE_SIZE = 480 * 1024; // 480 KB/片，base64 后约 640 KB，远低于 D1 单行 2 MB 限制

export interface CloudUserInfo {
  id: string;
  email: string;
  nickname: string;
  inviteCode: string;
  coupleId: string | null;
}

export interface CloudPartnerInfo {
  id: string;
  nickname: string;
  email: string;
  code: string;
}

export interface CloudOverviewResponse {
  ok: boolean;
  token?: string;
  user: CloudUserInfo;
  partner: CloudPartnerInfo | null;
  incomingInvites: PartnerInvite[];
  outgoingInvite: PartnerInvite | null;
  pendingMediaCount: number;
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

async function apiFetch<T>(
  serverUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {},
): Promise<T> {
  const base = normalizeUrl(serverUrl);
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('无法连接到中转服务，请确认服务地址或网络已连通');
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export async function checkSyncHealth(serverUrl: string): Promise<{
  ok: boolean;
  service: string;
  emailProvider: 'google' | 'brevo' | 'resend' | 'dev_preview';
}> {
  return apiFetch(serverUrl, '/api/health');
}

export async function sendEmailCode(
  serverUrl: string,
  email: string,
  purpose: 'register' | 'reset' = 'register',
): Promise<{
  ok: boolean;
  provider: 'google' | 'brevo' | 'resend' | 'dev_preview';
  devCode?: string;
}> {
  return apiFetch(serverUrl, '/api/auth/send-code', {
    method: 'POST',
    body: { email, purpose },
  });
}

export async function resetPasswordWithEmail(
  serverUrl: string,
  payload: { email: string; code: string; newPassword: string },
): Promise<{ ok: boolean }> {
  return apiFetch(serverUrl, '/api/auth/reset-password', {
    method: 'POST',
    body: payload,
  });
}

export async function registerWithEmail(
  serverUrl: string,
  payload: { email: string; code: string; password: string; nickname: string },
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export async function loginWithEmail(
  serverUrl: string,
  payload: { email: string; password: string },
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export async function fetchCloudOverview(
  serverUrl: string,
  token: string,
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/me', { token });
}

export async function logoutCloud(
  serverUrl: string,
  token: string,
): Promise<void> {
  await apiFetch(serverUrl, '/api/auth/logout', { method: 'POST', token }).catch(
    () => {},
  );
}

export async function invitePartnerCloud(
  serverUrl: string,
  token: string,
  targetCode: string,
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/partner/invite', {
    method: 'POST',
    token,
    body: { targetCode },
  });
}

export async function respondPartnerInviteCloud(
  serverUrl: string,
  token: string,
  inviteId: string,
  accept: boolean,
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/partner/respond', {
    method: 'POST',
    token,
    body: { inviteId, accept },
  });
}

export async function cancelPartnerInviteCloud(
  serverUrl: string,
  token: string,
  inviteId: string,
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/partner/cancel', {
    method: 'POST',
    token,
    body: { inviteId },
  });
}

export async function unbindPartnerCloud(
  serverUrl: string,
  token: string,
): Promise<CloudOverviewResponse> {
  return apiFetch(serverUrl, '/api/partner/unbind', {
    method: 'POST',
    token,
  });
}

export async function changePasswordCloud(
  serverUrl: string,
  token: string,
  payload: { currentPassword: string; newPassword: string },
): Promise<{ ok: boolean }> {
  return apiFetch(serverUrl, '/api/auth/change-password', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function deleteAccountCloud(
  serverUrl: string,
  token: string,
  password: string,
): Promise<{ ok: boolean; deleted?: boolean }> {
  return apiFetch(serverUrl, '/api/auth/delete-account', {
    method: 'POST',
    token,
    body: { password },
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function syncMetaKey(coupleId: string): string {
  return `xx1ove_sync_state_v4_${coupleId}`;
}

const PENDING_DELETES_KEY = 'xx1ove_sync_pending_deletes_v1';

export type SyncDeleteEntityType = 'event' | 'plan' | 'note' | 'letter';

interface PendingDeleteOp {
  entityType: SyncDeleteEntityType;
  entityId: string;
  deletedAt: number;
}

export function recordCloudDeletion(
  entityType: SyncDeleteEntityType,
  entityId: string,
): void {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY);
    const list: PendingDeleteOp[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(
      (x) => !(x.entityType === entityType && x.entityId === entityId),
    );
    filtered.push({ entityType, entityId, deletedAt: Date.now() });
    localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(filtered.slice(-200)));
  } catch {
    // ignore storage errors
  }
}

function loadPendingDeletes(): PendingDeleteOp[] {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY);
    return raw ? (JSON.parse(raw) as PendingDeleteOp[]) : [];
  } catch {
    return [];
  }
}

function clearPendingDeletes(): void {
  try {
    localStorage.removeItem(PENDING_DELETES_KEY);
  } catch {
    // ignore
  }
}

interface LocalSyncCursor {
  lastSeq: number;
  pushedVersions: Record<string, number>;
  pushedSharedMetaHash?: string;
  relayedMediaIds: string[];
}

function loadSyncCursor(coupleId: string): LocalSyncCursor {
  try {
    const raw = localStorage.getItem(syncMetaKey(coupleId));
    if (!raw) {
      return { lastSeq: 0, pushedVersions: {}, relayedMediaIds: [] };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSyncCursor>;
    return {
      lastSeq: typeof parsed.lastSeq === 'number' ? parsed.lastSeq : 0,
      pushedVersions:
        parsed.pushedVersions && typeof parsed.pushedVersions === 'object'
          ? parsed.pushedVersions
          : {},
      pushedSharedMetaHash:
        typeof parsed.pushedSharedMetaHash === 'string'
          ? parsed.pushedSharedMetaHash
          : undefined,
      relayedMediaIds: Array.isArray(parsed.relayedMediaIds)
        ? parsed.relayedMediaIds
        : [],
    };
  } catch {
    return { lastSeq: 0, pushedVersions: {}, relayedMediaIds: [] };
  }
}

function saveSyncCursor(coupleId: string, cursor: LocalSyncCursor): void {
  try {
    localStorage.setItem(syncMetaKey(coupleId), JSON.stringify(cursor));
  } catch {
    // ignore storage quota errors
  }
}

interface SharedCoupleMeta {
  journals: JournalBook[];
  anniversaries: AnniversaryItem[];
  loveStartDate?: string;
  featuredBannerIds?: string[];
  updatedAt: number;
}

function buildSharedMetaSignature(meta: Omit<SharedCoupleMeta, 'updatedAt'>): string {
  const sortedJournals = [...meta.journals].sort((a, b) => a.id.localeCompare(b.id));
  const sortedAnns = [...meta.anniversaries].sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify({
    journals: sortedJournals.map((j) => ({
      id: j.id,
      name: j.name,
      icon: j.icon,
      coverColor: j.coverColor,
      coverMediaId: j.coverMediaId ?? null,
      passwordHash: j.passwordHash ?? null,
      ownerUserId: j.ownerUserId ?? null,
      lockUpdatedAt: j.lockUpdatedAt ?? 0,
    })),
    anniversaries: sortedAnns.map((a) => ({
      id: a.id,
      label: a.label,
      date: a.date,
      mode: a.mode,
      icon: a.icon,
      color: a.color ?? null,
    })),
    loveStartDate: meta.loveStartDate ?? '',
  });
}

/**
 * 合并同步到的单本手账元信息与上锁状态（仅该手账创建者有权变更其密码锁）
 */
export function mergeSyncedJournalBook(
  localBook: JournalBook | undefined,
  incomingBook: JournalBook,
  senderUserId: string,
  senderNickname?: string,
): JournalBook {
  const healedOwnerId =
    !incomingBook.ownerUserId || incomingBook.ownerUserId === 'local_me'
      ? incomingBook.passwordHash || incomingBook.id !== 'journal_default'
        ? senderUserId
        : undefined
      : incomingBook.ownerUserId;
  const healedOwnerName =
    healedOwnerId === senderUserId
      ? incomingBook.ownerNickname && incomingBook.ownerNickname !== '我'
        ? incomingBook.ownerNickname
        : senderNickname
      : incomingBook.ownerNickname;

  const healedIncoming: JournalBook = {
    ...incomingBook,
    ownerUserId: healedOwnerId,
    ownerNickname: healedOwnerName,
  };

  if (!localBook) return healedIncoming;

  const localOwner =
    localBook.ownerUserId && localBook.ownerUserId !== 'local_me'
      ? localBook.ownerUserId
      : undefined;

  // 若本地手账已归属某个明确创建者，只允许该创建者同步变更密码锁状态
  if (localOwner) {
    if (
      senderUserId === localOwner &&
      (healedIncoming.lockUpdatedAt ?? 0) >= (localBook.lockUpdatedAt ?? 0)
    ) {
      return {
        ...localBook,
        name: healedIncoming.name,
        icon: healedIncoming.icon,
        coverColor: healedIncoming.coverColor,
        coverMediaId: healedIncoming.coverMediaId,
        passwordHash: healedIncoming.passwordHash,
        lockUpdatedAt: healedIncoming.lockUpdatedAt ?? localBook.lockUpdatedAt,
        ownerUserId: localOwner,
        ownerNickname: healedIncoming.ownerNickname ?? localBook.ownerNickname,
      };
    }
    return localBook;
  }

  // 共享默认手账本（尚无明确锁归属）：谁先上锁或谁的锁时间戳更新，即采纳其上锁状态与锁创建者
  const incLockTs = healedIncoming.lockUpdatedAt ?? (healedIncoming.passwordHash ? 1 : 0);
  const localLockTs = localBook.lockUpdatedAt ?? (localBook.passwordHash ? 1 : 0);
  if (incLockTs > localLockTs) {
    return {
      ...localBook,
      name: healedIncoming.name,
      icon: healedIncoming.icon,
      coverColor: healedIncoming.coverColor,
      coverMediaId: healedIncoming.coverMediaId,
      passwordHash: healedIncoming.passwordHash,
      ownerUserId: healedIncoming.ownerUserId ?? senderUserId,
      ownerNickname: healedIncoming.ownerNickname ?? senderNickname,
      lockUpdatedAt: healedIncoming.lockUpdatedAt,
    };
  }

  return {
    ...localBook,
    name: healedIncoming.name || localBook.name,
    icon: healedIncoming.icon || localBook.icon,
    coverColor: healedIncoming.coverColor || localBook.coverColor,
    coverMediaId: healedIncoming.coverMediaId ?? localBook.coverMediaId,
  };
}

let inFlightSync: Promise<RelaySyncResult> | null = null;

export interface RelaySyncResult {
  pulledOps: number;
  pushedOps: number;
  receivedMedia: number;
  sentMedia: number;
}

type CollaborativeFields = {
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  updatedAt: number;
};

/**
 * 将记录中的遗留 local_me / 「我」替换为真实账号身份，避免推送到伴侣端后身份错乱
 */
export function normalizeCollaborativeOwner<T extends CollaborativeFields>(
  item: T,
  ownerUserId: string,
  ownerNickname: string,
): T {
  const fixRef = (ref?: AuthorRef): AuthorRef | undefined => {
    if (!ref) return undefined;
    if (!ref.userId || ref.userId === 'local_me' || ref.nickname === '我') {
      return { userId: ownerUserId, nickname: ownerNickname };
    }
    return ref;
  };

  const likes = item.likes?.map((l) =>
    !l.userId || l.userId === 'local_me' || l.nickname === '我'
      ? { ...l, userId: ownerUserId, nickname: ownerNickname }
      : l,
  );
  const dedupedLikes = likes
    ? Array.from(new Map(likes.map((l) => [l.userId, l])).values())
    : undefined;

  const comments = item.comments?.map((c) =>
    !c.userId || c.userId === 'local_me' || c.nickname === '我'
      ? { ...c, userId: ownerUserId, nickname: ownerNickname }
      : c,
  );

  return {
    ...item,
    createdBy: fixRef(item.createdBy),
    updatedBy: fixRef(item.updatedBy),
    likes: dedupedLikes,
    comments,
  };
}

/**
 * 首次注册或登录（绑定伴侣前）把本机离线创建的 local_me / 「我」归属升级为当前账号真实身份
 */
export async function claimPreLoginLocalRecords(
  myUserId: string,
  myNickname: string,
): Promise<void> {
  if (!myUserId || myUserId === 'local_me') return;
  const [events, plans, notes, letters, activities] = await Promise.all([
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.letters.toArray(),
    db.activities.toArray(),
  ]);

  const hasLocalMe = (item: CollaborativeFields) =>
    item.createdBy?.userId === 'local_me' ||
    item.updatedBy?.userId === 'local_me' ||
    (item.likes ?? []).some((l) => l.userId === 'local_me') ||
    (item.comments ?? []).some((c) => c.userId === 'local_me');

  for (const ev of events) {
    if (hasLocalMe(ev)) {
      await db.events.put(normalizeCollaborativeOwner(ev, myUserId, myNickname));
    }
  }
  for (const p of plans) {
    if (hasLocalMe(p)) {
      await db.plans.put(normalizeCollaborativeOwner(p, myUserId, myNickname));
    }
  }
  for (const n of notes) {
    if (hasLocalMe(n)) {
      await db.notes.put(normalizeCollaborativeOwner(n, myUserId, myNickname));
    }
  }
  for (const l of letters) {
    if (hasLocalMe(l)) {
      await db.letters.put(normalizeCollaborativeOwner(l, myUserId, myNickname));
    }
  }
  for (const a of activities) {
    if (a.actorUserId === 'local_me' || a.actorNickname === '我') {
      await db.activities.put({
        ...a,
        actorUserId: myUserId,
        actorNickname: myNickname,
      });
    }
  }

  // 将登录前本机自建手账本或已上锁手账本的创建者归属更新为当前账号
  const currentSettings = await settingsRepo.get();
  let booksChanged = false;
  const updatedBooks = currentSettings.journals.map((j) => {
    const needsOwner =
      (!j.ownerUserId || j.ownerUserId === 'local_me') &&
      (j.id !== 'journal_default' || Boolean(j.passwordHash));
    if (needsOwner) {
      booksChanged = true;
      return {
        ...j,
        ownerUserId: myUserId,
        ownerNickname: myNickname,
      };
    }
    return j;
  });
  if (booksChanged) {
    await settingsRepo.save({ journals: updatedBooks });
  }
}

/** 合并双人并发编辑后的点赞、评论与作者印记，避免覆盖对方互动 */
export function mergeCollaborativeEntity<T extends CollaborativeFields>(
  local: T | undefined,
  incoming: T,
  senderUserId: string,
  senderNickname?: string,
): T {
  const healedIncoming = senderNickname
    ? normalizeCollaborativeOwner(incoming, senderUserId, senderNickname)
    : incoming;
  if (!local) return healedIncoming;
  const base =
    (healedIncoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)
      ? healedIncoming
      : local;

  // 评论按 id 去重并集，按时间正序排列，绝不丢失双方任何一条评论
  const commentMap = new Map<string, InteractionComment>();
  for (const c of local.comments ?? []) commentMap.set(c.id, c);
  for (const c of healedIncoming.comments ?? []) commentMap.set(c.id, c);
  const mergedComments = Array.from(commentMap.values()).sort(
    (a, b) => a.createdAt - b.createdAt,
  );

  // 点赞保留其他用户的状态，senderUserId 的点赞以 incoming 最新状态为准
  const likeMap = new Map<string, InteractionLike>();
  for (const l of local.likes ?? []) {
    if (l.userId !== senderUserId && l.userId !== 'local_me') {
      likeMap.set(l.userId, l);
    } else if (l.userId === 'local_me' && !senderNickname) {
      likeMap.set(l.userId, l);
    }
  }
  for (const l of healedIncoming.likes ?? []) {
    likeMap.set(l.userId, l);
  }
  const mergedLikes = Array.from(likeMap.values()).sort(
    (a, b) => a.createdAt - b.createdAt,
  );

  return {
    ...base,
    createdBy: local.createdBy ?? healedIncoming.createdBy,
    updatedBy:
      (healedIncoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)
        ? (healedIncoming.updatedBy ?? local.updatedBy)
        : (local.updatedBy ?? healedIncoming.updatedBy),
    likes: mergedLikes.length > 0 ? mergedLikes : undefined,
    comments: mergedComments.length > 0 ? mergedComments : undefined,
    updatedAt: Math.max(local.updatedAt ?? 0, healedIncoming.updatedAt ?? 0),
  };
}

/**
 * 执行一次完整的双人中转双向同步（带并发去重锁）：
 * 1. 拉取伴侣的新增/编辑/删除变更、手账本与纪念日配置及互动动态
 * 2. 下载待签收照片并无损存入本机后，立刻发送 ACK 让云端物理删除照片分片（签收即焚）
 * 3. 推送本机尚未同步或已更新的所有可见内容、删除操作、手账本/纪念日、互动动态与照片
 */
export async function runCoupleRelaySync(
  serverUrl: string,
  token: string,
  coupleId: string,
  myUserId: string,
): Promise<RelaySyncResult> {
  if (inFlightSync) return inFlightSync;
  const task = executeCoupleRelaySync(serverUrl, token, coupleId, myUserId);
  inFlightSync = task;
  try {
    return await task;
  } finally {
    if (inFlightSync === task) {
      inFlightSync = null;
    }
  }
}

async function executeCoupleRelaySync(
  serverUrl: string,
  token: string,
  coupleId: string,
  myUserId: string,
): Promise<RelaySyncResult> {
  const cursor = loadSyncCursor(coupleId);
  const relayedSet = new Set(cursor.relayedMediaIds);
  const pushedVersions: Record<string, number> = { ...cursor.pushedVersions };
  let pushedSharedMetaHash = cursor.pushedSharedMetaHash;

  // 1. 拉取远端变更与待签收照片列表
  const pullRes = await apiFetch<{
    ok: boolean;
    latestSeq: number;
    ops: Array<{
      seq: number;
      senderUserId: string;
      entityType:
        | 'event'
        | 'plan'
        | 'note'
        | 'letter'
        | 'activity'
        | 'shared_meta';
      entityId: string;
      action: 'upsert' | 'delete';
      payload: unknown;
      updatedAt: number;
    }>;
    pendingMedia: Array<{
      mediaId: string;
      mimeType: string;
      totalChunks: number;
    }>;
  }>(serverUrl, `/api/sync/pull?sinceSeq=${cursor.lastSeq}`, { token });

  // 2. 先拉取并签收焚毁对方发来的中转照片
  let receivedMedia = 0;
  for (const pm of pullRes.pendingMedia) {
    const existingLocal = await db.media.get(pm.mediaId);
    if (!existingLocal) {
      const dl = await apiFetch<{
        ok: boolean;
        mediaId: string;
        mimeType: string;
        chunks: string[];
      }>(serverUrl, `/api/sync/media/${encodeURIComponent(pm.mediaId)}`, { token });

      const parts = dl.chunks.map((c) => base64ToUint8(c));
      const totalBytes = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const p of parts) {
        merged.set(p, offset);
        offset += p.byteLength;
      }
      const blob = new Blob([merged], { type: dl.mimeType || 'image/jpeg' });
      await saveRestoredMediaBlob(dl.mediaId, blob, dl.mimeType);
      receivedMedia += 1;
    }

    // 确认已安全落盘到本机后，立刻通知云端物理删除中转照片分片
    await apiFetch(
      serverUrl,
      `/api/sync/media/${encodeURIComponent(pm.mediaId)}/ack`,
      { method: 'POST', token },
    );
    relayedSet.add(pm.mediaId);
  }

  // 3. 将云端变更合入本机（既同步伴侣的新增修改，也支持本账号换新设备/新窗口完整拉回自己的历史手账）
  const prePullSettings = await settingsRepo.get();
  const partnerName = prePullSettings.accountSpace?.partner?.nickname || '伴侣';
  const ownName = prePullSettings.accountSpace?.account?.nickname || '我';
  let pulledOps = 0;
  for (const op of pullRes.ops) {
    const isFromMe = op.senderUserId === myUserId;
    const senderDisplayName = isFromMe ? ownName : partnerName;
    const opKey = `${op.entityType}:${op.entityId}`;
    // 若是本设备刚刚推送过完全相同版本的记录，则跳过避免重复写库
    if (isFromMe && op.action === 'upsert' && pushedVersions[opKey] === op.updatedAt) {
      continue;
    }

    if (op.entityType === 'event') {
      if (op.action === 'delete') {
        await db.events.delete(op.entityId);
        delete pushedVersions[`event:${op.entityId}`];
      } else if (op.payload) {
        const incoming = op.payload as JournalEvent;
        const local = await db.events.get(incoming.id);
        const merged = mergeCollaborativeEntity(
          local,
          incoming,
          op.senderUserId,
          senderDisplayName,
        );
        await db.events.put(merged);
        pushedVersions[`event:${merged.id}`] = merged.updatedAt;
      }
      pulledOps += 1;
    } else if (op.entityType === 'plan') {
      if (op.action === 'delete') {
        await db.plans.delete(op.entityId);
        delete pushedVersions[`plan:${op.entityId}`];
      } else if (op.payload) {
        const incoming = op.payload as LovePlan;
        const local = await db.plans.get(incoming.id);
        const merged = mergeCollaborativeEntity(
          local,
          incoming,
          op.senderUserId,
          senderDisplayName,
        );
        await db.plans.put(merged);
        pushedVersions[`plan:${merged.id}`] = merged.updatedAt;
      }
      pulledOps += 1;
    } else if (op.entityType === 'note') {
      if (op.action === 'delete') {
        await db.notes.delete(op.entityId);
        delete pushedVersions[`note:${op.entityId}`];
      } else if (op.payload) {
        const incoming = op.payload as QuickNote;
        const local = await db.notes.get(incoming.id);
        const merged = mergeCollaborativeEntity(
          local,
          incoming,
          op.senderUserId,
          senderDisplayName,
        );
        await db.notes.put(merged);
        pushedVersions[`note:${merged.id}`] = merged.updatedAt;
      }
      pulledOps += 1;
    } else if (op.entityType === 'letter') {
      if (op.action === 'delete') {
        await db.letters.delete(op.entityId);
        delete pushedVersions[`letter:${op.entityId}`];
      } else if (op.payload) {
        const incoming = op.payload as LoveLetter;
        const local = await db.letters.get(incoming.id);
        const merged = mergeCollaborativeEntity(
          local,
          incoming,
          op.senderUserId,
          senderDisplayName,
        );
        await db.letters.put(merged);
        pushedVersions[`letter:${merged.id}`] = merged.updatedAt;
      }
      pulledOps += 1;
    } else if (op.entityType === 'activity' && op.payload) {
      const incoming = op.payload as PartnerActivity;
      const existing = await db.activities.get(incoming.id);
      if (!existing) {
        await db.activities.put({
          ...incoming,
          actorUserId:
            incoming.actorUserId === 'local_me'
              ? op.senderUserId
              : incoming.actorUserId,
          actorNickname:
            !incoming.actorNickname || incoming.actorNickname === '我'
              ? senderDisplayName
              : incoming.actorNickname,
          // 自己以前发出的动态拉回新设备时默认已读，只有伴侣发来的新动态标红点
          readByMe: isFromMe,
        });
      }
      pushedVersions[`activity:${incoming.id}`] =
        incoming.updatedAt ?? incoming.createdAt;
      pulledOps += 1;
    } else if (op.entityType === 'shared_meta' && op.payload) {
      const incoming = op.payload as SharedCoupleMeta;
      const currentSettings = await settingsRepo.get();

      // 合并手账本列表与上锁状态（仅创建者可变更自己手账的密码锁）
      const bookMap = new Map<string, JournalBook>();
      for (const j of currentSettings.journals) {
        bookMap.set(j.id, j);
      }
      for (const incBook of incoming.journals ?? []) {
        const localBook = bookMap.get(incBook.id);
        bookMap.set(
          incBook.id,
          mergeSyncedJournalBook(
            localBook,
            incBook,
            op.senderUserId,
            senderDisplayName,
          ),
        );
      }
      const mergedJournals = Array.from(bookMap.values());

      // 合并纪念日与倒数日（按 id 去重合集，不覆盖清空本地已有条目）
      const annMap = new Map<string, AnniversaryItem>();
      for (const a of currentSettings.anniversaries) {
        annMap.set(a.id, a);
      }
      for (const incAnn of incoming.anniversaries ?? []) {
        annMap.set(incAnn.id, incAnn);
      }
      const mergedAnns = Array.from(annMap.values());

      const hadNoAnns = currentSettings.anniversaries.length === 0;
      const nextFeaturedIds =
        hadNoAnns && (incoming.featuredBannerIds?.length ?? 0) > 0
          ? incoming.featuredBannerIds
          : hadNoAnns && mergedAnns.length > 0
            ? [mergedAnns[0].id]
            : currentSettings.featuredBannerIds;

      const updatedSettings = await settingsRepo.save({
        journals: mergedJournals,
        anniversaries: mergedAnns,
        loveStartDate:
          hadNoAnns && incoming.loveStartDate
            ? incoming.loveStartDate
            : currentSettings.loveStartDate,
        featuredBannerIds: nextFeaturedIds,
        featuredBannerId: nextFeaturedIds?.[0],
      });

      pushedSharedMetaHash = buildSharedMetaSignature({
        journals: updatedSettings.journals,
        anniversaries: updatedSettings.anniversaries,
        loveStartDate: updatedSettings.loveStartDate,
        featuredBannerIds: updatedSettings.featuredBannerIds,
      });
      pulledOps += 1;
    }
  }

  // 4. 收集本机所有未推送或已修改的记录、手账本/纪念日、删除记录与动态推送至中转站
  const now = Date.now();
  const [events, plans, notes, letters, activities, latestSettings] =
    await Promise.all([
      db.events.toArray(),
      db.plans.toArray(),
      db.notes.toArray(),
      db.letters.toArray(),
      db.activities.toArray(),
      settingsRepo.get(),
    ]);

  const opsToPush: Array<{
    entityType:
      | 'event'
      | 'plan'
      | 'note'
      | 'letter'
      | 'activity'
      | 'shared_meta';
    entityId: string;
    action: 'upsert' | 'delete';
    payload?: unknown;
    updatedAt: number;
  }> = [];
  const referencedMediaToSend = new Set<string>();

  const myNickname = latestSettings.accountSpace?.account?.nickname || '我';

  for (const ev of events) {
    const key = `event:${ev.id}`;
    const ver = ev.updatedAt ?? ev.createdAt ?? now;
    if (pushedVersions[key] !== ver) {
      const normalized = normalizeCollaborativeOwner(ev, myUserId, myNickname);
      opsToPush.push({
        entityType: 'event',
        entityId: ev.id,
        action: 'upsert',
        payload: normalized,
        updatedAt: ver,
      });
      pushedVersions[key] = ver;
      if (ev.coverMediaId) referencedMediaToSend.add(ev.coverMediaId);
      for (const mid of ev.mediaIds) referencedMediaToSend.add(mid);
    }
  }
  for (const p of plans) {
    const key = `plan:${p.id}`;
    const ver = p.updatedAt ?? p.createdAt ?? now;
    if (pushedVersions[key] !== ver) {
      const normalized = normalizeCollaborativeOwner(p, myUserId, myNickname);
      opsToPush.push({
        entityType: 'plan',
        entityId: p.id,
        action: 'upsert',
        payload: normalized,
        updatedAt: ver,
      });
      pushedVersions[key] = ver;
      for (const it of p.items) {
        if (it.photoMediaId) referencedMediaToSend.add(it.photoMediaId);
      }
    }
  }
  for (const n of notes) {
    const key = `note:${n.id}`;
    const ver = n.updatedAt ?? n.createdAt ?? now;
    if (pushedVersions[key] !== ver) {
      const normalized = normalizeCollaborativeOwner(n, myUserId, myNickname);
      opsToPush.push({
        entityType: 'note',
        entityId: n.id,
        action: 'upsert',
        payload: normalized,
        updatedAt: ver,
      });
      pushedVersions[key] = ver;
      if (n.photoMediaId) referencedMediaToSend.add(n.photoMediaId);
    }
  }
  for (const l of letters) {
    const key = `letter:${l.id}`;
    const ver = l.updatedAt ?? l.createdAt ?? now;
    if (pushedVersions[key] !== ver) {
      const normalized = normalizeCollaborativeOwner(l, myUserId, myNickname);
      opsToPush.push({
        entityType: 'letter',
        entityId: l.id,
        action: 'upsert',
        payload: normalized,
        updatedAt: ver,
      });
      pushedVersions[key] = ver;
    }
  }
  for (const act of activities) {
    const key = `activity:${act.id}`;
    const ver = act.updatedAt ?? act.createdAt;
    if (
      (act.actorUserId === myUserId || act.actorUserId === 'local_me') &&
      pushedVersions[key] !== ver
    ) {
      opsToPush.push({
        entityType: 'activity',
        entityId: act.id,
        action: 'upsert',
        payload: {
          ...act,
          actorUserId: myUserId,
          actorNickname:
            latestSettings.accountSpace?.account?.nickname || act.actorNickname,
        },
        updatedAt: ver,
      });
      pushedVersions[key] = ver;
    }
  }

  // 同步多手账本列表、每本密码锁状态、自定义封面与纪念日配置（使用确定性时间戳，杜绝轮询重复推送）
  let normalizedLocalBooks = false;
  const normalizedJournalsForPush: JournalBook[] = latestSettings.journals.map((j) => {
    const needsMyOwner =
      (!j.ownerUserId || j.ownerUserId === 'local_me') &&
      (j.id !== 'journal_default' || Boolean(j.passwordHash));
    if (needsMyOwner) {
      normalizedLocalBooks = true;
      return {
        ...j,
        ownerUserId: myUserId,
        ownerNickname: myNickname,
        lockUpdatedAt: j.lockUpdatedAt ?? (j.passwordHash ? j.createdAt || 1 : undefined),
      };
    }
    return j;
  });
  if (normalizedLocalBooks) {
    await settingsRepo.save({ journals: normalizedJournalsForPush });
  }

  const sharedMetaPayload: SharedCoupleMeta = {
    journals: normalizedJournalsForPush,
    anniversaries: latestSettings.anniversaries,
    loveStartDate: latestSettings.loveStartDate,
    featuredBannerIds: latestSettings.featuredBannerIds,
    updatedAt: now,
  };
  const nextSharedHash = buildSharedMetaSignature(sharedMetaPayload);
  const hasMeaningfulSharedMeta =
    sharedMetaPayload.anniversaries.length > 0 ||
    sharedMetaPayload.journals.length > 1 ||
    sharedMetaPayload.journals.some(
      (j) => Boolean(j.coverMediaId) || Boolean(j.passwordHash) || Boolean(j.lockUpdatedAt),
    ) ||
    Boolean(pushedSharedMetaHash);
  if (hasMeaningfulSharedMeta && nextSharedHash !== pushedSharedMetaHash) {
    opsToPush.push({
      entityType: 'shared_meta',
      entityId: 'couple_shared_meta',
      action: 'upsert',
      payload: sharedMetaPayload,
      updatedAt: now,
    });
    for (const j of sharedMetaPayload.journals) {
      if (j.coverMediaId) referencedMediaToSend.add(j.coverMediaId);
    }
    pushedSharedMetaHash = nextSharedHash;
  }

  // 推送待同步的删除记录
  const pendingDeletes = loadPendingDeletes();
  for (const del of pendingDeletes) {
    opsToPush.push({
      entityType: del.entityType,
      entityId: del.entityId,
      action: 'delete',
      updatedAt: del.deletedAt,
    });
    delete pushedVersions[`${del.entityType}:${del.entityId}`];
  }

  let sentMedia = 0;
  for (const mid of referencedMediaToSend) {
    if (relayedSet.has(mid)) continue;
    const asset = await db.media.get(mid);
    if (!asset) continue;
    const buf = new Uint8Array(await asset.blob.arrayBuffer());
    const totalChunks = Math.max(1, Math.ceil(buf.byteLength / CHUNK_BYTE_SIZE));
    for (let idx = 0; idx < totalChunks; idx++) {
      const slice = buf.subarray(
        idx * CHUNK_BYTE_SIZE,
        Math.min(buf.byteLength, (idx + 1) * CHUNK_BYTE_SIZE),
      );
      await apiFetch(serverUrl, '/api/sync/media/upload', {
        method: 'POST',
        token,
        body: {
          mediaId: asset.id,
          mimeType: asset.mimeType || 'image/jpeg',
          contentHash: asset.contentHash,
          totalChunks,
          chunkIndex: idx,
          totalSize: buf.byteLength,
          dataBase64: uint8ToBase64(slice),
        },
      });
    }
    relayedSet.add(mid);
    sentMedia += 1;
  }

  let finalSeq = pullRes.latestSeq;
  if (opsToPush.length > 0) {
    const pushRes = await apiFetch<{
      ok: boolean;
      inserted: number;
      latestSeq: number;
    }>(serverUrl, '/api/sync/push', {
      method: 'POST',
      token,
      body: { ops: opsToPush },
    });
    finalSeq = Math.max(finalSeq, pushRes.latestSeq);
    if (pendingDeletes.length > 0) {
      clearPendingDeletes();
    }
  }

  saveSyncCursor(coupleId, {
    lastSeq: finalSeq,
    pushedVersions,
    pushedSharedMetaHash,
    relayedMediaIds: Array.from(relayedSet),
  });

  return {
    pulledOps,
    pushedOps: opsToPush.length,
    receivedMedia,
    sentMedia,
  };
}
