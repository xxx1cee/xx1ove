import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BannerAnniversaryModal } from './components/BannerAnniversaryModal';
import { BottomNav } from './components/BottomNav';
import { JournalLockOverlay } from './components/JournalLockOverlay';
import { AccountSpacePage } from './pages/AccountSpacePage';
import { CalendarPage } from './pages/CalendarPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventEditorPage } from './pages/EventEditorPage';
import { EventsPage } from './pages/EventsPage';
import { PlansPage } from './pages/PlansPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage, type SettingsSubPage } from './pages/SettingsPage';
import {
  db,
  DEFAULT_JOURNAL_BOOK,
  DEFAULT_SETTINGS,
  deleteJournalBook,
  eventRepo,
  letterRepo,
  normalizeSettings,
  noteRepo,
  planRepo,
  resolveJournalId,
  settingsRepo,
} from './storage/db';
import { ensureDemoSeeded } from './storage/seedDemo';
import type {
  ActiveTab,
  EventDraft,
  JournalBook,
  JournalEvent,
  LoveLetter,
  LovePlan,
  QuickNote,
} from './types/models';
import { getTodayStr } from './utils/dateUtils';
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
  const [unlockedJournalIds, setUnlockedJournalIds] = useState<Record<string, boolean>>({});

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
  const settings = useLiveQuery(
    async () => normalizeSettings(await db.settings.get('main')),
    [],
    DEFAULT_SETTINGS,
  );

  // 将外观深浅色、贴纸风格、字体与字号实时同步到根元素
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
      root.setAttribute('data-theme', resolved);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', resolved === 'dark' ? '#1D1714' : '#FCF5E8');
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
    settings.stickerStyle,
    settings.fontFamily,
    settings.fontScale,
  ]);

  const activeJournal = useMemo(
    () =>
      settings.journals.find((j) => j.id === settings.activeJournalId) ??
      settings.journals[0] ??
      DEFAULT_JOURNAL_BOOK,
    [settings.journals, settings.activeJournalId],
  );

  const isActiveJournalLocked = Boolean(
    activeJournal.passwordHash && !unlockedJournalIds[activeJournal.id],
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
    const toSave: JournalEvent = existing
      ? {
          ...event,
          journalId: resolveJournalId(existing.journalId ?? event.journalId),
          createdAt: existing.createdAt,
        }
      : {
          ...event,
          journalId: event.journalId ?? activeJournal.id,
        };
    await eventRepo.save(toSave);

    if (toSave.sourcePlanId) {
      const sourcePlan = await db.plans.get(toSave.sourcePlanId);
      if (sourcePlan) {
        await planRepo.save({
          ...sourcePlan,
          status: 'completed',
          convertedEventId: toSave.id,
          updatedAt: Date.now(),
        });
      }
    }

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

  const handleDeleteEvent = async (eventId: string) => {
    await eventRepo.remove(eventId);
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
    const nextJournals = isNew
      ? [...current.journals, book]
      : current.journals.map((j) => (j.id === book.id ? book : j));
    await settingsRepo.save({
      journals: nextJournals,
      activeJournalId: isNew ? book.id : current.activeJournalId,
    });
  };

  const handleDeleteJournalBook = async (journalId: string) => {
    await deleteJournalBook(journalId);
  };

  const activeDetailEvent =
    route.kind === 'detail'
      ? allEvents.find((e) => e.id === route.eventId)
      : undefined;

  const canGoBackOnTab = route.kind === 'tab' && history.length > 0;
  const activeTab: ActiveTab = route.kind === 'tab' ? route.tab : 'events';

  return (
    <div className="min-h-dvh w-full sm:flex sm:justify-center sm:py-4">
      <div className="cream-paper sm:cookie-shell relative flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-clip sm:min-h-[calc(100dvh-2rem)] sm:rounded-[34px]">
        {!ready ? (
          <div className="flex min-h-dvh items-center justify-center text-[13px] text-[#8C7B70]">
            正在打开奶油手账本…
          </div>
        ) : route.kind === 'detail' && activeDetailEvent ? (
          <EventDetailPage
            event={activeDetailEvent}
            onBack={popRoute}
            onEdit={(ev) => openEditEvent(ev)}
            onUpdateEvent={async (updated) => {
              await eventRepo.save(updated);
            }}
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
            onNavigateSubPage={(sub) => pushRoute({ kind: 'settings', subPage: sub })}
            onBack={popRoute}
            onLockJournalNow={(jid) =>
              setUnlockedJournalIds((prev) => {
                const copy = { ...prev };
                delete copy[jid];
                return copy;
              })
            }
          />
        ) : (
          <>
            {activeTab !== 'profile' && isActiveJournalLocked ? (
              <JournalLockOverlay
                book={activeJournal}
                otherBooks={settings.journals.filter((j) => j.id !== activeJournal.id)}
                onUnlocked={(jid) =>
                  setUnlockedJournalIds((prev) => ({ ...prev, [jid]: true }))
                }
                onSwitchJournal={handleSwitchJournal}
              />
            ) : (
              <>
                {activeTab === 'events' && (
                  <EventsPage
                    events={activeEvents}
                    notes={activeNotes}
                    settings={settings}
                    activeJournal={activeJournal}
                    journalEventCounts={journalEventCounts}
                    onBack={canGoBackOnTab ? popRoute : undefined}
                    onSelectEvent={(eventId) =>
                      pushRoute({ kind: 'detail', eventId })
                    }
                    onCreateEvent={() => openNewEventEditor()}
                    onSaveNote={async (note) => {
                      await noteRepo.save({
                        ...note,
                        journalId: resolveJournalId(
                          note.journalId ?? activeJournal.id,
                        ),
                      });
                    }}
                    onDeleteNote={async (noteId) => {
                      await noteRepo.remove(noteId);
                    }}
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
                    focusPlanId={focusPlanId}
                    onConsumeFocusPlanId={() => setFocusPlanId(null)}
                    onBack={canGoBackOnTab ? popRoute : undefined}
                    onSavePlan={async (plan) => {
                      await planRepo.save({
                        ...plan,
                        journalId: resolveJournalId(
                          plan.journalId ?? activeJournal.id,
                        ),
                      });
                    }}
                    onDeletePlan={async (planId) => {
                      await planRepo.remove(planId);
                    }}
                    onSaveLetter={async (letter) => {
                      await letterRepo.save({
                        ...letter,
                        journalId: resolveJournalId(
                          letter.journalId ?? activeJournal.id,
                        ),
                      });
                    }}
                    onDeleteLetter={async (letterId) => {
                      await letterRepo.remove(letterId);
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
                    eventsCount={activeEvents.length}
                    plansCount={activePlans.length}
                    journalEventCounts={journalEventCounts}
                    onSwitchJournal={handleSwitchJournal}
                    onSaveJournalBook={handleSaveJournalBook}
                    onDeleteJournalBook={handleDeleteJournalBook}
                    onOpenAccountSpace={() => pushRoute({ kind: 'account' })}
                    onOpenSettings={() =>
                      pushRoute({ kind: 'settings', subPage: 'root' })
                    }
                  />
                )}
              </>
            )}

            <BottomNav activeTab={activeTab} onChange={selectBottomTab} />
          </>
        )}

        {bannerModalOpen && (
          <BannerAnniversaryModal
            settings={settings}
            onClose={() => setBannerModalOpen(false)}
            onSaveSettings={async (patch) => {
              await settingsRepo.save(patch);
            }}
          />
        )}
      </div>
    </div>
  );
}

export default App;
