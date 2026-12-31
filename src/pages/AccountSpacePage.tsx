import {
  ArrowLeft,
  Check,
  Copy,
  Heart,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { ScrapbookCard } from '../components/CuteIcons';
import { createId, settingsRepo } from '../storage/db';
import type {
  AccountSpaceState,
  AppSettings,
  LocalAccountProfile,
} from '../types/models';
import { generateInviteCode } from '../utils/passcode';

interface AccountSpacePageProps {
  settings: AppSettings;
  onBack: () => void;
}

function formatDateYmd(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function AccountSpacePage({ settings, onBack }: AccountSpacePageProps) {
  const space: AccountSpaceState = settings.accountSpace ?? {
    account: null,
    partner: null,
    pendingInvite: null,
  };
  const account = space.account ?? null;
  const partner = space.partner ?? null;
  const pendingInvite = space.pendingInvite ?? null;

  const [nickname, setNickname] = useState(account?.nickname ?? '');
  const [identifier, setIdentifier] = useState(account?.identifier ?? '');
  const [editingName, setEditingName] = useState(false);

  const [inviteTargetName, setInviteTargetName] = useState('');
  const [inviteTargetCode, setInviteTargetCode] = useState('');
  const [inviteMode, setInviteMode] = useState<'send' | 'receive'>('send');
  const [confirmUnbindOpen, setConfirmUnbindOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const saveSpace = async (next: AccountSpaceState) => {
    await settingsRepo.save({ accountSpace: next });
  };

  const handleLoginAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNick = nickname.trim();
    const cleanId = identifier.trim();
    if (!cleanNick || !cleanId) return;
    const profile: LocalAccountProfile = {
      id: account?.id ?? createId('usr'),
      nickname: cleanNick,
      identifier: cleanId,
      inviteCode: account?.inviteCode ?? generateInviteCode(),
      loggedInAt: Date.now(),
    };
    await saveSpace({
      ...space,
      account: profile,
    });
    setEditingName(false);
    showToast('账号已登录');
  };

  const handleCopyInviteCode = async () => {
    if (!account?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(account.inviteCode);
      showToast('已复制邀请码');
    } catch {
      showToast(account.inviteCode);
    }
  };

  const handleSendOrReceiveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (partner) return;
    const cleanName = inviteTargetName.trim();
    const cleanCode = inviteTargetCode.trim().toUpperCase();
    if (!cleanName || !cleanCode) return;

    await saveSpace({
      ...space,
      pendingInvite: {
        id: createId('inv'),
        direction: inviteMode === 'send' ? 'outgoing' : 'incoming',
        targetNickname: cleanName,
        targetCode: cleanCode,
        createdAt: Date.now(),
      },
    });
    setInviteTargetName('');
    setInviteTargetCode('');
    showToast(inviteMode === 'send' ? '已发出邀请，等待对方同意' : '收到伴侣邀请');
  };

  const handleApproveInvite = async () => {
    if (!pendingInvite || partner) return;
    await saveSpace({
      ...space,
      partner: {
        id: createId('ptn'),
        nickname: pendingInvite.targetNickname,
        code: pendingInvite.targetCode,
        boundAt: Date.now(),
      },
      pendingInvite: null,
    });
    showToast(`已与「${pendingInvite.targetNickname}」绑定双人空间`);
  };

  const handleCancelOrRejectInvite = async () => {
    if (!pendingInvite) return;
    const wasIncoming = pendingInvite.direction === 'incoming';
    await saveSpace({
      ...space,
      pendingInvite: null,
    });
    showToast(wasIncoming ? '已拒绝邀请' : '已撤回邀请');
  };

  const handleConfirmUnbind = async () => {
    setConfirmUnbindOpen(false);
    await saveSpace({
      ...space,
      partner: null,
      pendingInvite: null,
    });
    showToast('已解除伴侣绑定');
  };

  return (
    <div className="min-h-dvh pb-14">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-[1.6px] border-[#DFCAB4] bg-[#FCF5E8]/96 px-4 pb-3 pt-safe backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回上一页"
          className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
        >
          <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
        </button>
        <h1 className="text-[15.5px] font-black text-[#4B362A]">
          账号与双人空间
        </h1>
        <span className="h-9 w-9" aria-hidden="true" />
      </header>

      <div className="space-y-4 px-4 pt-4">
        {toast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {toast}
          </div>
        )}

        {/* 1. 我的账号 */}
        <ScrapbookCard
          variant="stitch"
          tape="sky"
          tapeSize="sm"
          tapePosition="top-right"
          innerClassName="p-4"
        >
          <h2 className="text-[14px] font-black text-[#4B362A]">我的账号</h2>

          {account && !editingName ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border-[1.8px] border-[#5A4032] bg-[#FFE38D] text-[18px] font-black text-[#4B362A]">
                  {account.nickname.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15.5px] font-black text-[#4B362A]">
                    {account.nickname}
                  </div>
                  <div className="truncate text-[12px] font-bold text-[#8A7060]">
                    {account.identifier}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNickname(account.nickname);
                    setIdentifier(account.identifier);
                    setEditingName(true);
                  }}
                  className="cookie-btn-soft rounded-full bg-[#FFFDF9] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A]"
                >
                  编辑
                </button>
              </div>

              <div className="flex items-center justify-between rounded-[14px] border border-[#E5D3BE] bg-[#FFF9EC] px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] font-bold text-[#8A7060]">
                    我的邀请码
                  </div>
                  <div className="font-journal-num text-[15px] font-black tracking-wider text-[#4B362A]">
                    {account.inviteCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-3 py-1.5 text-[11.5px] font-extrabold text-[#4B362A]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>复制</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLoginAccount} className="mt-3 space-y-2.5">
              <input
                type="text"
                required
                maxLength={16}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="昵称"
                className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13.5px] font-bold"
              />
              <input
                type="text"
                required
                maxLength={40}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="邮箱或自定义账号"
                className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13.5px] font-bold"
              />
              <div className="flex gap-2 pt-0.5">
                {editingName && (
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                  >
                    取消
                  </button>
                )}
                <button
                  type="submit"
                  className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
                >
                  {account ? '保存账号' : '登录账号'}
                </button>
              </div>
            </form>
          )}
        </ScrapbookCard>

        {/* 2. 双人空间（仅允许绑定 1 位伴侣，邀请需同意，解除需确认） */}
        <ScrapbookCard
          variant="scallop"
          tape="peach"
          tapeSize="sm"
          tapePosition="top-left"
          innerClassName="p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-black text-[#4B362A]">双人空间</h2>
            <span className="rounded-full bg-[#FFF4D6] px-2.5 py-0.5 font-journal-num text-[11px] font-extrabold text-[#7A5413]">
              {partner ? '1 / 1' : '0 / 1'}
            </span>
          </div>

          {!account ? (
            <div className="mt-3 rounded-[14px] border border-dashed border-[#DFCAB4] bg-[#FFF9EC] px-3.5 py-4 text-center text-[12.5px] font-bold text-[#8A7060]">
              请先登录上方账号
            </div>
          ) : partner ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-3 rounded-[16px] border-[1.6px] border-[#EB9789] bg-[#FDECE8] p-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-[1.6px] border-[#5A4032] bg-[#FFA495] text-[16px] font-black text-[#4B362A]">
                  <Heart className="h-5 w-5 fill-[#4B362A]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-black text-[#4B362A]">
                      {partner.nickname}
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DFF3E2] px-2 py-0.2 text-[10px] font-extrabold text-[#2F6638]">
                      <UserCheck className="h-3 w-3" />
                      <span>已绑定</span>
                    </span>
                  </div>
                  <div className="mt-0.5 font-journal-num text-[11.5px] font-bold text-[#8A5A50]">
                    {partner.code} · {formatDateYmd(partner.boundAt)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setConfirmUnbindOpen(true)}
                className="cookie-btn-soft flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除伴侣</span>
              </button>
            </div>
          ) : pendingInvite ? (
            <div className="mt-3 space-y-3 rounded-[16px] border-[1.6px] border-[#E4BA4E] bg-[#FFF4CC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-black text-[#4B362A]">
                    {pendingInvite.direction === 'outgoing'
                      ? `已邀请 ${pendingInvite.targetNickname}`
                      : `${pendingInvite.targetNickname} 邀请你加入双人空间`}
                  </div>
                  <div className="mt-0.5 font-journal-num text-[11.5px] font-bold text-[#7A5413]">
                    {pendingInvite.targetCode} · 待同意
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCancelOrRejectInvite}
                  className="cookie-btn-soft inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{pendingInvite.direction === 'outgoing' ? '撤回' : '拒绝'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleApproveInvite}
                  className="cookie-btn-sm inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                  <span>
                    {pendingInvite.direction === 'outgoing' ? '对方同意' : '同意绑定'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-1.5 rounded-[14px] border border-[#DFCAB4] bg-[#FAF2E5] p-1">
                <button
                  type="button"
                  onClick={() => setInviteMode('send')}
                  className={`rounded-[10px] py-1.5 text-[12px] font-extrabold transition ${
                    inviteMode === 'send'
                      ? 'bg-[#FFFDF9] text-[#4B362A] shadow-sm'
                      : 'text-[#8A7060]'
                  }`}
                >
                  邀请伴侣
                </button>
                <button
                  type="button"
                  onClick={() => setInviteMode('receive')}
                  className={`rounded-[10px] py-1.5 text-[12px] font-extrabold transition ${
                    inviteMode === 'receive'
                      ? 'bg-[#FFFDF9] text-[#4B362A] shadow-sm'
                      : 'text-[#8A7060]'
                  }`}
                >
                  接受邀请
                </button>
              </div>

              <form onSubmit={handleSendOrReceiveInvite} className="space-y-2.5">
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={inviteTargetName}
                  onChange={(e) => setInviteTargetName(e.target.value)}
                  placeholder="对方昵称"
                  className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                />
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={inviteTargetCode}
                  onChange={(e) => setInviteTargetCode(e.target.value)}
                  placeholder="对方邀请码，如 XX-8K4M2P"
                  className="cookie-input w-full rounded-[13px] px-3.5 py-2 font-journal-num text-[13px] font-bold uppercase"
                />
                <button
                  type="submit"
                  className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2 text-[13px] font-extrabold text-[#4B362A]"
                >
                  {inviteMode === 'send' ? (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>发出邀请</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>提交待同意邀请</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </ScrapbookCard>
      </div>

      {/* 删除伴侣确认弹窗 */}
      {confirmUnbindOpen && partner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmUnbindOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除伴侣"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定删除伴侣「{partner.nickname}」吗？
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              解除后将停止双人空间关联，本机手账内容不受影响。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmUnbindOpen(false)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmUnbind}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
