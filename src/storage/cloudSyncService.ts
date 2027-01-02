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
import {
  PREVIEW_ONLY_HASH_MARKER,
  saveFastPreviewMediaBlob,
  saveRestoredMediaBlob,
} from './mediaService';

export const PRODUCTION_CLOUD_SYNC_URL = 'https://sync.xx1ove.dpdns.org';
export const LEGACY_WORKERS_DEV_URL =
  'https://xx1ove-cloud-sync.xx1ove-cloud-sync.workers.dev';
export const LOCAL_CLOUD_SYNC_URL = 'http://127.0.0.1:8787';

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const DEFAULT_CLOUD_SYNC_URL =
  viteEnv?.VITE_SYNC_SERVER_URL?.trim() ||
  PRODUCTION_CLOUD_SYNC_URL;

const CHUNK_BYTE_SIZE = 750 * 1024; // 750 KB/片，base64 后约 1.0 MB，绝大多数照片 1 片传完且安全低于 D1 单行 2 MB 上限
const THUMB_RELAY_PREFIX = '__thumb__';
const PREVIEW_THRESHOLD_BYTES = 120 * 1024; // 超过 120 KB 的照片先秒传缩略图预览，后台再补高清原图

export interface CoupleSyncSocketHandle {
  dispose: () => void;
}

/**
 * 建立 Cloudflare 免费 Durable Object 休眠 WebSocket 长连接：
 * - 伴侣一保存，服务端 0 等待广播 sync_nudge，客户端立刻静默拉取（约 1 秒到达）
 * - 断线自动退避重连，后台切走时暂停心跳省电，失败自动无感回退到定时轮询
 */
export function connectCoupleSyncSocket(
  serverUrl: string,
  token: string,
  onNudge: () => void,
  onStatusChange?: (connected: boolean) => void,
): CoupleSyncSocketHandle {
  if (typeof WebSocket === 'undefined') {
    onStatusChange?.(false);
    return { dispose: () => {} };
  }

  const base = normalizeUrl(serverUrl)
    .replace(/^https:\/\//i, 'wss://')
    .replace(/^http:\/\//i, 'ws://');
  const wsUrl = `${base}/api/sync/ws?token=${encodeURIComponent(token)}`;

  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;
  let attempt = 0;

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    const delays = [2000, 4000, 8000, 15000, 25000];
    const delay = delays[Math.min(attempt, delays.length - 1)];
    attempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (disposed) return;
    clearTimers();
    try {
      const socket = new WebSocket(wsUrl);
      ws = socket;

      socket.onopen = () => {
        if (disposed || ws !== socket) return;
        attempt = 0;
        onStatusChange?.(true);
        pingTimer = window.setInterval(() => {
          if (
            socket.readyState === WebSocket.OPEN &&
            document.visibilityState === 'visible'
          ) {
            try {
              socket.send('ping');
            } catch {
              // ignore
            }
          }
        }, 45_000);
      };

      socket.onmessage = (ev) => {
        if (disposed || typeof ev.data !== 'string') return;
        if (ev.data === 'pong') return;
        try {
          const parsed = JSON.parse(ev.data) as { type?: string };
          if (parsed.type === 'sync_nudge') {
            onNudge();
          }
        } catch {
          // ignore non-json frames
        }
      };

      socket.onclose = () => {
        if (ws === socket) ws = null;
        clearTimers();
        onStatusChange?.(false);
        scheduleReconnect();
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          // ignore
        }
      };
    } catch {
      onStatusChange?.(false);
      scheduleReconnect();
    }
  };

  connect();

  return {
    dispose: () => {
      disposed = true;
      clearTimers();
      onStatusChange?.(false);
      if (ws) {
        try {
          ws.close(1000, 'dispose');
        } catch {
          // ignore
        }
        ws = null;
      }
    },
  };
}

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
    timeoutMs?: number;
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

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? 18_000;
  const timer =
    controller && timeoutMs > 0
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('中转服务响应超时，请稍后重试');
    }
    throw new Error('无法连接到中转服务，请确认服务地址或网络已连通');
  } finally {
    if (timer !== null) window.clearTimeout(timer);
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
  // v5 升级为单轮不跳号双向交换游标，旧版设备首次同步自动从 seq=0 幂等补齐所有遗漏记录
  return `xx1ove_sync_state_v5_${coupleId}`;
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
let queuedSyncArgs: {
  serverUrl: string;
  token: string;
  coupleId: string;
  myUserId: string;
} | null = null;

export interface RelaySyncResult {
  pulledOps: number;
  pushedOps: number;
  receivedMedia: number;
  sentMedia: number;
  failedMedia?: number;
  elapsedMs?: number;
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

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  let nextIdx = 0;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        await worker(items[idx]);
      }
    }),
  );
}

/**
 * 执行一次完整的双人中转双向同步（带并发排队补跑，绝不丢弃同步期间的新建保存）：
 * 1. 先通过单次 POST /api/sync/exchange 完成「文字/记录/点赞/评论/手账本/纪念日」双向合并（不跳号、1 次往返即到达）
 * 2. 再以 3 路并发下载待签收照片并批量签收即焚，同时以 3 路并发上传本机新照片（单张失败不阻塞文字与其他照片）
 */
export async function runCoupleRelaySync(
  serverUrl: string,
  token: string,
  coupleId: string,
  myUserId: string,
): Promise<RelaySyncResult> {
  if (inFlightSync) {
    // 同步进行中又触发了新保存/新同步：记录补跑请求，等本轮结束立即自动补发
    queuedSyncArgs = { serverUrl, token, coupleId, myUserId };
    return inFlightSync;
  }

  const runLoop = async (): Promise<RelaySyncResult> => {
    let currentArgs = { serverUrl, token, coupleId, myUserId };
    let total: RelaySyncResult = {
      pulledOps: 0,
      pushedOps: 0,
      receivedMedia: 0,
      sentMedia: 0,
      failedMedia: 0,
      elapsedMs: 0,
    };
    const startedAt = Date.now();

    for (let pass = 0; pass < 3; pass++) {
      queuedSyncArgs = null;
      const r = await executeCoupleRelaySync(
        currentArgs.serverUrl,
        currentArgs.token,
        currentArgs.coupleId,
        currentArgs.myUserId,
      );
      total = {
        pulledOps: total.pulledOps + r.pulledOps,
        pushedOps: total.pushedOps + r.pushedOps,
        receivedMedia: total.receivedMedia + r.receivedMedia,
        sentMedia: total.sentMedia + r.sentMedia,
        failedMedia: (total.failedMedia ?? 0) + (r.failedMedia ?? 0),
        elapsedMs: Date.now() - startedAt,
      };
      if (!queuedSyncArgs) break;
      currentArgs = queuedSyncArgs;
    }
    return total;
  };

  const task = runLoop();
  inFlightSync = task;
  try {
    return await task;
  } finally {
    if (inFlightSync === task) {
      inFlightSync = null;
      queuedSyncArgs = null;
    }
  }
}

interface SyncExchangeOp {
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
}

interface SyncPendingMedia {
  mediaId: string;
  mimeType: string;
  totalChunks: number;
}

interface SyncExchangeResponse {
  ok: boolean;
  inserted: number;
  latestSeq: number;
  hasMore?: boolean;
  ops: SyncExchangeOp[];
  pendingMedia: SyncPendingMedia[];
}

async function executeCoupleRelaySync(
  serverUrl: string,
  token: string,
  coupleId: string,
  myUserId: string,
): Promise<RelaySyncResult> {
  const startedAt = Date.now();
  const cursor = loadSyncCursor(coupleId);
  const relayedSet = new Set(cursor.relayedMediaIds);
  const pushedVersions: Record<string, number> = { ...cursor.pushedVersions };
  let pushedSharedMetaHash = cursor.pushedSharedMetaHash;

  // 1. 先在本地快速收集所有新增/编辑/删除操作与需要补传的照片 ID（0 网络耗时）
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
    }
    if (ev.coverMediaId) referencedMediaToSend.add(ev.coverMediaId);
    for (const mid of ev.mediaIds) referencedMediaToSend.add(mid);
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
    }
    for (const it of p.items) {
      if (it.photoMediaId) referencedMediaToSend.add(it.photoMediaId);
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
    }
    if (n.photoMediaId) referencedMediaToSend.add(n.photoMediaId);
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
    pushedSharedMetaHash = nextSharedHash;
  }
  for (const j of sharedMetaPayload.journals) {
    if (j.coverMediaId) referencedMediaToSend.add(j.coverMediaId);
  }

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

  // 2. 单轮合并双向交换：1 次 HTTP 往返同时推完本机变更 + 拉回对方全部增量（含分页兜底，绝对不跳号）
  let currentSeq = cursor.lastSeq;
  const allPulledOps: SyncExchangeOp[] = [];
  const pendingMediaMap = new Map<string, SyncPendingMedia>();
  let outgoingBatch = opsToPush;

  for (let page = 0; page < 10; page++) {
    const exRes = await apiFetch<SyncExchangeResponse>(
      serverUrl,
      '/api/sync/exchange',
      {
        method: 'POST',
        token,
        body: {
          sinceSeq: currentSeq,
          ops: outgoingBatch,
        },
        timeoutMs: 20_000,
      },
    );
    if (outgoingBatch.length > 0 && pendingDeletes.length > 0) {
      clearPendingDeletes();
    }
    outgoingBatch = [];
    currentSeq = Math.max(currentSeq, exRes.latestSeq);
    allPulledOps.push(...exRes.ops);
    for (const pm of exRes.pendingMedia) {
      pendingMediaMap.set(pm.mediaId, pm);
    }
    if (!exRes.hasMore) break;
  }

  // 3. 立即将拉到的全部文字、手账本、动态、点赞与评论写入本机（界面毫秒级刷新，不必苦等照片传完）
  const partnerName = latestSettings.accountSpace?.partner?.nickname || '伴侣';
  const ownName = latestSettings.accountSpace?.account?.nickname || '我';
  let pulledOps = 0;

  for (const op of allPulledOps) {
    const isFromMe = op.senderUserId === myUserId;
    const senderDisplayName = isFromMe ? ownName : partnerName;
    const opKey = `${op.entityType}:${op.entityId}`;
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
          readByMe: isFromMe,
        });
      }
      pushedVersions[`activity:${incoming.id}`] =
        incoming.updatedAt ?? incoming.createdAt;
      pulledOps += 1;
    } else if (op.entityType === 'shared_meta' && op.payload) {
      const incoming = op.payload as SharedCoupleMeta;
      const currentSettings = await settingsRepo.get();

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

  // 先持久化文字同步游标，即使后续某张大图弱网超时，文字记录也已 100% 落盘不丢失
  saveSyncCursor(coupleId, {
    lastSeq: currentSeq,
    pushedVersions,
    pushedSharedMetaHash,
    relayedMediaIds: Array.from(relayedSet),
  });

  // 4. 并发下载待签收照片 + 并发上传本机新照片（3 路并发，单图隔离容错）
  let receivedMedia = 0;
  let sentMedia = 0;
  let failedMedia = 0;
  const ackMediaIds: string[] = [];

  const pendingMediaList = Array.from(pendingMediaMap.values());
  // 优先下载轻量缩略图预览（~30KB 秒出画面），再并发下载高清原图无缝升级
  const pendingThumbList = pendingMediaList.filter((pm) =>
    pm.mediaId.startsWith(THUMB_RELAY_PREFIX),
  );
  const pendingFullList = pendingMediaList.filter(
    (pm) => !pm.mediaId.startsWith(THUMB_RELAY_PREFIX),
  );
  const outgoingMediaList = Array.from(referencedMediaToSend).filter(
    (mid) => !relayedSet.has(mid) && !pendingMediaMap.has(mid),
  );

  const downloadMediaBytes = async (mediaId: string) => {
    const dl = await apiFetch<{
      ok: boolean;
      mediaId: string;
      mimeType: string;
      chunks: string[];
    }>(serverUrl, `/api/sync/media/${encodeURIComponent(mediaId)}`, {
      token,
      timeoutMs: 35_000,
    });
    if (!dl.chunks || dl.chunks.length === 0) return null;
    const parts = dl.chunks.map((c) => base64ToUint8(c));
    const totalBytes = parts.reduce((acc, p) => acc + p.byteLength, 0);
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const p of parts) {
      merged.set(p, offset);
      offset += p.byteLength;
    }
    return {
      mimeType: dl.mimeType || 'image/jpeg',
      blob: new Blob([merged], { type: dl.mimeType || 'image/jpeg' }),
    };
  };

  await Promise.all([
    // 4a. 下载伴侣发来的照片：先秒收缩略图立刻显现卡片，再并发收高清原图无缝替换
    (async () => {
      await runWithConcurrency(pendingThumbList, 4, async (pm) => {
        try {
          const realId = pm.mediaId.slice(THUMB_RELAY_PREFIX.length);
          const existingLocal = await db.media.get(realId);
          if (!existingLocal) {
            const downloaded = await downloadMediaBytes(pm.mediaId);
            if (downloaded) {
              await saveFastPreviewMediaBlob(
                realId,
                downloaded.blob,
                downloaded.mimeType,
              );
            }
          }
          ackMediaIds.push(pm.mediaId);
        } catch {
          // 预览图下载失败不阻断高清图下载
        }
      });

      await runWithConcurrency(pendingFullList, 3, async (pm) => {
        try {
          const existingLocal = await db.media.get(pm.mediaId);
          const needsFullUpgrade =
            !existingLocal ||
            existingLocal.contentHash === PREVIEW_ONLY_HASH_MARKER;
          if (needsFullUpgrade) {
            const downloaded = await downloadMediaBytes(pm.mediaId);
            if (!downloaded) {
              failedMedia += 1;
              return;
            }
            await saveRestoredMediaBlob(
              pm.mediaId,
              downloaded.blob,
              downloaded.mimeType,
            );
            receivedMedia += 1;
          }
          ackMediaIds.push(pm.mediaId);
          relayedSet.add(pm.mediaId);
        } catch {
          failedMedia += 1;
        }
      });
    })(),

    // 4b. 上传本机新照片：大图先秒传 ~30KB 缩略图让对方 1 秒出图，紧接着并发传高清原图
    (async () => {
      const assetsToUpload: Array<{
        id: string;
        blob: Blob;
        thumbBlob: Blob;
        mimeType: string;
        contentHash?: string;
      }> = [];
      for (const mid of outgoingMediaList) {
        const asset = await db.media.get(mid);
        if (asset && asset.contentHash !== PREVIEW_ONLY_HASH_MARKER) {
          assetsToUpload.push(asset);
        }
      }

      // 第一阶段：大图先秒发轻量缩略图（单片 ~30KB）
      await runWithConcurrency(assetsToUpload, 4, async (asset) => {
        if (
          asset.blob.size <= PREVIEW_THRESHOLD_BYTES ||
          !asset.thumbBlob ||
          asset.thumbBlob.size >= asset.blob.size * 0.65
        ) {
          return;
        }
        const thumbRelayId = `${THUMB_RELAY_PREFIX}${asset.id}`;
        if (relayedSet.has(thumbRelayId)) return;
        try {
          const tBuf = new Uint8Array(await asset.thumbBlob.arrayBuffer());
          if (tBuf.byteLength > CHUNK_BYTE_SIZE) return;
          await apiFetch(serverUrl, '/api/sync/media/upload', {
            method: 'POST',
            token,
            timeoutMs: 15_000,
            body: {
              mediaId: thumbRelayId,
              mimeType: asset.thumbBlob.type || 'image/jpeg',
              totalChunks: 1,
              chunkIndex: 0,
              totalSize: tBuf.byteLength,
              dataBase64: uint8ToBase64(tBuf),
            },
          });
          relayedSet.add(thumbRelayId);
        } catch {
          // 预览上传失败直接继续传高清原图
        }
      });

      // 第二阶段：3 路并发传高清原图
      await runWithConcurrency(assetsToUpload, 3, async (asset) => {
        try {
          const buf = new Uint8Array(await asset.blob.arrayBuffer());
          const totalChunks = Math.max(
            1,
            Math.ceil(buf.byteLength / CHUNK_BYTE_SIZE),
          );
          const chunkIndices = Array.from({ length: totalChunks }, (_, i) => i);
          await runWithConcurrency(chunkIndices, 2, async (idx) => {
            const slice = buf.subarray(
              idx * CHUNK_BYTE_SIZE,
              Math.min(buf.byteLength, (idx + 1) * CHUNK_BYTE_SIZE),
            );
            await apiFetch(serverUrl, '/api/sync/media/upload', {
              method: 'POST',
              token,
              timeoutMs: 35_000,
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
          });
          relayedSet.add(asset.id);
          sentMedia += 1;
        } catch {
          failedMedia += 1;
        }
      });
    })(),
  ]);

  // 5. 一次批量请求签收焚毁已落盘的所有中转照片
  if (ackMediaIds.length > 0) {
    await apiFetch(serverUrl, '/api/sync/media/ack-batch', {
      method: 'POST',
      token,
      body: { mediaIds: ackMediaIds },
      timeoutMs: 15_000,
    }).catch(() => {});
  }

  saveSyncCursor(coupleId, {
    lastSeq: currentSeq,
    pushedVersions,
    pushedSharedMetaHash,
    relayedMediaIds: Array.from(relayedSet),
  });

  return {
    pulledOps,
    pushedOps: opsToPush.length,
    receivedMedia,
    sentMedia,
    failedMedia,
    elapsedMs: Date.now() - startedAt,
  };
}
