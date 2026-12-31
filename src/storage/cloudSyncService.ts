import type {
  JournalEvent,
  LoveLetter,
  LovePlan,
  PartnerInvite,
  QuickNote,
} from '../types/models';
import { db } from './db';
import { saveRestoredMediaBlob } from './mediaService';

export const PRODUCTION_CLOUD_SYNC_URL =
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
  emailProvider: 'brevo' | 'resend' | 'dev_preview';
}> {
  return apiFetch(serverUrl, '/api/health');
}

export async function sendEmailCode(
  serverUrl: string,
  email: string,
): Promise<{
  ok: boolean;
  provider: 'brevo' | 'resend' | 'dev_preview';
  devCode?: string;
}> {
  return apiFetch(serverUrl, '/api/auth/send-code', {
    method: 'POST',
    body: { email, purpose: 'register' },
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
  return `xx1ove_sync_state_${coupleId}`;
}

interface LocalSyncCursor {
  lastSeq: number;
  lastPushAt: number;
  relayedMediaIds: string[];
}

function loadSyncCursor(coupleId: string): LocalSyncCursor {
  try {
    const raw = localStorage.getItem(syncMetaKey(coupleId));
    if (!raw) return { lastSeq: 0, lastPushAt: 0, relayedMediaIds: [] };
    const parsed = JSON.parse(raw) as Partial<LocalSyncCursor>;
    return {
      lastSeq: typeof parsed.lastSeq === 'number' ? parsed.lastSeq : 0,
      lastPushAt: typeof parsed.lastPushAt === 'number' ? parsed.lastPushAt : 0,
      relayedMediaIds: Array.isArray(parsed.relayedMediaIds)
        ? parsed.relayedMediaIds
        : [],
    };
  } catch {
    return { lastSeq: 0, lastPushAt: 0, relayedMediaIds: [] };
  }
}

function saveSyncCursor(coupleId: string, cursor: LocalSyncCursor): void {
  try {
    localStorage.setItem(syncMetaKey(coupleId), JSON.stringify(cursor));
  } catch {
    // ignore storage quota errors
  }
}

export interface RelaySyncResult {
  pulledOps: number;
  pushedOps: number;
  receivedMedia: number;
  sentMedia: number;
}

/**
 * 执行一次完整的双人中转双向同步：
 * 1. 拉取伴侣的新增/编辑/删除变更
 * 2. 下载待签收照片并无损存入本机后，立刻发送 ACK 让云端物理删除照片分片（签收即焚）
 * 3. 推送本机最新变更与待中转的新照片
 */
export async function runCoupleRelaySync(
  serverUrl: string,
  token: string,
  coupleId: string,
  myUserId: string,
): Promise<RelaySyncResult> {
  const cursor = loadSyncCursor(coupleId);
  const relayedSet = new Set(cursor.relayedMediaIds);

  // 1. 拉取远端变更与待签收照片列表
  const pullRes = await apiFetch<{
    ok: boolean;
    latestSeq: number;
    ops: Array<{
      seq: number;
      senderUserId: string;
      entityType: 'event' | 'plan' | 'note' | 'letter';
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

  // 3. 将伴侣发来的文本/记录变更合入本机（同 ID 取 updatedAt 更新的）
  let pulledOps = 0;
  for (const op of pullRes.ops) {
    if (op.senderUserId === myUserId) continue;
    if (op.entityType === 'event') {
      if (op.action === 'delete') {
        await db.events.delete(op.entityId);
      } else if (op.payload) {
        const incoming = op.payload as JournalEvent;
        const local = await db.events.get(incoming.id);
        if (!local || (incoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)) {
          await db.events.put(incoming);
        }
      }
      pulledOps += 1;
    } else if (op.entityType === 'plan') {
      if (op.action === 'delete') {
        await db.plans.delete(op.entityId);
      } else if (op.payload) {
        const incoming = op.payload as LovePlan;
        const local = await db.plans.get(incoming.id);
        if (!local || (incoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)) {
          await db.plans.put(incoming);
        }
      }
      pulledOps += 1;
    } else if (op.entityType === 'note') {
      if (op.action === 'delete') {
        await db.notes.delete(op.entityId);
      } else if (op.payload) {
        const incoming = op.payload as QuickNote;
        const local = await db.notes.get(incoming.id);
        if (!local || (incoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)) {
          await db.notes.put(incoming);
        }
      }
      pulledOps += 1;
    } else if (op.entityType === 'letter') {
      if (op.action === 'delete') {
        await db.letters.delete(op.entityId);
      } else if (op.payload) {
        const incoming = op.payload as LoveLetter;
        const local = await db.letters.get(incoming.id);
        if (!local || (incoming.updatedAt ?? 0) >= (local.updatedAt ?? 0)) {
          await db.letters.put(incoming);
        }
      }
      pulledOps += 1;
    }
  }

  // 4. 收集本机新增/修改的记录并推送至中转站
  const pushThreshold = cursor.lastPushAt;
  const now = Date.now();
  const [events, plans, notes, letters] = await Promise.all([
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.letters.toArray(),
  ]);

  const opsToPush: Array<{
    entityType: 'event' | 'plan' | 'note' | 'letter';
    entityId: string;
    action: 'upsert';
    payload: unknown;
    updatedAt: number;
  }> = [];
  const referencedMediaToSend = new Set<string>();

  for (const ev of events) {
    if ((ev.updatedAt ?? 0) > pushThreshold) {
      opsToPush.push({
        entityType: 'event',
        entityId: ev.id,
        action: 'upsert',
        payload: ev,
        updatedAt: ev.updatedAt,
      });
      if (ev.coverMediaId) referencedMediaToSend.add(ev.coverMediaId);
      for (const mid of ev.mediaIds) referencedMediaToSend.add(mid);
    }
  }
  for (const p of plans) {
    if ((p.updatedAt ?? 0) > pushThreshold) {
      opsToPush.push({
        entityType: 'plan',
        entityId: p.id,
        action: 'upsert',
        payload: p,
        updatedAt: p.updatedAt,
      });
      for (const it of p.items) {
        if (it.photoMediaId) referencedMediaToSend.add(it.photoMediaId);
      }
    }
  }
  for (const n of notes) {
    if ((n.updatedAt ?? 0) > pushThreshold) {
      opsToPush.push({
        entityType: 'note',
        entityId: n.id,
        action: 'upsert',
        payload: n,
        updatedAt: n.updatedAt,
      });
      if (n.photoMediaId) referencedMediaToSend.add(n.photoMediaId);
    }
  }
  for (const l of letters) {
    if ((l.updatedAt ?? 0) > pushThreshold) {
      opsToPush.push({
        entityType: 'letter',
        entityId: l.id,
        action: 'upsert',
        payload: l,
        updatedAt: l.updatedAt,
      });
    }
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
  }

  saveSyncCursor(coupleId, {
    lastSeq: finalSeq,
    lastPushAt: now,
    relayedMediaIds: Array.from(relayedSet),
  });

  return {
    pulledOps,
    pushedOps: opsToPush.length,
    receivedMedia,
    sentMedia,
  };
}
