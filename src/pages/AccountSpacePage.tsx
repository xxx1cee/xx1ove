import {
  ArrowLeft,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Heart,
  KeyRound,
  Mail,
  RefreshCw,
  Send,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ScrapbookCard } from '../components/CuteIcons';
import { createT } from '../i18n';
import {
  cancelPartnerInviteCloud,
  changePasswordCloud,
  checkSyncHealth,
  claimPreLoginLocalRecords,
  DEFAULT_CLOUD_SYNC_URL,
  deleteAccountCloud,
  fetchCloudOverview,
  invitePartnerCloud,
  LOCAL_CLOUD_SYNC_URL,
  loginWithEmail,
  PRODUCTION_CLOUD_SYNC_URL,
  registerWithEmail,
  resetPasswordWithEmail,
  respondPartnerInviteCloud,
  runCoupleRelaySync,
  sendEmailCode,
  unbindPartnerCloud,
  type CloudOverviewResponse,
} from '../storage/cloudSyncService';
import { settingsRepo } from '../storage/db';
import type {
  AccountSpaceState,
  AppSettings,
  PartnerInvite,
} from '../types/models';

interface AccountSpacePageProps {
  settings: AppSettings;
  onBack: () => void;
}

function formatDateYmd(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function AccountSpacePage({ settings, onBack }: AccountSpacePageProps) {
  const t = createT(settings.language);
  const space: AccountSpaceState = settings.accountSpace ?? {
    account: null,
    partner: null,
    pendingInvite: null,
    cloudSync: null,
  };
  const account = space.account ?? null;
  const partner = space.partner ?? null;
  const token = space.cloudSync?.token;

  const [serverUrl, setServerUrl] = useState(
    space.cloudSync?.serverUrl || DEFAULT_CLOUD_SYNC_URL,
  );
  const [serverExpanded, setServerExpanded] = useState(false);
  const [serverHealth, setServerHealth] = useState<'unknown' | 'online' | 'offline'>('unknown');

  // 邮箱 + 验证码 + 密码 注册 / 登录 / 忘记密码重设状态
  const [authTab, setAuthTab] = useState<'register' | 'login' | 'reset'>('register');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmResetPwd, setConfirmResetPwd] = useState('');
  const [nickname, setNickname] = useState('');
  const [devCodeHint, setDevCodeHint] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // 双人空间邀请与中转同步状态
  const [incomingInvites, setIncomingInvites] = useState<PartnerInvite[]>([]);
  const [outgoingInvite, setOutgoingInvite] = useState<PartnerInvite | null>(
    space.pendingInvite?.direction === 'outgoing' ? space.pendingInvite : null,
  );
  const [coupleId, setCoupleId] = useState<string | null>(
    space.cloudSync?.coupleId ?? null,
  );
  const [pendingMediaCount, setPendingMediaCount] = useState(0);
  const [inviteTargetCode, setInviteTargetCode] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [confirmUnbindOpen, setConfirmUnbindOpen] = useState(false);
  const [toast, setToast] = useState('');

  // 账号管理状态：修改密码与注销账号
  const [manageExpanded, setManageExpanded] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [manageBusy, setManageBusy] = useState(false);
  const [manageError, setManageError] = useState('');
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePwd, setDeletePwd] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const applyCloudOverview = async (
    res: CloudOverviewResponse,
    nextToken?: string,
  ) => {
    const effectiveToken = nextToken ?? res.token ?? token;
    setIncomingInvites(res.incomingInvites ?? []);
    setOutgoingInvite(res.outgoingInvite ?? null);
    setCoupleId(res.user.coupleId ?? null);
    setPendingMediaCount(res.pendingMediaCount ?? 0);

    await settingsRepo.save({
      accountSpace: {
        account: {
          id: res.user.id,
          nickname: res.user.nickname,
          identifier: res.user.email,
          inviteCode: res.user.inviteCode,
          loggedInAt: space.account?.loggedInAt ?? Date.now(),
          cloudBacked: true,
        },
        partner: res.partner
          ? {
              id: res.partner.id,
              nickname: res.partner.nickname,
              code: res.partner.code,
              boundAt: space.partner?.boundAt ?? Date.now(),
            }
          : null,
        pendingInvite: res.incomingInvites[0] ?? res.outgoingInvite ?? null,
        cloudSync: {
          serverUrl: serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
          token: effectiveToken,
          coupleId: res.user.coupleId ?? null,
          lastSyncAt: space.cloudSync?.lastSyncAt,
        },
      },
    });
  };

  const refreshCloudStatus = async (silent = false) => {
    try {
      if (token) {
        const hadPartnerBefore = Boolean(partner && coupleId);
        const overview = await fetchCloudOverview(serverUrl, token);
        setServerHealth('online');
        await applyCloudOverview(overview, token);
        // 若刚刚检测到伴侣已同意绑定，立即自动执行一次完整双向同步
        if (!hadPartnerBefore && overview.partner && overview.user.coupleId) {
          try {
            const syncRes = await runCoupleRelaySync(
              serverUrl,
              token,
              overview.user.coupleId,
              overview.user.id,
            );
            showToast(
              `伴侣已绑定，已同步 ${syncRes.pushedOps + syncRes.pulledOps} 条记录`,
            );
            return;
          } catch {
            // 忽略首次静默同步异常
          }
        }
        if (!silent) showToast('状态已更新');
      } else {
        await checkSyncHealth(serverUrl);
        setServerHealth('online');
        if (!silent) showToast('中转服务已连通');
      }
    } catch (err) {
      setServerHealth('offline');
      if (!silent) {
        showToast(err instanceof Error ? err.message : '连接失败');
      }
    }
  };

  useEffect(() => {
    void refreshCloudStatus(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 已登录但尚未完成伴侣绑定时，每 6 秒静默轮询一次，让邀请与同意自动出现无需手动点刷新
  useEffect(() => {
    if (!token || partner) return;
    const timer = window.setInterval(() => {
      void refreshCloudStatus(true);
    }, 6000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, partner, serverUrl]);

  const handleSendCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('请输入有效邮箱');
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    setDevCodeHint('');
    try {
      const purpose = authTab === 'reset' ? 'reset' : 'register';
      const res = await sendEmailCode(serverUrl, cleanEmail, purpose);
      setServerHealth('online');
      setCountdown(45);
      if (res.devCode) {
        setDevCodeHint(res.devCode);
        showToast(`测试验证码：${res.devCode}`);
      } else {
        showToast(
          purpose === 'reset'
            ? '重设密码验证码已发送到邮箱'
            : '验证码已发送到邮箱',
        );
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '发送验证码失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      if (authTab === 'register') {
        const res = await registerWithEmail(serverUrl, {
          email: email.trim().toLowerCase(),
          code: code.trim(),
          password: password.trim(),
          nickname: nickname.trim() || email.trim().split('@')[0],
        });
        if (!res.partner) {
          await claimPreLoginLocalRecords(res.user.id, res.user.nickname);
        }
        await applyCloudOverview(res, res.token);
        setPassword('');
        setCode('');
        setDevCodeHint('');
        showToast('注册并登录成功');
      } else if (authTab === 'reset') {
        if (password.trim().length < 6) {
          setAuthError('新密码至少需要 6 位');
          return;
        }
        if (password.trim() !== confirmResetPwd.trim()) {
          setAuthError('两次输入的新密码不一致');
          return;
        }
        await resetPasswordWithEmail(serverUrl, {
          email: email.trim().toLowerCase(),
          code: code.trim(),
          newPassword: password.trim(),
        });
        setPassword('');
        setConfirmResetPwd('');
        setCode('');
        setDevCodeHint('');
        setAuthTab('login');
        showToast('密码已重设，请使用新密码登录');
      } else {
        const res = await loginWithEmail(serverUrl, {
          email: email.trim().toLowerCase(),
          password: password.trim(),
        });
        if (!res.partner) {
          await claimPreLoginLocalRecords(res.user.id, res.user.nickname);
        }
        await applyCloudOverview(res, res.token);
        setPassword('');
        showToast('登录成功');
        if (res.token && res.user.coupleId) {
          void runCoupleRelaySync(serverUrl, res.token, res.user.coupleId, res.user.id)
            .then(() =>
              settingsRepo.save({
                accountSpace: {
                  ...space,
                  account: {
                    id: res.user.id,
                    nickname: res.user.nickname,
                    identifier: res.user.email,
                    inviteCode: res.user.inviteCode,
                    loggedInAt: Date.now(),
                    cloudBacked: true,
                  },
                  partner: res.partner
                    ? {
                        id: res.partner.id,
                        nickname: res.partner.nickname,
                        code: res.partner.code,
                        boundAt: Date.now(),
                      }
                    : null,
                  cloudSync: {
                    serverUrl: serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
                    token: res.token,
                    coupleId: res.user.coupleId,
                    lastSyncAt: Date.now(),
                  },
                },
              }),
            )
            .catch(() => {});
        }
      }
      setServerHealth('online');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setAuthBusy(false);
    }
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

  const handleSendPartnerInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !inviteTargetCode.trim()) return;
    setSyncBusy(true);
    try {
      const res = await invitePartnerCloud(serverUrl, token, inviteTargetCode.trim());
      await applyCloudOverview(res, token);
      setInviteTargetCode('');
      showToast('邀请已发送，等待对方同意');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '邀请失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRespondInvite = async (inviteId: string, accept: boolean) => {
    if (!token) return;
    setSyncBusy(true);
    try {
      const res = await respondPartnerInviteCloud(serverUrl, token, inviteId, accept);
      await applyCloudOverview(res, token);
      if (accept && res.user.coupleId) {
        try {
          const syncRes = await runCoupleRelaySync(
            serverUrl,
            token,
            res.user.coupleId,
            res.user.id,
          );
          await settingsRepo.save({
            accountSpace: {
              ...settings.accountSpace,
              account: {
                id: res.user.id,
                nickname: res.user.nickname,
                identifier: res.user.email,
                inviteCode: res.user.inviteCode,
                loggedInAt: space.account?.loggedInAt ?? Date.now(),
                cloudBacked: true,
              },
              partner: res.partner
                ? {
                    id: res.partner.id,
                    nickname: res.partner.nickname,
                    code: res.partner.code,
                    boundAt: Date.now(),
                  }
                : null,
              pendingInvite: null,
              cloudSync: {
                serverUrl: serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
                token,
                coupleId: res.user.coupleId,
                lastSyncAt: Date.now(),
              },
            },
          });
          showToast(
            `已绑定双人空间，同步 ${syncRes.pulledOps + syncRes.pushedOps} 条记录`,
          );
        } catch {
          showToast('已同意并绑定双人空间');
        }
      } else {
        showToast(accept ? '已同意并绑定双人空间' : '已拒绝邀请');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '处理失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    if (!token) return;
    setSyncBusy(true);
    try {
      const res = await cancelPartnerInviteCloud(serverUrl, token, inviteId);
      await applyCloudOverview(res, token);
      showToast('已撤回邀请');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '撤回失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleConfirmUnbind = async () => {
    setConfirmUnbindOpen(false);
    if (!token) return;
    setSyncBusy(true);
    try {
      const res = await unbindPartnerCloud(serverUrl, token);
      await applyCloudOverview(res, token);
      showToast('已解除伴侣关系');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解除失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRunRelaySync = async () => {
    if (!token || !account || !coupleId) {
      await refreshCloudStatus(false);
      return;
    }
    setSyncBusy(true);
    try {
      const res = await runCoupleRelaySync(serverUrl, token, coupleId, account.id);
      setServerHealth('online');
      setPendingMediaCount(res.failedMedia ?? 0);
      await settingsRepo.save({
        accountSpace: {
          ...space,
          cloudSync: {
            serverUrl: serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
            token,
            coupleId,
            lastSyncAt: Date.now(),
          },
        },
      });
      const sec = res.elapsedMs
        ? ` · ${(res.elapsedMs / 1000).toFixed(1)}s`
        : '';
      if (
        res.pushedOps === 0 &&
        res.pulledOps === 0 &&
        res.sentMedia === 0 &&
        res.receivedMedia === 0
      ) {
        showToast(`已是最新状态${sec}`);
      } else {
        showToast(
          `同步完成${sec}：推送 ${res.pushedOps} 条 / ${res.sentMedia} 图，拉取 ${res.pulledOps} 条 / ${res.receivedMedia} 图`,
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '同步失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleChangeAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setManageError('');
    if (!oldPwd.trim()) {
      setManageError('请输入原密码');
      return;
    }
    if (newPwd.trim().length < 6) {
      setManageError('新密码至少 6 位');
      return;
    }
    if (newPwd.trim() !== confirmNewPwd.trim()) {
      setManageError('两次输入的新密码不一致');
      return;
    }
    if (newPwd.trim() === oldPwd.trim()) {
      setManageError('新密码不能与原密码相同');
      return;
    }
    setManageBusy(true);
    try {
      await changePasswordCloud(serverUrl, token, {
        currentPassword: oldPwd.trim(),
        newPassword: newPwd.trim(),
      });
      setOldPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      setChangePwdOpen(false);
      showToast('账号密码已修改');
    } catch (err) {
      setManageError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setManageBusy(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setDeleteError('');
    if (!deletePwd.trim()) {
      setDeleteError('请输入当前账号密码');
      return;
    }
    setManageBusy(true);
    try {
      await deleteAccountCloud(serverUrl, token, deletePwd.trim());
      const deletedUserId = account?.id;
      const preservedJournals = deletedUserId
        ? settings.journals.map((j) =>
            j.ownerUserId === deletedUserId
              ? { ...j, ownerUserId: 'local_me', ownerNickname: '我' }
              : j,
          )
        : settings.journals;
      // 仅清除云端登录态与双人同步绑定，本机所有手账、照片、计划与随笔数据均完整保留
      await settingsRepo.save({
        journals: preservedJournals,
        accountSpace: {
          account: null,
          partner: null,
          pendingInvite: null,
          cloudSync: {
            serverUrl: serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
            token: undefined,
            coupleId: null,
            lastSyncAt: undefined,
          },
        },
      });
      setIncomingInvites([]);
      setOutgoingInvite(null);
      setCoupleId(null);
      setPendingMediaCount(0);
      setDeleteAccountOpen(false);
      setDeletePwd('');
      setDeleteError('');
      setManageExpanded(false);
      setChangePwdOpen(false);
      showToast('云端账号已注销，本机手账数据均已保留');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : '注销失败');
    } finally {
      setManageBusy(false);
    }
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
          {t('accountSpace')}
        </h1>
        <button
          type="button"
          onClick={() => void refreshCloudStatus(false)}
          aria-label="刷新云端状态"
          className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
        >
          <RefreshCw className={`h-4 w-4 ${syncBusy ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="space-y-4 px-4 pt-4">
        {toast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {toast}
          </div>
        )}

        {/* 1. 我的账号（真实 Cloudflare Workers + D1 邮箱验证码注册登录） */}
        <ScrapbookCard
          variant="stitch"
          tape="sky"
          tapeSize="sm"
          tapePosition="top-right"
          innerClassName="p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-black text-[#4B362A]">
              {t('myAccount')}
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                serverHealth === 'online'
                  ? 'bg-[#DFF3E2] text-[#2F6638]'
                  : serverHealth === 'offline'
                    ? 'bg-[#FDECE8] text-[#B84A3E]'
                    : 'bg-[#FAF1E4] text-[#8A7060]'
              }`}
            >
              <Cloud className="h-3 w-3" />
              <span>
                {serverHealth === 'online'
                  ? '中转在线'
                  : serverHealth === 'offline'
                    ? '未连中转'
                    : '检测中'}
              </span>
            </span>
          </div>

          {account && token ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="./icon-192.png"
                  alt="小小手账"
                  className="h-12 w-12 shrink-0 rounded-[16px] border-[1.8px] border-[#5A4032] bg-[#FFF8EB] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15.5px] font-black text-[#4B362A]">
                    {account.nickname}
                  </div>
                  <div className="truncate text-[12px] font-bold text-[#8A7060]">
                    {account.identifier}
                  </div>
                </div>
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
            <div className="mt-3 space-y-3">
              {authTab === 'reset' ? (
                <div className="flex items-center justify-between rounded-[14px] border border-[#DFCAB4] bg-[#FAF2E5] px-3.5 py-2">
                  <span className="text-[13px] font-black text-[#4B362A]">
                    忘记密码 · 邮箱重设
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setAuthError('');
                      setCode('');
                      setConfirmResetPwd('');
                    }}
                    className="cursor-pointer text-[12px] font-extrabold text-[#B8683C] hover:underline"
                  >
                    返回登录
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 rounded-[14px] border border-[#DFCAB4] bg-[#FAF2E5] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setAuthError('');
                    }}
                    className={`cursor-pointer rounded-[10px] py-1.5 text-[12.5px] font-extrabold transition ${
                      authTab === 'register'
                        ? 'bg-[#FFFDF9] text-[#4B362A] shadow-sm'
                        : 'text-[#8A7060]'
                    }`}
                  >
                    邮箱注册
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setAuthError('');
                    }}
                    className={`cursor-pointer rounded-[10px] py-1.5 text-[12.5px] font-extrabold transition ${
                      authTab === 'login'
                        ? 'bg-[#FFFDF9] text-[#4B362A] shadow-sm'
                        : 'text-[#8A7060]'
                    }`}
                  >
                    密码登录
                  </button>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                {authTab === 'register' && (
                  <input
                    type="text"
                    maxLength={16}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="昵称"
                    className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                  />
                )}

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="邮箱地址"
                  className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                />

                {(authTab === 'register' || authTab === 'reset') && (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="6 位邮箱验证码"
                        className="cookie-input min-w-0 flex-1 rounded-[13px] px-3.5 py-2 font-journal-num text-[13px] font-bold tracking-widest"
                      />
                      <button
                        type="button"
                        disabled={authBusy || countdown > 0}
                        onClick={handleSendCode}
                        className="cookie-btn-sm inline-flex shrink-0 items-center gap-1 rounded-[13px] bg-[#FFE38D] px-3 py-2 text-[12px] font-extrabold text-[#4B362A] disabled:opacity-55"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>{countdown > 0 ? `${countdown}s` : '获取验证码'}</span>
                      </button>
                    </div>
                    {devCodeHint && (
                      <div className="flex items-center justify-between rounded-[11px] bg-[#FFF4C9] px-3 py-1.5 text-[11.5px] font-bold text-[#7A5413]">
                        <span>当前试跑验证码：{devCodeHint}</span>
                        <button
                          type="button"
                          onClick={() => setCode(devCodeHint)}
                          className="cursor-pointer underline"
                        >
                          填入
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    authTab === 'reset'
                      ? '输入新密码，至少 6 位'
                      : '登录密码，至少 6 位'
                  }
                  className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                />

                {authTab === 'reset' && (
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmResetPwd}
                    onChange={(e) => setConfirmResetPwd(e.target.value)}
                    placeholder="再次确认新密码"
                    className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                  />
                )}

                {authTab === 'login' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('reset');
                        setAuthError('');
                        setPassword('');
                        setConfirmResetPwd('');
                        setCode('');
                        setDevCodeHint('');
                      }}
                      className="cursor-pointer text-[12px] font-extrabold text-[#B8683C] hover:underline"
                    >
                      忘记密码？
                    </button>
                  </div>
                )}

                {authError && (
                  <div className="text-[12px] font-extrabold text-[#C84A3E]">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="cookie-btn-sm w-full rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  {authBusy
                    ? '请稍候...'
                    : authTab === 'register'
                      ? '完成注册并登录'
                      : authTab === 'reset'
                        ? '确认重设密码'
                        : '登录'}
                </button>
              </form>
            </div>
          )}
        </ScrapbookCard>

        {/* 2. 双人空间（严格 0/1 唯一伴侣 + 邀请需同意 + 照片签收即焚同步） */}
        <ScrapbookCard
          variant="scallop"
          tape="peach"
          tapeSize="sm"
          tapePosition="top-left"
          innerClassName="p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-black text-[#4B362A]">
              {t('coupleSpace')}
            </h2>
            <span className="rounded-full bg-[#FFF4D6] px-2.5 py-0.5 font-journal-num text-[11px] font-extrabold text-[#7A5413]">
              {partner ? '1 / 1' : '0 / 1'}
            </span>
          </div>

          {!account || !token ? (
            <div className="mt-3 rounded-[14px] border border-dashed border-[#DFCAB4] bg-[#FFF9EC] px-3.5 py-4 text-center text-[12.5px] font-bold text-[#8A7060]">
              登录账号后可邀请唯一伴侣开启双机同步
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
                disabled={syncBusy}
                onClick={handleRunRelaySync}
                className="cookie-btn flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${syncBusy ? 'animate-spin' : ''}`} />
                <span>
                  {syncBusy
                    ? '正在双向同步...'
                    : pendingMediaCount > 0
                      ? `${t('syncNow')} · 待收 ${pendingMediaCount} 张图`
                      : t('syncNow')}
                </span>
              </button>

              <button
                type="button"
                disabled={syncBusy}
                onClick={() => setConfirmUnbindOpen(true)}
                className="cookie-btn-soft flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除伴侣</span>
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {/* 收到的伴侣邀请（需要本人同意才绑定） */}
              {incomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="space-y-2.5 rounded-[16px] border-[1.6px] border-[#E4BA4E] bg-[#FFF4CC] p-3.5"
                >
                  <div>
                    <div className="text-[13.5px] font-black text-[#4B362A]">
                      {inv.targetNickname} 邀请你加入双人空间
                    </div>
                    <div className="mt-0.5 font-journal-num text-[11.5px] font-bold text-[#7A5413]">
                      {inv.targetCode}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => handleRespondInvite(inv.id, false)}
                      className="cookie-btn-soft inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>拒绝</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => handleRespondInvite(inv.id, true)}
                      className="cookie-btn-sm inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                      <span>同意绑定</span>
                    </button>
                  </div>
                </div>
              ))}

              {/* 已发出的待同意邀请 */}
              {outgoingInvite && (
                <div className="flex items-center justify-between gap-2 rounded-[15px] border border-[#DFCAB4] bg-[#FFF9EC] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-black text-[#4B362A]">
                      已邀请 {outgoingInvite.targetNickname}
                    </div>
                    <div className="font-journal-num text-[11px] font-bold text-[#8A7060]">
                      {outgoingInvite.targetCode} · 等待对方同意
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={() => handleCancelInvite(outgoingInvite.id)}
                    className="cookie-btn-soft shrink-0 rounded-full bg-[#FFFDF9] px-3 py-1 text-[11.5px] font-extrabold text-[#6B5345]"
                  >
                    撤回
                  </button>
                </div>
              )}

              {/* 发出伴侣邀请 */}
              {!outgoingInvite && (
                <form onSubmit={handleSendPartnerInvite} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={inviteTargetCode}
                    onChange={(e) => setInviteTargetCode(e.target.value)}
                    placeholder="输入对方邀请码或邮箱"
                    className="cookie-input w-full rounded-[13px] px-3.5 py-2 font-journal-num text-[13px] font-bold"
                  />
                  <button
                    type="submit"
                    disabled={syncBusy}
                    className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>邀请伴侣</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </ScrapbookCard>

        {/* 3. 账号管理（修改密码、注销云端账号，绝不影响本机数据） */}
        {account && token && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px]">
            <button
              type="button"
              onClick={() => {
                setManageExpanded((v) => !v);
                setManageError('');
              }}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <span className="text-[13.5px] font-extrabold text-[#4B362A]">
                账号管理
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                  manageExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {manageExpanded && (
              <div className="animate-fade-up space-y-3 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3.5">
                <div className="rounded-[14px] border border-[#E5D3BE] bg-[#FFFDF9] p-3">
                  <button
                    type="button"
                    onClick={() => {
                      setChangePwdOpen((v) => !v);
                      setManageError('');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between text-left"
                  >
                    <span className="inline-flex items-center gap-2 text-[13px] font-extrabold text-[#4B362A]">
                      <KeyRound className="h-4 w-4 text-[#B87D3B]" />
                      <span>修改密码</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[#8A7060] transition-transform duration-200 ${
                        changePwdOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {changePwdOpen && (
                    <form
                      onSubmit={handleChangeAccountPassword}
                      className="mt-3 space-y-2 border-t border-dashed border-[#EFE5D7] pt-3"
                    >
                      <input
                        type="password"
                        required
                        value={oldPwd}
                        onChange={(e) => setOldPwd(e.target.value)}
                        placeholder="输入原密码"
                        className="cookie-input w-full rounded-[12px] px-3 py-2 text-[12.5px] font-bold"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="输入新密码，至少 6 位"
                        className="cookie-input w-full rounded-[12px] px-3 py-2 text-[12.5px] font-bold"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNewPwd}
                        onChange={(e) => setConfirmNewPwd(e.target.value)}
                        placeholder="再次确认新密码"
                        className="cookie-input w-full rounded-[12px] px-3 py-2 text-[12.5px] font-bold"
                      />
                      {manageError && (
                        <div className="text-[12px] font-extrabold text-[#C84A3E]">
                          {manageError}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={manageBusy}
                        className="cookie-btn-sm w-full rounded-full bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                      >
                        {manageBusy ? '正在保存...' : '确认修改密码'}
                      </button>
                    </form>
                  )}
                </div>

                <div className="space-y-2 rounded-[14px] border border-[#EB9789]/70 bg-[#FDECE8]/65 p-3">
                  <p className="text-[11.5px] font-bold leading-relaxed text-[#7D5A50]">
                    账号仅用于绑定双人空间和跨机同步，注销后只清除云端账号与同步绑定，本机手账、照片和计划均完整保留。
                  </p>
                  <button
                    type="button"
                    disabled={manageBusy}
                    onClick={() => {
                      setDeletePwd('');
                      setDeleteError('');
                      setDeleteAccountOpen(true);
                    }}
                    className="cookie-btn-soft flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#B84A3E] disabled:opacity-60"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    <span>注销账号</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. 中转服务地址（下拉折叠配置，本地试跑与线上 Cloudflare 一键切换） */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <button
            type="button"
            onClick={() => setServerExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
          >
            <span className="text-[13.5px] font-extrabold text-[#4B362A]">
              {t('syncServer')}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                serverExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {serverExpanded && (
            <div className="animate-fade-up space-y-2.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setServerUrl(PRODUCTION_CLOUD_SYNC_URL)}
                  className={`flex-1 cursor-pointer rounded-full border-[1.4px] py-1 text-[11px] font-extrabold transition ${
                    serverUrl.trim() === PRODUCTION_CLOUD_SYNC_URL
                      ? 'border-[#5A4032] bg-[#FFE38D] text-[#4B362A]'
                      : 'border-[#DEC9B3] bg-[#FFFDF9] text-[#7A6152]'
                  }`}
                >
                  线上 Cloudflare
                </button>
                <button
                  type="button"
                  onClick={() => setServerUrl(LOCAL_CLOUD_SYNC_URL)}
                  className={`flex-1 cursor-pointer rounded-full border-[1.4px] py-1 text-[11px] font-extrabold transition ${
                    serverUrl.trim() === LOCAL_CLOUD_SYNC_URL
                      ? 'border-[#5A4032] bg-[#FFE38D] text-[#4B362A]'
                      : 'border-[#DEC9B3] bg-[#FFFDF9] text-[#7A6152]'
                  }`}
                >
                  本地测试
                </button>
              </div>
              <input
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://sync.xx1ove.dpdns.org"
                className="cookie-input w-full rounded-[12px] px-3 py-2 font-journal-num text-[12px] font-bold"
              />
              <button
                type="button"
                onClick={async () => {
                  const nextUrl = serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL;
                  await settingsRepo.save({
                    accountSpace: {
                      ...space,
                      cloudSync: {
                        ...space.cloudSync,
                        serverUrl: nextUrl,
                      },
                    },
                  });
                  try {
                    await checkSyncHealth(nextUrl);
                    setServerHealth('online');
                    showToast('中转服务已连通');
                  } catch (err) {
                    setServerHealth('offline');
                    showToast(err instanceof Error ? err.message : '连接失败');
                  }
                }}
                className="cookie-btn-soft w-full rounded-full bg-[#FFFDF9] py-2 text-[12px] font-extrabold text-[#4B362A]"
              >
                保存并检测连通
              </button>
            </div>
          )}
        </section>
      </div>

      {/* 注销账号确认弹窗 */}
      {deleteAccountOpen && account && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => {
            if (!manageBusy) setDeleteAccountOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="确认注销账号"
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            className="cookie-card animate-fade-up w-full max-w-[330px] rounded-[24px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-center text-[16px] font-black text-[#4B362A]">
              确定注销当前账号吗？
            </h3>
            <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#7D6658]">
              注销后将删除云端账号「{account.identifier}」并解除伴侣绑定。本机已保存的所有手账、照片、计划与纪念日均不受影响。
            </p>
            <input
              type="password"
              required
              autoFocus
              value={deletePwd}
              onChange={(e) => setDeletePwd(e.target.value)}
              placeholder="请输入当前账号密码确认"
              className="cookie-input mt-3.5 w-full rounded-[12px] px-3 py-2 text-[13px] font-bold"
            />
            {deleteError && (
              <div className="mt-2 text-[12px] font-extrabold text-[#C84A3E]">
                {deleteError}
              </div>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                disabled={manageBusy}
                onClick={() => setDeleteAccountOpen(false)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={manageBusy}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                {manageBusy ? '正在注销...' : '确认注销'}
              </button>
            </div>
          </form>
        </div>
      )}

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
              解除后将停止双人同步，本机手账内容不受影响。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmUnbindOpen(false)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                {t('cancel')}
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
