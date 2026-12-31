import {
  ChevronDown,
  ChevronRight,
  Heart,
  MessageCircle,
  PenLine,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ActivityAction,
  ActivityTargetType,
  AuthorRef,
  InteractionComment,
  InteractionLike,
  PartnerActivity,
} from '../types/models';

export function formatShortDateTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}.${dd} ${hh}:${mi}`;
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  return formatShortDateTime(ts);
}

/**
 * 统一双人视角称呼：
 * - 当前登录账号本人（或未登录时的本机记录）一律显示「我」
 * - 伴侣一律显示对方昵称（若遇到历史登录前遗留的「我 / local_me」，自动映射为伴侣昵称）
 */
export function resolvePerspectiveName(
  userId: string | undefined,
  storedNickname: string | undefined,
  currentUserId: string,
  partnerNickname?: string,
): string {
  const isLoggedIn = currentUserId !== 'local_me';
  if (userId && userId === currentUserId) {
    return '我';
  }
  if (!isLoggedIn && (!userId || userId === 'local_me')) {
    return '我';
  }
  if (storedNickname && storedNickname !== '我') {
    return storedNickname;
  }
  return partnerNickname || '伴侣';
}

/**
 * 小巧奶油手账作者印记条：记录是谁创建、谁最近更新编辑
 */
export function AuthorStamp({
  createdBy,
  updatedBy,
  createdAt,
  updatedAt,
  currentUserId = 'local_me',
  partnerNickname,
  compact = false,
  className = '',
}: {
  createdBy?: AuthorRef;
  updatedBy?: AuthorRef;
  createdAt: number;
  updatedAt?: number;
  currentUserId?: string;
  partnerNickname?: string;
  compact?: boolean;
  className?: string;
}) {
  const creator = createdBy
    ? resolvePerspectiveName(
        createdBy.userId,
        createdBy.nickname,
        currentUserId,
        partnerNickname,
      )
    : '我';
  const editor = updatedBy
    ? resolvePerspectiveName(
        updatedBy.userId,
        updatedBy.nickname,
        currentUserId,
        partnerNickname,
      )
    : undefined;
  const effectiveUpdated = updatedAt ?? createdAt;
  const hasMeaningfulEdit =
    Boolean(editor && editor !== creator) || effectiveUpdated - createdAt > 60_000;

  let text = `${creator} 创建 · ${formatShortDateTime(createdAt)}`;
  if (hasMeaningfulEdit) {
    if (editor && editor !== creator) {
      text = `${creator} 创建 · ${editor} 编辑于 ${formatShortDateTime(effectiveUpdated)}`;
    } else {
      text = `${creator} 创建 · 更新于 ${formatShortDateTime(effectiveUpdated)}`;
    }
  }

  return (
    <div
      className={`inline-flex max-w-full items-center gap-1 rounded-full border border-[#E5D3BE] bg-[#FAF4E8]/85 px-2 py-0.5 text-[#8A7060] ${
        compact ? 'text-[10px]' : 'text-[11px]'
      } font-bold ${className}`}
    >
      <PenLine className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
      <span className="truncate font-journal-num">{text}</span>
    </div>
  );
}

/**
 * 事件详情 / 随笔 / 计划通用的点赞与评论互动组件
 */
export function InteractionPanel({
  likes = [],
  comments = [],
  currentUserId,
  partnerNickname,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  compact = false,
  defaultCommentsOpen = false,
}: {
  likes?: InteractionLike[];
  comments?: InteractionComment[];
  currentUserId: string;
  partnerNickname?: string;
  onToggleLike: () => void | Promise<void>;
  onAddComment: (text: string) => void | Promise<void>;
  onDeleteComment?: (commentId: string) => void | Promise<void>;
  compact?: boolean;
  defaultCommentsOpen?: boolean;
}) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(
    defaultCommentsOpen ? true : null,
  );
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const commentsOpen =
    manualOpen !== null ? manualOpen : !compact || comments.length > 0;
  const likedByMe = likes.some((l) => l.userId === currentUserId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await onAddComment(clean);
      setDraft('');
      setManualOpen(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {/* 点赞与评论计数按钮栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void onToggleLike();
          }}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border-[1.4px] transition ${
            compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[12px]'
          } font-extrabold ${
            likedByMe
              ? 'border-[#E99588] bg-[#FDECE8] text-[#C84A3E]'
              : 'border-[#DFCAB4] bg-[#FFFDF9] text-[#7A6152] hover:border-[#E99588]'
          }`}
        >
          <Heart
            className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} ${
              likedByMe ? 'fill-[#FF7A68] text-[#E26255]' : ''
            }`}
            strokeWidth={2.3}
          />
          <span className="font-journal-num">
            {likes.length > 0 ? likes.length : '点赞'}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setManualOpen(!commentsOpen);
          }}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border-[1.4px] transition ${
            compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[12px]'
          } font-extrabold ${
            commentsOpen && comments.length > 0
              ? 'border-[#89BEE6] bg-[#DCF0FD] text-[#2B5B80]'
              : 'border-[#DFCAB4] bg-[#FFFDF9] text-[#7A6152] hover:border-[#89BEE6]'
          }`}
        >
          <MessageCircle
            className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'}
            strokeWidth={2.3}
          />
          <span className="font-journal-num">
            {comments.length > 0 ? comments.length : '评论'}
          </span>
          {comments.length > 0 && (
            <ChevronDown
              className={`h-3 w-3 transition-transform duration-150 ${
                commentsOpen ? 'rotate-180' : ''
              }`}
            />
          )}
        </button>

        {likes.length > 0 && (
          <span className="truncate text-[11px] font-bold text-[#937B6C]">
            {Array.from(
              new Set(
                likes.map((l) =>
                  resolvePerspectiveName(
                    l.userId,
                    l.nickname,
                    currentUserId,
                    partnerNickname,
                  ),
                ),
              ),
            ).join('、')}{' '}
            点了赞
          </span>
        )}
      </div>

      {/* 评论列表与快捷发表框 */}
      {commentsOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`space-y-2 rounded-[14px] border border-dashed border-[#E2CEB7] bg-[#FAF4E8]/80 ${
            compact ? 'p-2.5' : 'p-3'
          }`}
        >
          {comments.length > 0 ? (
            <div className="space-y-1.5">
              {comments.map((c) => {
                const isMine =
                  c.userId === currentUserId ||
                  (currentUserId === 'local_me' && c.userId === 'local_me');
                const displayAuthor = resolvePerspectiveName(
                  c.userId,
                  c.nickname,
                  currentUserId,
                  partnerNickname,
                );
                return (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-2 rounded-[11px] bg-[#FFFDF9]/92 px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-black text-[#4B362A]">
                          {displayAuthor}
                        </span>
                        <span className="font-journal-num text-[10px] font-bold text-[#9A8170]">
                          {formatRelativeTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-[12px] font-medium leading-relaxed text-[#5B4539]">
                        {c.text}
                      </p>
                    </div>
                    {isMine && onDeleteComment && (
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(c.id)}
                        aria-label="删除评论"
                        className="mt-0.5 flex h-5.5 w-5.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#A69282] hover:bg-[#FDECE8] hover:text-[#E26255]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-center text-[11px] font-bold text-[#9A8170]">
              留下一句悄悄话或评论吧
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="写句评论..."
              className="cookie-input min-w-0 flex-1 rounded-full px-3 py-1.5 text-[12px] font-medium"
            />
            <button
              type="submit"
              disabled={!draft.trim() || busy}
              className="cookie-btn-sm inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFA495] px-3 py-1.5 text-[11.5px] font-extrabold text-[#4B362A] disabled:opacity-45"
            >
              <Send className="h-3 w-3" />
              <span>发送</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function describeActivity(action: ActivityAction, targetType: ActivityTargetType): string {
  const nounMap: Record<ActivityTargetType, string> = {
    event: '事件',
    note: '随笔',
    plan: '计划',
    letter: '信件',
  };
  const noun = nounMap[targetType];
  switch (action) {
    case 'create':
      return `新建了${noun}`;
    case 'edit':
      return `编辑了${noun}`;
    case 'like':
      return `点赞了${noun}`;
    case 'comment':
      return `评论了${noun}`;
  }
}

/**
 * 手账首页「伴侣最近更新」动态卡片：支持直达查看、直接点赞、快捷评论与一键拉取同步
 */
export function PartnerUpdatesCard({
  activities,
  currentUserId,
  partnerNickname,
  isSyncedPartner,
  syncBusy = false,
  resolveItemInteraction,
  onSyncNow,
  onOpenTarget,
  onToggleLike,
  onQuickComment,
  onMarkAllRead,
}: {
  activities: PartnerActivity[];
  currentUserId: string;
  partnerNickname?: string;
  isSyncedPartner: boolean;
  syncBusy?: boolean;
  resolveItemInteraction: (
    targetType: ActivityTargetType,
    targetId: string,
  ) => {
    likedByMe: boolean;
    likeCount: number;
    commentCount: number;
    exists: boolean;
  };
  onSyncNow?: () => void;
  onOpenTarget: (act: PartnerActivity) => void;
  onToggleLike: (act: PartnerActivity) => void | Promise<void>;
  onQuickComment: (act: PartnerActivity, text: string) => void | Promise<void>;
  onMarkAllRead?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [replyActId, setReplyActId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  // 仅保留近 3 天内的动态，超过 3 天自动隐藏；同一人对同一条内容的重复点赞只留最新一条
  const threeDaysAgo = Date.now() - 3 * 24 * 3600_000;
  const seenLikes = new Set<string>();
  const recentActivities = activities.filter((act) => {
    if (act.createdAt < threeDaysAgo) return false;
    if (act.action === 'like') {
      const likeKey = `${act.actorUserId}:${act.targetType}:${act.targetId}`;
      if (seenLikes.has(likeKey)) return false;
      seenLikes.add(likeKey);
    }
    return true;
  });

  // 优先展示伴侣的新动态；若尚未有伴侣动态，也展示近 3 天内的记录便于查看与回访
  const partnerActs = recentActivities.filter((a) => a.actorUserId !== currentUserId);
  const ordered =
    partnerActs.length > 0
      ? [
          ...partnerActs,
          ...recentActivities.filter((a) => a.actorUserId === currentUserId),
        ]
      : recentActivities;

  if (!isSyncedPartner && ordered.length === 0) {
    return null;
  }

  const unreadCount = partnerActs.filter((a) => !a.readByMe).length;
  const visible = expanded ? ordered.slice(0, 8) : ordered.slice(0, 2);

  const handleSendReply = async (e: React.FormEvent, act: PartnerActivity) => {
    e.preventDefault();
    const clean = replyDraft.trim();
    if (!clean || replyBusy) return;
    setReplyBusy(true);
    try {
      await onQuickComment(act, clean);
      setReplyDraft('');
      setReplyActId(null);
    } finally {
      setReplyBusy(false);
    }
  };

  return (
    <section
      aria-label="最近动态"
      className="cookie-card-warm overflow-hidden rounded-[20px] px-3.5 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[13.5px] font-black text-[#4B362A]">
            {partnerNickname ? `${partnerNickname}与我的动态` : '最近更新动态'}
          </span>
          {unreadCount > 0 && (
            <span className="shrink-0 rounded-full bg-[#FFA495] px-1.5 py-0.2 font-journal-num text-[10px] font-black text-[#4B362A]">
              {unreadCount} 新
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {unreadCount > 0 && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="cursor-pointer rounded-full px-1.5 py-0.5 text-[10.5px] font-bold text-[#8A7060] hover:text-[#4B362A]"
            >
              全部已读
            </button>
          )}
          {isSyncedPartner && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncBusy}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DFCAB4] bg-[#FFFDF9] px-2 py-0.5 text-[10.5px] font-extrabold text-[#6B5345] hover:border-[#5A4032] disabled:opacity-55"
            >
              <RefreshCw
                className={`h-2.5 w-2.5 ${syncBusy ? 'animate-spin' : ''}`}
              />
              <span>同步</span>
            </button>
          )}
          {ordered.length > 2 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-bold text-[#8A7060] hover:text-[#4B362A]"
            >
              <span>{expanded ? '收起' : `全部 ${ordered.length}`}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-2 text-[11.5px] font-medium text-[#937B6C]">
          伴侣有新的记录、编辑或点赞评论时，会第一时间出现在这里。
        </p>
      ) : (
        <div className="mt-2.5 space-y-2">
          {visible.map((act) => {
            const isPartner = act.actorUserId !== currentUserId;
            const displayActor = resolvePerspectiveName(
              act.actorUserId,
              act.actorNickname,
              currentUserId,
              partnerNickname,
            );
            const info = resolveItemInteraction(act.targetType, act.targetId);
            const isReplying = replyActId === act.id;

            return (
              <div
                key={act.id}
                className="rounded-[14px] border border-[#E6D6C2] bg-[#FFFDF9]/90 px-2.5 py-2 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenTarget(act)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!act.readByMe && isPartner && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E26255]" />
                      )}
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                          isPartner
                            ? 'bg-[#FDECE8] text-[#B8473D]'
                            : 'bg-[#FFF4CC] text-[#7A541A]'
                        }`}
                      >
                        {displayActor}
                      </span>
                      <span className="text-[11.5px] font-bold text-[#6B5345]">
                        {describeActivity(act.action, act.targetType)}
                      </span>
                      <span className="truncate text-[11.5px] font-black text-[#4B362A]">
                        「{act.targetTitle}」
                      </span>
                    </div>

                    {act.snippet && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-[#8A7060]">
                        {act.snippet}
                      </p>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1 pt-0.5">
                    <span className="font-journal-num text-[10px] font-bold text-[#9A8170]">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenTarget(act)}
                      aria-label="前往查看"
                      className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[#9A8170] hover:bg-[#FAF4E8] hover:text-[#4B362A]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 快捷操作栏：直接在动态卡片上点赞或评论 */}
                {info.exists && (
                  <div className="mt-1.5 flex items-center gap-2 border-t border-dashed border-[#EFE5D7] pt-1.5">
                    <button
                      type="button"
                      onClick={() => void onToggleLike(act)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold transition ${
                        info.likedByMe
                          ? 'border-[#E99588] bg-[#FDECE8] text-[#C84A3E]'
                          : 'border-[#E5D3BE] bg-[#FAF4E8] text-[#7A6152]'
                      }`}
                    >
                      <Heart
                        className={`h-2.5 w-2.5 ${
                          info.likedByMe ? 'fill-[#FF7A68] text-[#E26255]' : ''
                        }`}
                      />
                      <span className="font-journal-num">
                        {info.likeCount > 0 ? info.likeCount : '点赞'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReplyActId((curr) => (curr === act.id ? null : act.id));
                        setReplyDraft('');
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold transition ${
                        isReplying
                          ? 'border-[#89BEE6] bg-[#DCF0FD] text-[#2B5B80]'
                          : 'border-[#E5D3BE] bg-[#FAF4E8] text-[#7A6152]'
                      }`}
                    >
                      <MessageCircle className="h-2.5 w-2.5" />
                      <span className="font-journal-num">
                        {info.commentCount > 0 ? info.commentCount : '评论'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenTarget(act)}
                      className="ml-auto cursor-pointer text-[10.5px] font-extrabold text-[#9A8170] hover:text-[#4B362A]"
                    >
                      查看详情
                    </button>
                  </div>
                )}

                {isReplying && info.exists && (
                  <form
                    onSubmit={(e) => void handleSendReply(e, act)}
                    className="mt-2 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="回复一条评论..."
                      className="cookie-input min-w-0 flex-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium"
                    />
                    <button
                      type="submit"
                      disabled={!replyDraft.trim() || replyBusy}
                      className="cookie-btn-sm rounded-full bg-[#FFA495] px-2.5 py-1 text-[11px] font-extrabold text-[#4B362A] disabled:opacity-45"
                    >
                      发送
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
