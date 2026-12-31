import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BannerAnniversaryModal } from './components/BannerAnniversaryModal';
import { BottomNav } from './components/BottomNav';
import { CalendarPage } from './pages/CalendarPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventEditorPage } from './pages/EventEditorPage';
import { EventsPage } from './pages/EventsPage';
import { PlansPage } from './pages/PlansPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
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

type OverlayRoute =
  | { kind: 'none' }
  | { kind: 'settings' }
  | { kind: 'detail'; eventId: string; returnTab: ActiveTab }
  | {
      kind: 'editor';
      draft: EventDraft;
      isEditing: boolean;
      returnTab: ActiveTab;
      fromPlanTitle?: string;
    };

export function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('events');
  const [overlay, setOverlay] = useState<OverlayRoute>({ kind: 'none' });
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [calendarFocusDate, setCalendarFocusDate] = useState<string | null>(null);
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null);

  const navStateRef = useRef({ activeTab, overlay, bannerModalOpen });
  navStateRef.current = { activeTab, overlay, bannerModalOpen };
  const editorBackHandlerRef = useRef<(() => void) | null>(null);

  // 安卓物理/侧滑返回键原生支持：优先收起弹窗、返回上一页、回到手账首页，最后再退出 App
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      const curr = navStateRef.current;
      if (curr.bannerModalOpen) {
        setBannerModalOpen(false);
        return;
      }
      if (curr.overlay.kind === 'editor') {
        if (editorBackHandlerRef.current) {
          editorBackHandlerRef.current();
          return;
        }
        if (curr.overlay.isEditing && curr.overlay.draft.id) {
          setOverlay({
            kind: 'detail',
            eventId: curr.overlay.draft.id,
            returnTab: curr.overlay.returnTab,
          });
        } else {
          setOverlay({ kind: 'none' });
        }
        return;
      }
      if (curr.overlay.kind === 'settings') {
        setOverlay({ kind: 'none' });
        return;
      }
      if (curr.overlay.kind === 'detail') {
        setActiveTab(curr.overlay.returnTab);
        setOverlay({ kind: 'none' });
        return;
      }
      if (curr.activeTab !== 'events') {
        setActiveTab('events');
        return;
      }
      CapApp.exitApp();
    });
    return () => {
      listenerPromise.then((handle) => handle.remove());
    };
  }, []);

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

  const activeJournal = useMemo(
    () =>
      settings.journals.find((j) => j.id === settings.activeJournalId) ??
      settings.journals[0] ??
      DEFAULT_JOURNAL_BOOK,
    [settings.journals, settings.activeJournalId],
  );

  // 按当前激活的手账本过滤事件与计划（手账、日历、计划全站同步切换）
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
    setOverlay({
      kind: 'editor',
      isEditing: false,
      returnTab: activeTab,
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

  const openEditEvent = (event: JournalEvent, returnTab: ActiveTab) => {
    setOverlay({
      kind: 'editor',
      isEditing: true,
      returnTab,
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
    setOverlay({
      kind: 'editor',
      isEditing: false,
      returnTab: 'events',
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

    setActiveTab('events');
    setOverlay({ kind: 'detail', eventId: toSave.id, returnTab: 'events' });
  };

  const handleDeleteEvent = async (eventId: string) => {
    await eventRepo.remove(eventId);
    if (overlay.kind === 'detail') {
      setActiveTab(overlay.returnTab);
    }
    setOverlay({ kind: 'none' });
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
    overlay.kind === 'detail'
      ? allEvents.find((e) => e.id === overlay.eventId)
      : undefined;

  return (
    <div className="min-h-dvh w-full sm:flex sm:justify-center sm:py-4">
      <div className="cream-paper sm:cookie-shell relative flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-clip sm:min-h-[calc(100dvh-2rem)] sm:rounded-[34px]">
        {!ready ? (
          <div className="flex min-h-dvh items-center justify-center text-[13px] text-[#8C7B70]">
            正在打开奶油手账本…
          </div>
        ) : overlay.kind === 'detail' && activeDetailEvent ? (
          <EventDetailPage
            event={activeDetailEvent}
            onBack={() => {
              setActiveTab(overlay.returnTab);
              setOverlay({ kind: 'none' });
            }}
            onEdit={(ev) => openEditEvent(ev, overlay.returnTab)}
            onUpdateEvent={async (updated) => {
              await eventRepo.save(updated);
            }}
            onDelete={handleDeleteEvent}
            onJumpToCalendar={(dateStr) => {
              setCalendarFocusDate(dateStr);
              setActiveTab('calendar');
              setOverlay({ kind: 'none' });
            }}
            onJumpToPlan={(planId) => {
              setFocusPlanId(planId);
              setActiveTab('plans');
              setOverlay({ kind: 'none' });
            }}
          />
        ) : overlay.kind === 'settings' ? (
          <SettingsPage
            settings={settings}
            onBack={() => setOverlay({ kind: 'none' })}
            onOpenBannerManager={() => setBannerModalOpen(true)}
          />
        ) : overlay.kind === 'editor' ? (
          <EventEditorPage
            initialDraft={overlay.draft}
            isEditing={overlay.isEditing}
            fromPlanTitle={overlay.fromPlanTitle}
            registerBackHandler={(fn) => {
              editorBackHandlerRef.current = fn;
            }}
            onCancel={() => {
              if (overlay.isEditing && overlay.draft.id) {
                setOverlay({
                  kind: 'detail',
                  eventId: overlay.draft.id,
                  returnTab: overlay.returnTab,
                });
              } else {
                setOverlay({ kind: 'none' });
              }
            }}
            onSave={handleSaveEvent}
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
                onSelectEvent={(eventId) =>
                  setOverlay({ kind: 'detail', eventId, returnTab: 'events' })
                }
                onCreateEvent={() => openNewEventEditor()}
                onSaveNote={async (note) => {
                  await noteRepo.save({
                    ...note,
                    journalId: resolveJournalId(note.journalId ?? activeJournal.id),
                  });
                }}
                onDeleteNote={async (noteId) => {
                  await noteRepo.remove(noteId);
                }}
                onOpenBannerManager={() => setBannerModalOpen(true)}
                onSwitchJournal={handleSwitchJournal}
                onSwitchToProfile={() => setActiveTab('profile')}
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
                onOpenEventDetail={(eventId) =>
                  setOverlay({ kind: 'detail', eventId, returnTab: 'calendar' })
                }
                onCreateEventForDate={(dateStr) => openNewEventEditor(dateStr)}
                onSwitchJournal={handleSwitchJournal}
                onSwitchToProfile={() => setActiveTab('profile')}
              />
            )}

            {activeTab === 'plans' && (
              <PlansPage
                plans={activePlans}
                letters={activeLetters}
                activeJournalId={activeJournal.id}
                focusPlanId={focusPlanId}
                onConsumeFocusPlanId={() => setFocusPlanId(null)}
                onSavePlan={async (plan) => {
                  await planRepo.save({
                    ...plan,
                    journalId: resolveJournalId(plan.journalId ?? activeJournal.id),
                  });
                }}
                onDeletePlan={async (planId) => {
                  await planRepo.remove(planId);
                }}
                onSaveLetter={async (letter) => {
                  await letterRepo.save({
                    ...letter,
                    journalId: resolveJournalId(letter.journalId ?? activeJournal.id),
                  });
                }}
                onDeleteLetter={async (letterId) => {
                  await letterRepo.remove(letterId);
                }}
                onConvertPlanToEvent={handleConvertPlanToEvent}
                onOpenConvertedEvent={(eventId) =>
                  setOverlay({ kind: 'detail', eventId, returnTab: 'plans' })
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
                hasDemoItems={hasDemoItems}
                onSwitchJournal={handleSwitchJournal}
                onSaveJournalBook={handleSaveJournalBook}
                onDeleteJournalBook={handleDeleteJournalBook}
                onOpenSettings={() => setOverlay({ kind: 'settings' })}
              />
            )}

            <BottomNav activeTab={activeTab} onChange={setActiveTab} />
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
