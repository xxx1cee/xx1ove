import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppUpdateModal } from './components/AppUpdateModal';
import { BannerAnniversaryModal } from './components/BannerAnniversaryModal';
import { BottomNav } from './components/BottomNav';
import { JournalLockOverlay } from './components/JournalLockOverlay';
import { LockedBookSyncModal } from './components/LockedBookSyncModal';
import { PullToRefresh } from './components/PullToRefresh';
import { AccountSpacePage } from './pages/AccountSpacePage';
import { CalendarPage } from './pages/CalendarPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventEditorPage } from './pages/EventEditorPage';
import { EventsPage } from './pages/EventsPage';
import { PlansPage } from './pages/PlansPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage, type SettingsSubPage } from './pages/SettingsPage';
import {
  checkAppUpdate,
  getDismissedUpdateVersion,
  type AppUpdateCheckResult,
} from './storage/appUpdateService';
import {
  connectCoupleSyncSocket,
  DEFAULT_CLOUD_SYNC_URL,
  fetchCloudOverview,
  recordCloudDeletion,
  runCoupleRelaySync,
} from './storage/cloudSyncService';
import {
  activityRepo,
  createId,
  db,
  DEFAULT_JOURNAL_BOOK,
  DEFAULT_SETTINGS,
  deleteJournalBook,
  eventRepo,
  getCurrentActor,
  letterRepo,
  normalizeSettings,
  noteRepo,
  planRepo,
  resolveJournalId,
  settingsRepo,
} from './storage/db';
import { useMediaUrl } from './storage/mediaService';
import { ensureDemoSeeded } from './storage/seedDemo';
import type {
  ActiveTab,
  ActivityTargetType,
  EventDraft,
  JournalBook,
  JournalEvent,
  LoveLetter,
  LovePlan,
  PartnerActivity,
  QuickNote,
} from './types/models';
import {
  buildBgPatternDataUrl,
  buildPhotoWallpaperVisuals,
  resolveBgColorHex,
} from './utils/backgroundPresets';
import { getTodayStr } from './utils/dateUtils';
import {
  getPendingLockedBookPrompts,
  isBookLockedForUser,
  isBookSkippedForUser,
  isPartnerLockedBook,
  loadAccountBookAccess,
  saveAccountBookAccess,
} from './utils/journalAccess';
import { buildEventDraftFromPlan } from './utils/planToEvent';

type NavRoute =
  | { kind: 'tab'; tab: ActiveTab }
  | { kind: 'detail'; eventId: string }
  | {
      kind: 'editor';
      draft: EventDraft;
      isEditing: boolean;
      fromPlanTitle?: string;
    }
  | { kind: 'settings'; subPage: SettingsSubPage }
  | { kind: 'account' };

export function App() {
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<NavRoute>({ kind: 'tab', tab: 'events' });
  const [history, setHistory] = useState<NavRoute[]>([]);
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [calendarFocusDate, setCalendarFocusDate] = useState<string | null>(null);
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null);
  const [focusLetterId, setFocusLetterId] = useState<string | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateCheckResult | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [resolvedDark, setResolvedDark] = useState(false);
  const startupUpdateCheckedRef = useRef(false);
  const wsConnectedRef = useRef(false);
  const [sessionUnlockedHashes, setSessionUnlockedHashes] = useState<
    Record<string, string>
  >({});
  const [persistedBookAccess, setPersistedBookAccess] = useState(() =>
    loadAccountBookAccess('local_me'),
  );
  const autoSyncTimerRef = useRef<number | null>(null);

  const editorBackHandlerRef = useRef<(() => void) | null>(null);
  const navStateRef = useRef({ route, history, bannerModalOpen });
  navStateRef.current = { route, history, bannerModalOpen };

  const pushRoute = useCallback((next: NavRoute) => {
    const curr = navStateRef.current.route;
    setHistory((prev) => [...prev.slice(-29), curr]);
    setRoute(next);
  }, []);

  const popRoute = useCallback(() => {
    const prevStack = navStateRef.current.history;
    if (prevStack.length === 0) {
      const curr = navStateRef.current.route;
      if (curr.kind === 'settings' || curr.kind === 'account') {
        setRoute({ kind: 'tab', tab: 'profile' });
      } else if (curr.kind !== 'tab') {
        setRoute({ kind: 'tab', tab: 'events' });
      }
      return;
    }
    const previous = prevStack[prevStack.length - 1];
    setHistory(prevStack.slice(0, -1));
    setRoute(previous);
  }, []);

  const selectBottomTab = useCallback((tab: ActiveTab) => {
    setHistory([]);
    setRoute({ kind: 'tab', tab });
  }, []);

  // 安卓物理/侧滑返回键原生支持：沿用底层通用历史栈逐层返回
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      const curr = navStateRef.current;
      if (curr.bannerModalOpen) {
        setBannerModalOpen(false);
        return;
      }
      if (curr.route.kind === 'editor' && editorBackHandlerRef.current) {
        editorBackHandlerRef.current();
        return;
      }
      if (curr.history.length > 0 || curr.route.kind !== 'tab') {
        popRoute();
        return;
      }
      if (curr.route.tab !== 'events') {
        selectBottomTab('events');
        return;
      }
      CapApp.exitApp();
    });
    return () => {
      listenerPromise.then((handle) => handle.remove());
    };
  }, [popRoute, selectBottomTab]);

  useEffect(() => {
    let active = true;
    const fallbackTimer = window.setTimeout(() => {
      if (active) setReady(true);
    }, 1500);
    ensureDemoSeeded().finally(() => {
      window.clearTimeout(fallbackTimer);
      if (active) setReady(true);
    });
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  const allEvents = useLiveQuery(
    async () => eventRepo.listAll(),
    [],
    [] as JournalEvent[],
  );
  const allPlans = useLiveQuery(
    async () => planRepo.listAll(),
    [],
    [] as LovePlan[],
  );
  const allNotes = useLiveQuery(
    async () => noteRepo.listAll(),
    [],
    [] as QuickNote[],
  );
  const allLetters = useLiveQuery(
    async () => letterRepo.listAll(),
    [],
    [] as LoveLetter[],
  );
  const allActivities = useLiveQuery(
    async () => activityRepo.listAll(),
    [],
    [] as PartnerActivity[],
  );
  const settings = useLiveQuery(
    async () => normalizeSettings(await db.settings.get('main')),
    [],
    DEFAULT_SETTINGS,
  );

  // 将外观深浅色、页面背景、贴纸风格、字体与字号实时同步到根元素
  useEffect(() => {
    const root = document.documentElement;
    const mode = settings.themeMode ?? 'light';
    const applyTheme = () => {
      const resolved =
        mode === 'system'
          ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : mode;
      const dark = resolved === 'dark';
      setResolvedDark(dark);
      root.setAttribute('data-theme', resolved);

      const bgMode = settings.bgMode ?? 'solid';
      const bgHex = resolveBgColorHex(
        settings.bgColor,
        dark,
        settings.bgColorDark,
      );
      root.setAttribute('data-bg-mode', bgMode);
      root.style.setProperty('--app-bg-color', bgHex);
      if (bgMode === 'image') {
        root.style.setProperty(
          '--app-header-bg',
          dark ? 'rgba(20, 16, 14, 0.78)' : 'rgba(252, 245, 232, 0.80)',
        );
      } else {
        root.style.setProperty(
          '--app-header-bg',
          `color-mix(in srgb, ${bgHex} 92%, transparent)`,
        );
      }
      if (bgMode === 'pattern') {
        const pat = buildBgPatternDataUrl(settings.bgPattern ?? 'cats', dark);
        root.style.setProperty('--app-bg-image', pat.image);
        root.style.setProperty('--app-bg-size', pat.size);
      } else {
        root.style.setProperty('--app-bg-image', 'none');
        root.style.setProperty('--app-bg-size', 'auto');
      }

      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', bgHex);
      }
    };

    applyTheme();
    root.setAttribute('data-sticker', settings.stickerStyle ?? 'washi');
    root.setAttribute('data-font', settings.fontFamily ?? 'system');
    root.setAttribute('data-font-scale', settings.fontScale ?? 'md');

    if (mode === 'system' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => applyTheme();
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
  }, [
    settings.themeMode,
    settings.bgMode,
    settings.bgColor,
    settings.bgColorDark,
    settings.bgPattern,
    settings.stickerStyle,
    settings.fontFamily,
    settings.fontScale,
  ]);

  const bgImageUrl = useMediaUrl(
    settings.bgMode === 'image' ? settings.bgImageMediaId : undefined,
    'full',
  );
  const photoWallpaperVisuals = useMemo(
    () =>
      buildPhotoWallpaperVisuals({
        isDark: resolvedDark,
        overlay: settings.bgImageOverlay ?? 0.72,
        blurPx: settings.bgImageBlur ?? 2,
        darkAutoDim: settings.bgImageDarkDim ?? true,
      }),
    [
      resolvedDark,
      settings.bgImageOverlay,
      settings.bgImageBlur,
      settings.bgImageDarkDim,
    ],
  );

  const currentActor = useMemo(() => getCurrentActor(settings), [settings]);

  // 切换登录账号时，自动切换该账号独立的「已解锁/已跳过手账」状态
  useEffect(() => {
    setPersistedBookAccess(loadAccountBookAccess(currentActor.userId));
    setSessionUnlockedHashes({});
  }, [currentActor.userId]);

  const handleManualCheckUpdate = useCallback(async () => {
    setCheckingUpdate(true);
    try {
      const serverUrl =
        settings.accountSpace?.cloudSync?.serverUrl || DEFAULT_CLOUD_SYNC_URL;
      const res = await checkAppUpdate(serverUrl, { fresh: true });
      setUpdateInfo(res);
      if (res.hasUpdate) {
        setUpdateModalOpen(true);
      }
      return res;
    } finally {
      setCheckingUpdate(false);
    }
  }, [settings.accountSpace?.cloudSync?.serverUrl]);

  // 应用启动后静默检查一次新版本（每个新版本号只自动提醒一次，避免打扰）
  useEffect(() => {
    if (!ready || startupUpdateCheckedRef.current) return;
    startupUpdateCheckedRef.current = true;
    const serverUrl =
      settings.accountSpace?.cloudSync?.serverUrl || DEFAULT_CLOUD_SYNC_URL;
    const timer = window.setTimeout(() => {
      void checkAppUpdate(serverUrl)
        .then((res) => {
          setUpdateInfo(res);
          if (
            res.hasUpdate &&
            res.latest.version &&
            res.latest.version !== getDismissedUpdateVersion()
          ) {
            setUpdateModalOpen(true);
          }
        })
        .catch(() => {
          // 离线或弱网时静默忽略启动检查失败
        });
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [ready, settings.accountSpace?.cloudSync?.serverUrl]);

  const activeJournal = useMemo(
    () =>
      settings.journals.find((j) => j.id === settings.activeJournalId) ??
      settings.journals[0] ??
      DEFAULT_JOURNAL_BOOK,
    [settings.journals, settings.activeJournalId],
  );

  const lockedBookIds = useMemo(() => {
    const set = new Set<string>();
    for (const j of settings.journals) {
      if (
        isBookLockedForUser(
          j,
          currentActor.userId,
          sessionUnlockedHashes,
          persistedBookAccess,
        )
      ) {
        set.add(j.id);
      }
    }
    return set;
  }, [
    settings.journals,
    currentActor.userId,
    sessionUnlockedHashes,
    persistedBookAccess,
  ]);

  const skippedBookIds = useMemo(() => {
    const set = new Set<string>();
    for (const j of settings.journals) {
      if (isBookSkippedForUser(j, currentActor.userId, persistedBookAccess)) {
        set.add(j.id);
      }
    }
    return set;
  }, [settings.journals, currentActor.userId, persistedBookAccess]);

  const pendingLockedBookPrompts = useMemo(
    () =>
      getPendingLockedBookPrompts(
        settings.journals,
        currentActor.userId,
        sessionUnlockedHashes,
        persistedBookAccess,
      ),
    [
      settings.journals,
      currentActor.userId,
      sessionUnlockedHashes,
      persistedBookAccess,
    ],
  );

  const isActiveJournalLocked = lockedBookIds.has(activeJournal.id);

  const handleUnlockBook = useCallback(
    (book: JournalBook) => {
      if (!book.passwordHash) return;
      setSessionUnlockedHashes((prev) => ({
        ...prev,
        [book.id]: book.passwordHash!,
      }));
      if (isPartnerLockedBook(book, currentActor.userId)) {
        setPersistedBookAccess((prev) => {
          const nextSkipped = { ...prev.skipped };
          delete nextSkipped[book.id];
          const next = {
            unlocked: { ...prev.unlocked, [book.id]: book.passwordHash! },
            skipped: nextSkipped,
          };
          saveAccountBookAccess(currentActor.userId, next);
          return next;
        });
      }
    },
    [currentActor.userId],
  );

  const handleSkipLockedBook = useCallback(
    (book: JournalBook) => {
      if (!book.passwordHash) return;
      const nextSkippedMap = {
        ...persistedBookAccess.skipped,
        [book.id]: book.passwordHash,
      };
      const nextAccess = {
        unlocked: persistedBookAccess.unlocked,
        skipped: nextSkippedMap,
      };
      setPersistedBookAccess(nextAccess);
      saveAccountBookAccess(currentActor.userId, nextAccess);

      // 若当前正停留在这本被跳过的加密手账，自动切换到一本未上锁的手账本方便直接查看
      if (activeJournal.id === book.id) {
        const openBook = settings.journals.find(
          (j) =>
            j.id !== book.id &&
            !isBookLockedForUser(
              j,
              currentActor.userId,
              sessionUnlockedHashes,
              nextAccess,
            ),
        );
        if (openBook) {
          void settingsRepo.save({ activeJournalId: openBook.id });
        }
      }
    },
    [
      activeJournal.id,
      currentActor.userId,
      persistedBookAccess,
      sessionUnlockedHashes,
      settings.journals,
    ],
  );

  const activeEvents = useMemo(
    () => allEvents.filter((e) => resolveJournalId(e.journalId) === activeJournal.id),
    [allEvents, activeJournal.id],
  );

  const activePlans = useMemo(
    () => allPlans.filter((p) => resolveJournalId(p.journalId) === activeJournal.id),
    [allPlans, activeJournal.id],
  );

  const activeNotes = useMemo(
    () => allNotes.filter((n) => resolveJournalId(n.journalId) === activeJournal.id),
    [allNotes, activeJournal.id],
  );

  const activeLetters = useMemo(
    () => allLetters.filter((l) => resolveJournalId(l.journalId) === activeJournal.id),
    [allLetters, activeJournal.id],
  );

  const activeActivities = useMemo(
    () =>
      allActivities.filter((a) => {
        const jid = resolveJournalId(a.journalId);
        if (lockedBookIds.has(jid)) return false;
        return jid === activeJournal.id;
      }),
    [allActivities, activeJournal.id, lockedBookIds],
  );

  const triggerCoupleSync = useCallback(async (options?: { manual?: boolean }) => {
    const manual = Boolean(options?.manual);
    const latestSettings = await settingsRepo.get();
    const space = latestSettings.accountSpace;
    const cloud = space?.cloudSync;
    const acc = space?.account;
    if (!cloud?.token || !acc?.id) return;
    const serverUrl = cloud.serverUrl || DEFAULT_CLOUD_SYNC_URL;

    let coupleId = cloud.coupleId ?? null;
    let partner = space?.partner ?? null;

    if (manual) setSyncBusy(true);
    try {
      // 若本机尚未拿到 coupleId / partner（例如对方刚刚点击了同意），先自动拉取一次云端账号状态
      if (!coupleId || !partner) {
        const overview = await fetchCloudOverview(serverUrl, cloud.token);
        coupleId = overview.user.coupleId ?? null;
        partner = overview.partner
          ? {
              id: overview.partner.id,
              nickname: overview.partner.nickname,
              code: overview.partner.code,
              boundAt: space?.partner?.boundAt ?? Date.now(),
            }
          : null;
        await settingsRepo.save({
          accountSpace: {
            ...space,
            account: {
              id: overview.user.id,
              nickname: overview.user.nickname,
              identifier: overview.user.email,
              inviteCode: overview.user.inviteCode,
              loggedInAt: acc.loggedInAt,
              cloudBacked: true,
            },
            partner,
            pendingInvite:
              overview.incomingInvites[0] ?? overview.outgoingInvite ?? null,
            cloudSync: {
              ...cloud,
              serverUrl,
              coupleId,
            },
          },
        });
      }

      if (!coupleId || !partner) return;

      const res = await runCoupleRelaySync(serverUrl, cloud.token, coupleId, acc.id);
      const hasChanges =
        res.pulledOps > 0 ||
        res.pushedOps > 0 ||
        res.receivedMedia > 0 ||
        res.sentMedia > 0;
      if (manual || hasChanges) {
        const afterSyncSettings = await settingsRepo.get();
        await settingsRepo.save({
          accountSpace: {
            ...afterSyncSettings.accountSpace,
            cloudSync: {
              ...afterSyncSettings.accountSpace?.cloudSync,
              serverUrl,
              token: cloud.token,
              coupleId,
              lastSyncAt: Date.now(),
            },
          },
        });
      }
    } catch {
      // 网络离线时静默保留本机数据，待下次联网再同步
    } finally {
      if (manual) setSyncBusy(false);
    }
  }, []);

  const scheduleAutoSync = useCallback(() => {
    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      void triggerCoupleSync();
    }, 350);
  }, [triggerCoupleSync]);

  // 已登录云端账号时：建立免费 WebSocket 休眠长连接实现约 1 秒实时推送，并保留保底静默同步与切回前台秒同步
  const cloudToken = settings.accountSpace?.cloudSync?.token;
  const cloudCoupleId = settings.accountSpace?.cloudSync?.coupleId;
  const cloudServerUrl =
    settings.accountSpace?.cloudSync?.serverUrl || DEFAULT_CLOUD_SYNC_URL;
  const hasCloudLogin = Boolean(
    settings.accountSpace?.account?.id && cloudToken,
  );

  // 实时 WebSocket 长连接：伴侣一保存，服务端立刻广播提醒，本机零等待静默拉取
  useEffect(() => {
    if (!ready || !hasCloudLogin || !cloudToken || !cloudCoupleId) {
      wsConnectedRef.current = false;
      return;
    }
    const handle = connectCoupleSyncSocket(
      cloudServerUrl,
      cloudToken,
      () => {
        void triggerCoupleSync();
      },
      (connected) => {
        wsConnectedRef.current = connected;
      },
    );
    return () => {
      wsConnectedRef.current = false;
      handle.dispose();
    };
  }, [ready, hasCloudLogin, cloudServerUrl, cloudToken, cloudCoupleId, triggerCoupleSync]);

  useEffect(() => {
    if (!ready || !hasCloudLogin) return;
    void triggerCoupleSync();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void triggerCoupleSync();
      }
    };
    const onOnline = () => {
      void triggerCoupleSync();
    };
    window.addEventListener('focus', onFocusOrVisible);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const appStateListener = Capacitor.isNativePlatform()
      ? CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            void triggerCoupleSync();
          }
        })
      : null;

    // 长连接在线时 25 秒保底静默同步（更省电省额度）；长连接断开时自动切回 8 秒保底
    let tickCount = 0;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      tickCount += 1;
      if (wsConnectedRef.current && tickCount % 3 !== 0) return;
      void triggerCoupleSync();
    }, 8000);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (appStateListener) {
        appStateListener.then((h) => h.remove()).catch(() => {});
      }
      window.clearInterval(intervalId);
    };
  }, [ready, hasCloudLogin, triggerCoupleSync]);

  const journalEventCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of allEvents) {
      const jid = resolveJournalId(ev.journalId);
      counts[jid] = (counts[jid] ?? 0) + 1;
    }
    return counts;
  }, [allEvents]);

  const hasDemoItems = useMemo(
    () =>
      allEvents.some((e) => e.isDemo) ||
      allPlans.some((p) => p.isDemo) ||
      allNotes.some((n) => n.isDemo) ||
      allLetters.some((l) => l.isDemo),
    [allEvents, allPlans, allNotes, allLetters],
  );

  const openNewEventEditor = (dateStr?: string) => {
    const d = dateStr || getTodayStr();
    pushRoute({
      kind: 'editor',
      isEditing: false,
      draft: {
        journalId: activeJournal.id,
        title: '',
        calendarLabel: '',
        startDate: d,
        endDate: d,
        summary: '',
        content: '',
        mediaIds: [],
        photoNotes: {},
        location: '',
      },
    });
  };

  const openEditEvent = (event: JournalEvent) => {
    pushRoute({
      kind: 'editor',
      isEditing: true,
      draft: {
        id: event.id,
        journalId: resolveJournalId(event.journalId),
        title: event.title,
        calendarLabel: event.calendarLabel ?? '',
        startDate: event.startDate,
        endDate: event.endDate,
        summary: event.summary,
        content: event.content,
        coverMediaId: event.coverMediaId,
        mediaIds: [...event.mediaIds],
        photoNotes: { ...(event.photoNotes ?? {}) },
        location: event.location ?? '',
        sourcePlanId: event.sourcePlanId,
        accentColor: event.accentColor,
      },
    });
  };

  const handleConvertPlanToEvent = async (plan: LovePlan) => {
    const latestPlan = (await db.plans.get(plan.id)) ?? plan;
    const draft = buildEventDraftFromPlan({
      ...latestPlan,
      journalId: resolveJournalId(latestPlan.journalId),
    });
    pushRoute({
      kind: 'editor',
      isEditing: false,
      fromPlanTitle: latestPlan.title,
      draft,
    });
  };

  const handleSaveEvent = async (event: JournalEvent) => {
    const existing = await eventRepo.getById(event.id);
    const actor = getCurrentActor(settings);
    const now = Date.now();
    const toSave: JournalEvent = existing
      ? {
          ...event,
          journalId: resolveJournalId(existing.journalId ?? event.journalId),
          createdAt: existing.createdAt,
          createdBy: existing.createdBy ?? actor,
          updatedBy: actor,
          likes: existing.likes,
          comments: existing.comments,
          updatedAt: now,
        }
      : {
          ...event,
          journalId: event.journalId ?? activeJournal.id,
          createdBy: actor,
          updatedBy: actor,
          updatedAt: now,
        };
    await eventRepo.save(toSave);
    await activityRepo.record({
      journalId: toSave.journalId,
      actorUserId: actor.userId,
      actorNickname: actor.nickname,
      action: existing ? 'edit' : 'create',
      targetType: 'event',
      targetId: toSave.id,
      targetTitle: toSave.title || '未命名事件',
      snippet: toSave.summary || toSave.content?.slice(0, 40) || undefined,
    });

    if (toSave.sourcePlanId) {
      const sourcePlan = await db.plans.get(toSave.sourcePlanId);
      if (sourcePlan) {
        await planRepo.save({
          ...sourcePlan,
          status: 'completed',
          convertedEventId: toSave.id,
          updatedBy: actor,
          updatedAt: Date.now(),
        });
      }
    }
    scheduleAutoSync();

    // 保存编辑后直接替换当前编辑路由为详情页，保证返回栈不会又退回编辑器
    setRoute({ kind: 'detail', eventId: toSave.id });
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.kind === 'detail' && last.eventId === toSave.id) {
        return prev.slice(0, -1);
      }
      return prev;
    });
  };

  const handleUpdateEventInline = async (updated: JournalEvent) => {
    const existing = await eventRepo.getById(updated.id);
    const actor = getCurrentActor(settings);
    const toSave: JournalEvent = {
      ...updated,
      createdBy: existing?.createdBy ?? updated.createdBy ?? actor,
      updatedBy: actor,
      updatedAt: Date.now(),
    };
    await eventRepo.save(toSave);
    await activityRepo.record({
      journalId: toSave.journalId,
      actorUserId: actor.userId,
      actorNickname: actor.nickname,
      action: 'edit',
      targetType: 'event',
      targetId: toSave.id,
      targetTitle: toSave.title || '未命名事件',
    });
    scheduleAutoSync();
  };

  const handleSaveNoteWithMeta = async (note: QuickNote) => {
    const existing = await db.notes.get(note.id);
    const actor = getCurrentActor(settings);
    const toSave: QuickNote = {
      ...note,
      journalId: resolveJournalId(existing?.journalId ?? note.journalId ?? activeJournal.id),
      createdBy: existing?.createdBy ?? note.createdBy ?? actor,
      updatedBy: actor,
      likes: existing?.likes ?? note.likes,
      comments: existing?.comments ?? note.comments,
      updatedAt: Date.now(),
    };
    await noteRepo.save(toSave);
    await activityRepo.record({
      journalId: toSave.journalId,
      actorUserId: actor.userId,
      actorNickname: actor.nickname,
      action: existing ? 'edit' : 'create',
      targetType: 'note',
      targetId: toSave.id,
      targetTitle: toSave.content.trim().slice(0, 14) || '随笔便利贴',
      snippet: toSave.content.trim().slice(0, 48) || undefined,
    });
    scheduleAutoSync();
  };

  const handleSavePlanWithMeta = async (plan: LovePlan) => {
    const existing = await db.plans.get(plan.id);
    const actor = getCurrentActor(settings);
    const toSave: LovePlan = {
      ...plan,
      journalId: resolveJournalId(existing?.journalId ?? plan.journalId ?? activeJournal.id),
      createdBy: existing?.createdBy ?? plan.createdBy ?? actor,
      updatedBy: actor,
      likes: existing?.likes ?? plan.likes,
      comments: existing?.comments ?? plan.comments,
      updatedAt: Date.now(),
    };
    await planRepo.save(toSave);
    await activityRepo.record({
      journalId: toSave.journalId,
      actorUserId: actor.userId,
      actorNickname: actor.nickname,
      action: existing ? 'edit' : 'create',
      targetType: 'plan',
      targetId: toSave.id,
      targetTitle: toSave.title || '恋爱计划',
      snippet: toSave.description?.slice(0, 40) || undefined,
    });
    scheduleAutoSync();
  };

  const handleSaveLetterWithMeta = async (letter: LoveLetter) => {
    const existing = await db.letters.get(letter.id);
    const actor = getCurrentActor(settings);
    const toSave: LoveLetter = {
      ...letter,
      journalId: resolveJournalId(existing?.journalId ?? letter.journalId ?? activeJournal.id),
      createdBy: existing?.createdBy ?? letter.createdBy ?? actor,
      updatedBy: actor,
      likes: existing?.likes ?? letter.likes,
      comments: existing?.comments ?? letter.comments,
      updatedAt: Date.now(),
    };
    await letterRepo.save(toSave);
    await activityRepo.record({
      journalId: toSave.journalId,
      actorUserId: actor.userId,
      actorNickname: actor.nickname,
      action: existing ? 'edit' : 'create',
      targetType: 'letter',
      targetId: toSave.id,
      targetTitle: toSave.title || '一封时光信',
    });
    scheduleAutoSync();
  };

  const toggleLikeOnTarget = async (
    targetType: ActivityTargetType,
    targetId: string,
  ) => {
    const actor = getCurrentActor(settings);
    const now = Date.now();
    const updateLikes = (prev?: JournalEvent['likes']) => {
      const list = prev ?? [];
      const exists = list.some((l) => l.userId === actor.userId);
      return {
        added: !exists,
        next: exists
          ? list.filter((l) => l.userId !== actor.userId)
          : [...list, { userId: actor.userId, nickname: actor.nickname, createdAt: now }],
      };
    };

    if (targetType === 'event') {
      const item = await db.events.get(targetId);
      if (!item) return;
      const { added, next } = updateLikes(item.likes);
      await eventRepo.save({ ...item, likes: next, updatedAt: now });
      if (added) {
        await activityRepo.record({
          journalId: item.journalId,
          actorUserId: actor.userId,
          actorNickname: actor.nickname,
          action: 'like',
          targetType: 'event',
          targetId: item.id,
          targetTitle: item.title,
        });
      }
    } else if (targetType === 'note') {
      const item = await db.notes.get(targetId);
      if (!item) return;
      const { added, next } = updateLikes(item.likes);
      await noteRepo.save({ ...item, likes: next, updatedAt: now });
      if (added) {
        await activityRepo.record({
          journalId: item.journalId,
          actorUserId: actor.userId,
          actorNickname: actor.nickname,
          action: 'like',
          targetType: 'note',
          targetId: item.id,
          targetTitle: item.content.trim().slice(0, 14) || '随笔便利贴',
        });
      }
    } else if (targetType === 'plan') {
      const item = await db.plans.get(targetId);
      if (!item) return;
      const { added, next } = updateLikes(item.likes);
      await planRepo.save({ ...item, likes: next, updatedAt: now });
      if (added) {
        await activityRepo.record({
          journalId: item.journalId,
          actorUserId: actor.userId,
          actorNickname: actor.nickname,
          action: 'like',
          targetType: 'plan',
          targetId: item.id,
          targetTitle: item.title,
        });
      }
    } else if (targetType === 'letter') {
      const item = await db.letters.get(targetId);
      if (!item) return;
      const { added, next } = updateLikes(item.likes);
      await letterRepo.save({ ...item, likes: next, updatedAt: now });
      if (added) {
        await activityRepo.record({
          journalId: item.journalId,
          actorUserId: actor.userId,
          actorNickname: actor.nickname,
          action: 'like',
          targetType: 'letter',
          targetId: item.id,
          targetTitle: item.title,
        });
      }
    }
    scheduleAutoSync();
  };

  const addCommentOnTarget = async (
    targetType: ActivityTargetType,
    targetId: string,
    text: string,
  ) => {
    const clean = text.trim();
    if (!clean) return;
    const actor = getCurrentActor(settings);
    const now = Date.now();
    const comment = {
      id: createId('cmt'),
      userId: actor.userId,
      nickname: actor.nickname,
      text: clean,
      createdAt: now,
    };

    if (targetType === 'event') {
      const item = await db.events.get(targetId);
      if (!item) return;
      await eventRepo.save({
        ...item,
        comments: [...(item.comments ?? []), comment],
        updatedAt: now,
      });
      await activityRepo.record({
        journalId: item.journalId,
        actorUserId: actor.userId,
        actorNickname: actor.nickname,
        action: 'comment',
        targetType: 'event',
        targetId: item.id,
        targetTitle: item.title,
        snippet: clean.slice(0, 60),
      });
    } else if (targetType === 'note') {
      const item = await db.notes.get(targetId);
      if (!item) return;
      await noteRepo.save({
        ...item,
        comments: [...(item.comments ?? []), comment],
        updatedAt: now,
      });
      await activityRepo.record({
        journalId: item.journalId,
        actorUserId: actor.userId,
        actorNickname: actor.nickname,
        action: 'comment',
        targetType: 'note',
        targetId: item.id,
        targetTitle: item.content.trim().slice(0, 14) || '随笔便利贴',
        snippet: clean.slice(0, 60),
      });
    } else if (targetType === 'plan') {
      const item = await db.plans.get(targetId);
      if (!item) return;
      await planRepo.save({
        ...item,
        comments: [...(item.comments ?? []), comment],
        updatedAt: now,
      });
      await activityRepo.record({
        journalId: item.journalId,
        actorUserId: actor.userId,
        actorNickname: actor.nickname,
        action: 'comment',
        targetType: 'plan',
        targetId: item.id,
        targetTitle: item.title,
        snippet: clean.slice(0, 60),
      });
    } else if (targetType === 'letter') {
      const item = await db.letters.get(targetId);
      if (!item) return;
      await letterRepo.save({
        ...item,
        comments: [...(item.comments ?? []), comment],
        updatedAt: now,
      });
      await activityRepo.record({
        journalId: item.journalId,
        actorUserId: actor.userId,
        actorNickname: actor.nickname,
        action: 'comment',
        targetType: 'letter',
        targetId: item.id,
        targetTitle: item.title,
        snippet: clean.slice(0, 60),
      });
    }
    scheduleAutoSync();
  };

  const deleteCommentOnTarget = async (
    targetType: ActivityTargetType,
    targetId: string,
    commentId: string,
  ) => {
    const now = Date.now();
    if (targetType === 'event') {
      const item = await db.events.get(targetId);
      if (!item) return;
      await eventRepo.save({
        ...item,
        comments: (item.comments ?? []).filter((c) => c.id !== commentId),
        updatedAt: now,
      });
    } else if (targetType === 'note') {
      const item = await db.notes.get(targetId);
      if (!item) return;
      await noteRepo.save({
        ...item,
        comments: (item.comments ?? []).filter((c) => c.id !== commentId),
        updatedAt: now,
      });
    } else if (targetType === 'plan') {
      const item = await db.plans.get(targetId);
      if (!item) return;
      await planRepo.save({
        ...item,
        comments: (item.comments ?? []).filter((c) => c.id !== commentId),
        updatedAt: now,
      });
    } else if (targetType === 'letter') {
      const item = await db.letters.get(targetId);
      if (!item) return;
      await letterRepo.save({
        ...item,
        comments: (item.comments ?? []).filter((c) => c.id !== commentId),
        updatedAt: now,
      });
    }
    scheduleAutoSync();
  };

  const resolveActivityItem = useCallback(
    (targetType: ActivityTargetType, targetId: string) => {
      const uid = currentActor.userId;
      const item =
        targetType === 'event'
          ? allEvents.find((x) => x.id === targetId)
          : targetType === 'note'
            ? allNotes.find((x) => x.id === targetId)
            : targetType === 'plan'
              ? allPlans.find((x) => x.id === targetId)
              : allLetters.find((x) => x.id === targetId);
      if (!item) {
        return { likedByMe: false, likeCount: 0, commentCount: 0, exists: false };
      }
      return {
        likedByMe: (item.likes ?? []).some((l) => l.userId === uid),
        likeCount: item.likes?.length ?? 0,
        commentCount: item.comments?.length ?? 0,
        exists: true,
      };
    },
    [allEvents, allNotes, allPlans, allLetters, currentActor.userId],
  );

  const handleOpenActivityTarget = async (act: PartnerActivity) => {
    await activityRepo.markRead(act.id);
    if (act.targetType === 'event') {
      if (allEvents.some((x) => x.id === act.targetId)) {
        pushRoute({ kind: 'detail', eventId: act.targetId });
      }
    } else if (act.targetType === 'note') {
      setFocusNoteId(act.targetId);
      setRoute({ kind: 'tab', tab: 'events' });
    } else if (act.targetType === 'plan') {
      setFocusPlanId(act.targetId);
      pushRoute({ kind: 'tab', tab: 'plans' });
    } else if (act.targetType === 'letter') {
      setFocusLetterId(act.targetId);
      pushRoute({ kind: 'tab', tab: 'plans' });
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    await eventRepo.remove(eventId);
    recordCloudDeletion('event', eventId);
    scheduleAutoSync();
    setHistory((prev) =>
      prev.filter((r) => !(r.kind === 'detail' && r.eventId === eventId)),
    );
    popRoute();
  };

  const handleSwitchJournal = async (journalId: string) => {
    await settingsRepo.save({ activeJournalId: journalId });
  };

  const handleSaveJournalBook = async (book: JournalBook, isNew: boolean) => {
    const current = await settingsRepo.get();
    const actor = getCurrentActor(current);
    const stampedBook: JournalBook = isNew
      ? {
          ...book,
          ownerUserId: actor.userId,
          ownerNickname: actor.nickname,
        }
      : {
          ...book,
          ownerUserId:
            book.ownerUserId ??
            current.journals.find((j) => j.id === book.id)?.ownerUserId,
          ownerNickname:
            book.ownerNickname ??
            current.journals.find((j) => j.id === book.id)?.ownerNickname,
          lockUpdatedAt:
            book.lockUpdatedAt ??
            current.journals.find((j) => j.id === book.id)?.lockUpdatedAt,
        };
    const nextJournals = isNew
      ? [...current.journals, stampedBook]
      : current.journals.map((j) => (j.id === stampedBook.id ? stampedBook : j));
    await settingsRepo.save({
      journals: nextJournals,
      activeJournalId: isNew ? stampedBook.id : current.activeJournalId,
    });
    scheduleAutoSync();
  };

  const handleDeleteJournalBook = async (journalId: string) => {
    await deleteJournalBook(journalId);
    scheduleAutoSync();
  };

  const activeDetailEvent =
    route.kind === 'detail'
      ? allEvents.find(
          (e) =>
            e.id === route.eventId &&
            !lockedBookIds.has(resolveJournalId(e.journalId)),
        )
      : undefined;

  const canGoBackOnTab = route.kind === 'tab' && history.length > 0;
  const activeTab: ActiveTab = route.kind === 'tab' ? route.tab : 'events';

  return (
    <div className="min-h-dvh w-full sm:flex sm:justify-center sm:py-4">
      <div className="cream-paper sm:cookie-shell relative flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-clip sm:min-h-[calc(100dvh-2rem)] sm:rounded-[34px]">
        {settings.bgMode === 'image' && bgImageUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-y-0 left-1/2 z-0 w-full max-w-[430px] -translate-x-1/2 overflow-hidden sm:inset-y-4 sm:rounded-[32px]"
          >
            <img
              src={bgImageUrl}
              alt=""
              className="h-full w-full object-cover transition-[filter,transform] duration-300"
              style={{
                filter: photoWallpaperVisuals.imgFilter,
                transform: photoWallpaperVisuals.imgTransform,
              }}
            />
            <div
              className="absolute inset-0 transition-[background] duration-300"
              style={{
                background: photoWallpaperVisuals.scrimBackground,
              }}
            />
          </div>
        )}
        <div className="relative z-10 flex min-h-dvh flex-1 flex-col sm:min-h-[calc(100dvh-2rem)]">
        {!ready ? (
          <div className="flex min-h-dvh items-center justify-center text-[13px] text-[#8C7B70]">
            正在打开奶油手账本…
          </div>
        ) : route.kind === 'detail' && activeDetailEvent ? (
          <EventDetailPage
            event={activeDetailEvent}
            currentUserId={currentActor.userId}
            partnerNickname={settings.accountSpace?.partner?.nickname}
            onBack={popRoute}
            onEdit={(ev) => openEditEvent(ev)}
            onUpdateEvent={handleUpdateEventInline}
            onToggleLike={(ev) => toggleLikeOnTarget('event', ev.id)}
            onAddComment={(ev, text) => addCommentOnTarget('event', ev.id, text)}
            onDeleteComment={(ev, cid) => deleteCommentOnTarget('event', ev.id, cid)}
            onDelete={handleDeleteEvent}
            onJumpToCalendar={(dateStr) => {
              setCalendarFocusDate(dateStr);
              pushRoute({ kind: 'tab', tab: 'calendar' });
            }}
            onJumpToPlan={(planId) => {
              setFocusPlanId(planId);
              pushRoute({ kind: 'tab', tab: 'plans' });
            }}
          />
        ) : route.kind === 'editor' ? (
          <EventEditorPage
            initialDraft={route.draft}
            isEditing={route.isEditing}
            fromPlanTitle={route.fromPlanTitle}
            registerBackHandler={(fn) => {
              editorBackHandlerRef.current = fn;
            }}
            onCancel={popRoute}
            onSave={handleSaveEvent}
          />
        ) : route.kind === 'account' ? (
          <AccountSpacePage settings={settings} onBack={popRoute} />
        ) : route.kind === 'settings' ? (
          <SettingsPage
            subPage={route.subPage}
            settings={settings}
            hasDemoItems={hasDemoItems}
            lockedBookIds={lockedBookIds}
            updateInfo={updateInfo}
            checkingUpdate={checkingUpdate}
            onCheckUpdate={handleManualCheckUpdate}
            onOpenUpdateModal={() => setUpdateModalOpen(true)}
            onUnlockBook={handleUnlockBook}
            onSyncTrigger={scheduleAutoSync}
            onNavigateSubPage={(sub) => pushRoute({ kind: 'settings', subPage: sub })}
            onBack={popRoute}
          />
        ) : (
          <>
            {activeTab !== 'profile' && isActiveJournalLocked ? (
              <JournalLockOverlay
                book={activeJournal}
                otherBooks={settings.journals.filter((j) => j.id !== activeJournal.id)}
                currentUserId={currentActor.userId}
                partnerFallbackName={settings.accountSpace?.partner?.nickname}
                onUnlocked={handleUnlockBook}
                onSwitchJournal={handleSwitchJournal}
              />
            ) : (
              <PullToRefresh
                enabled={hasCloudLogin && Boolean(cloudCoupleId)}
                onRefresh={() => triggerCoupleSync({ manual: true })}
              >
                {activeTab === 'events' && (
                  <EventsPage
                    events={activeEvents}
                    notes={activeNotes}
                    activities={activeActivities}
                    currentUserId={currentActor.userId}
                    settings={settings}
                    activeJournal={activeJournal}
                    journalEventCounts={journalEventCounts}
                    lockedBookIds={lockedBookIds}
                    focusNoteId={focusNoteId}
                    onConsumeFocusNoteId={() => setFocusNoteId(null)}
                    syncBusy={syncBusy}
                    onSyncNow={() => void triggerCoupleSync({ manual: true })}
                    resolveActivityItem={resolveActivityItem}
                    onOpenActivityTarget={(act) => void handleOpenActivityTarget(act)}
                    onToggleActivityLike={(act) =>
                      toggleLikeOnTarget(act.targetType, act.targetId)
                    }
                    onQuickActivityComment={(act, text) =>
                      addCommentOnTarget(act.targetType, act.targetId, text)
                    }
                    onMarkAllActivitiesRead={() => activityRepo.markAllRead()}
                    onBack={canGoBackOnTab ? popRoute : undefined}
                    onSelectEvent={(eventId) =>
                      pushRoute({ kind: 'detail', eventId })
                    }
                    onCreateEvent={() => openNewEventEditor()}
                    onSaveNote={handleSaveNoteWithMeta}
                    onDeleteNote={async (noteId) => {
                      await noteRepo.remove(noteId);
                      recordCloudDeletion('note', noteId);
                      scheduleAutoSync();
                    }}
                    onToggleNoteLike={(note) => toggleLikeOnTarget('note', note.id)}
                    onAddNoteComment={(note, text) =>
                      addCommentOnTarget('note', note.id, text)
                    }
                    onDeleteNoteComment={(note, cid) =>
                      deleteCommentOnTarget('note', note.id, cid)
                    }
                    onOpenBannerManager={() => setBannerModalOpen(true)}
                    onSwitchJournal={handleSwitchJournal}
                    onSwitchToProfile={() => pushRoute({ kind: 'tab', tab: 'profile' })}
                  />
                )}

                {activeTab === 'calendar' && (
                  <CalendarPage
                    events={activeEvents}
                    settings={settings}
                    activeJournal={activeJournal}
                    journalEventCounts={journalEventCounts}
                    lockedBookIds={lockedBookIds}
                    focusDate={calendarFocusDate}
                    onConsumeFocusDate={() => setCalendarFocusDate(null)}
                    onBack={canGoBackOnTab ? popRoute : undefined}
                    onOpenEventDetail={(eventId) =>
                      pushRoute({ kind: 'detail', eventId })
                    }
                    onCreateEventForDate={(dateStr) => openNewEventEditor(dateStr)}
                    onSwitchJournal={handleSwitchJournal}
                    onSwitchToProfile={() => pushRoute({ kind: 'tab', tab: 'profile' })}
                  />
                )}

                {activeTab === 'plans' && (
                  <PlansPage
                    plans={activePlans}
                    letters={activeLetters}
                    activeJournalId={activeJournal.id}
                    currentUserId={currentActor.userId}
                    partnerNickname={settings.accountSpace?.partner?.nickname}
                    language={settings.language}
                    focusPlanId={focusPlanId}
                    onConsumeFocusPlanId={() => setFocusPlanId(null)}
                    focusLetterId={focusLetterId}
                    onConsumeFocusLetterId={() => setFocusLetterId(null)}
                    onBack={canGoBackOnTab ? popRoute : undefined}
                    onSavePlan={handleSavePlanWithMeta}
                    onDeletePlan={async (planId) => {
                      await planRepo.remove(planId);
                      recordCloudDeletion('plan', planId);
                      scheduleAutoSync();
                    }}
                    onTogglePlanLike={(plan) => toggleLikeOnTarget('plan', plan.id)}
                    onAddPlanComment={(plan, text) =>
                      addCommentOnTarget('plan', plan.id, text)
                    }
                    onDeletePlanComment={(plan, cid) =>
                      deleteCommentOnTarget('plan', plan.id, cid)
                    }
                    onSaveLetter={handleSaveLetterWithMeta}
                    onDeleteLetter={async (letterId) => {
                      await letterRepo.remove(letterId);
                      recordCloudDeletion('letter', letterId);
                      scheduleAutoSync();
                    }}
                    onConvertPlanToEvent={handleConvertPlanToEvent}
                    onOpenConvertedEvent={(eventId) =>
                      pushRoute({ kind: 'detail', eventId })
                    }
                  />
                )}

                {activeTab === 'profile' && (
                  <ProfilePage
                    settings={settings}
                    activeJournal={activeJournal}
                    eventsCount={isActiveJournalLocked ? 0 : activeEvents.length}
                    plansCount={isActiveJournalLocked ? 0 : activePlans.length}
                    journalEventCounts={journalEventCounts}
                    lockedBookIds={lockedBookIds}
                    skippedBookIds={skippedBookIds}
                    onSwitchJournal={handleSwitchJournal}
                    onSaveJournalBook={handleSaveJournalBook}
                    onDeleteJournalBook={handleDeleteJournalBook}
                    onJumpToEvents={() => pushRoute({ kind: 'tab', tab: 'events' })}
                    onJumpToPlans={() => pushRoute({ kind: 'tab', tab: 'plans' })}
                    onJumpToAnniversaries={() =>
                      pushRoute({ kind: 'settings', subPage: 'anniversaries' })
                    }
                    onOpenAccountSpace={() => pushRoute({ kind: 'account' })}
                    onOpenSettings={() =>
                      pushRoute({ kind: 'settings', subPage: 'root' })
                    }
                  />
                )}
              </PullToRefresh>
            )}

            <BottomNav
              activeTab={activeTab}
              language={settings.language}
              onChange={selectBottomTab}
            />
          </>
        )}

        {bannerModalOpen && (
          <BannerAnniversaryModal
            settings={settings}
            onClose={() => setBannerModalOpen(false)}
            onSaveSettings={async (patch) => {
              await settingsRepo.save(patch);
              scheduleAutoSync();
            }}
          />
        )}

        {ready && pendingLockedBookPrompts.length > 0 && (
          <LockedBookSyncModal
            books={pendingLockedBookPrompts}
            partnerFallbackName={settings.accountSpace?.partner?.nickname}
            onUnlockBook={handleUnlockBook}
            onSkipBook={handleSkipLockedBook}
          />
        )}

        {updateModalOpen && updateInfo?.hasUpdate && (
          <AppUpdateModal
            result={updateInfo}
            onClose={() => setUpdateModalOpen(false)}
          />
        )}
        </div>
      </div>
    </div>
  );
}

export default App;
