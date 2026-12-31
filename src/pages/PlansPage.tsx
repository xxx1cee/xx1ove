import {
  ArrowLeft,
  BookHeart,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AuthorStamp, InteractionPanel } from '../components/CollabWidgets';
import { CookieDatePicker } from '../components/CookieDatePicker';
import {
  CuteTiltCheckIcon,
  CuteWaveUnderline,
  ScrapbookCard,
  WASHI_TRIO,
  WashiTape,
  WavyRule,
} from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { ImeSafeInput, ImeSafeTextarea } from '../components/ImeSafeField';
import { LettersView } from '../components/LettersView';
import { PhotoLightbox } from '../components/PhotoLightbox';
import { StarRating } from '../components/StarRating';
import { createT } from '../i18n';
import { cleanupOrphanMedia, createId } from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type {
  AppLanguage,
  ExpectationStatus,
  LoveLetter,
  LovePlan,
  PlanChecklistItem,
} from '../types/models';
import { formatDateRange, getTodayStr, normalizeDateRange } from '../utils/dateUtils';
import { EXPECTATION_LABELS, getPlanStats } from '../utils/planToEvent';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';

type PlansSubMode = 'plans' | 'letters';

interface PlansPageProps {
  plans: LovePlan[];
  letters: LoveLetter[];
  activeJournalId: string;
  currentUserId: string;
  partnerNickname?: string;
  language?: AppLanguage;
  focusPlanId?: string | null;
  onConsumeFocusPlanId?: () => void;
  focusLetterId?: string | null;
  onConsumeFocusLetterId?: () => void;
  onSavePlan: (plan: LovePlan) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onTogglePlanLike: (plan: LovePlan) => Promise<void>;
  onAddPlanComment: (plan: LovePlan, text: string) => Promise<void>;
  onDeletePlanComment: (plan: LovePlan, commentId: string) => Promise<void>;
  onSaveLetter: (letter: LoveLetter) => Promise<void>;
  onDeleteLetter: (letterId: string) => Promise<void>;
  onConvertPlanToEvent: (plan: LovePlan) => void;
  onOpenConvertedEvent: (eventId: string) => void;
  onBack?: () => void;
}

const EXPECTATION_OPTIONS: Array<{
  value: ExpectationStatus;
  label: string;
  activeCls: string;
}> = [
  {
    value: 'exceeded',
    label: EXPECTATION_LABELS.exceeded,
    activeCls:
      'border-[#DFBE68] bg-[#FFE89E] text-[#5B4117] font-extrabold shadow-[0_1.5px_0_#E6CE82]',
  },
  {
    value: 'met',
    label: EXPECTATION_LABELS.met,
    activeCls:
      'border-[#E7B5AC] bg-[#FDE6E0] text-[#8E3F35] font-extrabold shadow-[0_1.5px_0_#F2C5BC]',
  },
  {
    value: 'regret',
    label: EXPECTATION_LABELS.regret,
    activeCls:
      'border-[#9DC6E6] bg-[#E2F1FC] text-[#2D5575] font-extrabold shadow-[0_1.5px_0_#BDDDF5]',
  },
];

const MEMO_HEADER_TINTS_LIGHT = ['#FFF6E4', '#FFF1EE', '#EEF6FD'];
const MEMO_HEADER_TINTS_DARK = ['#352C23', '#382624', '#222D38'];

export function PlansPage({
  plans,
  letters,
  activeJournalId,
  currentUserId,
  partnerNickname,
  language,
  focusPlanId,
  onConsumeFocusPlanId,
  focusLetterId,
  onConsumeFocusLetterId,
  onSavePlan,
  onDeletePlan,
  onTogglePlanLike,
  onAddPlanComment,
  onDeletePlanComment,
  onSaveLetter,
  onDeleteLetter,
  onConvertPlanToEvent,
  onOpenConvertedEvent,
  onBack,
}: PlansPageProps) {
  const [subMode, setSubMode] = useState<PlansSubMode>('plans');
  const [letterEditorOpen, setLetterEditorOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'planning' | 'completed'>('all');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [lightboxMediaId, setLightboxMediaId] = useState<string | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [pendingDeletePlan, setPendingDeletePlan] = useState<LovePlan | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<{
    plan: LovePlan;
    item: PlanChecklistItem;
  } | null>(null);
  const [pendingDeleteItemPhoto, setPendingDeleteItemPhoto] = useState<{
    plan: LovePlan;
    item: PlanChecklistItem;
  } | null>(null);
  const [editingPlan, setEditingPlan] = useState<LovePlan | null>(null);
  const [editPlanTitle, setEditPlanTitle] = useState('');
  const [editPlanStartDate, setEditPlanStartDate] = useState(getTodayStr());
  const [editPlanEndDate, setEditPlanEndDate] = useState(getTodayStr());
  const [editPlanLocation, setEditPlanLocation] = useState('');
  const [editPlanDesc, setEditPlanDesc] = useState('');
  const [confirmUnsavedEditPlan, setConfirmUnsavedEditPlan] = useState(false);

  const isDark = useIsDarkTheme();
  const t = createT(language);
  const memoHeaderTints = isDark ? MEMO_HEADER_TINTS_DARK : MEMO_HEADER_TINTS_LIGHT;

  const planRefs = useRef<Record<string, HTMLElement | null>>({});

  const todayStr = getTodayStr();
  const [newTitle, setNewTitle] = useState('');
  const [newStartDate, setNewStartDate] = useState(todayStr);
  const [newEndDate, setNewEndDate] = useState(todayStr);
  const [newLocation, setNewLocation] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDraftItemText, setNewDraftItemText] = useState('');
  const [newDraftItems, setNewDraftItems] = useState<string[]>([]);
  const [inlineItemInputs, setInlineItemInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!focusPlanId) return;
    setSubMode('plans');
    setFilter('all');
    setExpandedPlanId(focusPlanId);
    window.setTimeout(() => {
      planRefs.current[focusPlanId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
    onConsumeFocusPlanId?.();
  }, [focusPlanId, onConsumeFocusPlanId]);

  useEffect(() => {
    if (!focusLetterId) return;
    setSubMode('letters');
    onConsumeFocusLetterId?.();
  }, [focusLetterId, onConsumeFocusLetterId]);

  const visiblePlans = useMemo(() => {
    if (filter === 'all') return plans;
    return plans.filter((p) => p.status === filter);
  }, [plans, filter]);

  const handleAddDraftItem = () => {
    const t = newDraftItemText.trim();
    if (!t) return;
    setNewDraftItems((prev) => [...prev, t]);
    setNewDraftItemText('');
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;

    const finalItems = [...newDraftItems];
    if (newDraftItemText.trim()) {
      finalItems.push(newDraftItemText.trim());
    }

    const { startDate, endDate } = normalizeDateRange(newStartDate, newEndDate);
    const now = Date.now();
    const plan: LovePlan = {
      id: createId('plan'),
      journalId: activeJournalId,
      title: cleanTitle,
      targetStartDate: startDate,
      targetEndDate: endDate,
      location: newLocation.trim() || undefined,
      description: newDescription.trim() || undefined,
      status: 'planning',
      items: finalItems.map((text) => ({
        id: createId('pi'),
        text,
        done: false,
        rating: 0,
      })),
      overallFeedback: '',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    await onSavePlan(plan);
    setNewTitle('');
    setNewLocation('');
    setNewDescription('');
    setNewDraftItems([]);
    setNewDraftItemText('');
    setShowCreateForm(false);
    setExpandedPlanId(plan.id);
  };

  const updatePlanItem = async (
    plan: LovePlan,
    itemId: string,
    patch: Partial<PlanChecklistItem>,
  ) => {
    const nextPlan: LovePlan = {
      ...plan,
      items: plan.items.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      ),
      updatedAt: Date.now(),
    };
    await onSavePlan(nextPlan);
  };

  const handleUploadItemPhoto = async (
    plan: LovePlan,
    itemId: string,
    file: File | undefined,
  ) => {
    if (!file || (file.type && !file.type.startsWith('image/'))) return;
    const oldPhotoId = plan.items.find((i) => i.id === itemId)?.photoMediaId;
    setUploadingItemId(itemId);
    try {
      const asset = await saveImageBlob(file);
      await updatePlanItem(plan, itemId, { photoMediaId: asset.id });
      if (oldPhotoId && oldPhotoId !== asset.id) {
        await cleanupOrphanMedia([oldPhotoId]);
      }
    } finally {
      setUploadingItemId(null);
    }
  };

  const openEditPlanModal = (plan: LovePlan) => {
    setEditingPlan(plan);
    setEditPlanTitle(plan.title);
    setEditPlanStartDate(plan.targetStartDate);
    setEditPlanEndDate(plan.targetEndDate);
    setEditPlanLocation(plan.location ?? '');
    setEditPlanDesc(plan.description ?? '');
    setConfirmUnsavedEditPlan(false);
  };

  const isEditPlanDirty = Boolean(
    editingPlan &&
      (editPlanTitle.trim() !== editingPlan.title.trim() ||
        editPlanStartDate !== editingPlan.targetStartDate ||
        editPlanEndDate !== editingPlan.targetEndDate ||
        editPlanLocation.trim() !== (editingPlan.location ?? '').trim() ||
        editPlanDesc.trim() !== (editingPlan.description ?? '').trim()),
  );

  const requestCloseEditPlan = () => {
    if (isEditPlanDirty) {
      setConfirmUnsavedEditPlan(true);
      return;
    }
    setEditingPlan(null);
  };

  const saveEditPlanChanges = async () => {
    if (!editingPlan) return;
    const cleanTitle = editPlanTitle.trim();
    if (!cleanTitle) return;
    const { startDate, endDate } = normalizeDateRange(
      editPlanStartDate,
      editPlanEndDate,
    );
    await onSavePlan({
      ...editingPlan,
      title: cleanTitle,
      targetStartDate: startDate,
      targetEndDate: endDate,
      location: editPlanLocation.trim() || undefined,
      description: editPlanDesc.trim() || undefined,
      updatedAt: Date.now(),
    });
    setConfirmUnsavedEditPlan(false);
    setEditingPlan(null);
  };

  const handleSaveEditPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEditPlanChanges();
  };

  const removePlanItem = async (plan: LovePlan, itemId: string) => {
    const target = plan.items.find((i) => i.id === itemId);
    await onSavePlan({
      ...plan,
      items: plan.items.filter((i) => i.id !== itemId),
      updatedAt: Date.now(),
    });
    if (target?.photoMediaId) {
      await cleanupOrphanMedia([target.photoMediaId]);
    }
  };

  const addInlineItem = async (plan: LovePlan) => {
    const text = (inlineItemInputs[plan.id] ?? '').trim();
    if (!text) return;
    await onSavePlan({
      ...plan,
      items: [
        ...plan.items,
        { id: createId('pi'), text, done: false, rating: 0 },
      ],
      updatedAt: Date.now(),
    });
    setInlineItemInputs((prev) => ({ ...prev, [plan.id]: '' }));
  };

  return (
    <div className="min-h-dvh pb-28">
      {/* 顶部标题 + 倾斜大数字统计 + 约定计划 / 时光信箱 双子页切页 */}
      <header
        className={`px-4 pb-3 pt-safe ${
          onBack
            ? 'sticky top-0 z-20 border-b-[1.5px] border-[#DFCAB4] bg-[#FCF5E8]/96 backdrop-blur-md'
            : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="返回上一页"
                className="cookie-btn-sm flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2.6} />
              </button>
            )}
            <div className="flex items-baseline gap-2.5">
              <div>
                <h1 className="text-[19px] font-black tracking-tight text-[#4B362A]">
                  {subMode === 'plans' ? t('planTitle') : t('letterTitle')}
                </h1>
                <CuteWaveUnderline
                  color={subMode === 'plans' ? '#FFD86B' : '#FF9A8B'}
                  className="mt-0.5 h-[6px] w-16"
                />
              </div>

              <div className="flex items-baseline gap-1 text-[12.5px] font-extrabold text-[#6E5647]">
                <span>共</span>
                <span
                  className={`${
                    subMode === 'plans' ? 'journal-tilt-num-butter' : 'journal-tilt-num'
                  } text-[22px]`}
                >
                {subMode === 'plans' ? plans.length : letters.length}
              </span>
              <span>{subMode === 'plans' ? '份计划' : '封信'}</span>
            </div>
          </div>
          </div>

          {subMode === 'plans' ? (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="cookie-btn-sm inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-[#FFA495] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
            >
              {showCreateForm ? (
                <X className="h-4 w-4" strokeWidth={2.6} />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2.6} />
              )}
              <span>{showCreateForm ? '收起' : '新计划'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLetterEditorOpen(true)}
              className="cookie-btn-sm inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-[#FFA495] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              <span>写一封信</span>
            </button>
          )}
        </div>

        {/* 约定计划 | 时光信箱 双子页切页胶囊 */}
        <div className="mt-3 inline-grid w-full grid-cols-2 gap-1 rounded-[16px] border-[1.6px] border-[#DFCAB4] bg-[#FAF2E5] p-1">
          {(
            [
              ['plans', '约定计划'],
              ['letters', '时光信箱'],
            ] as const
          ).map(([key, label]) => {
            const active = subMode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSubMode(key)}
                className={`cursor-pointer rounded-[12px] py-1.5 text-[12.5px] font-extrabold transition ${
                  active
                    ? 'border-[1.5px] border-[#5A4032] bg-[#FFFDF9] text-[#4B362A] shadow-[0_2px_0_#5A4032]'
                    : 'border-[1.5px] border-transparent text-[#856B5B] hover:text-[#4B362A]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {subMode === 'plans' && (
          <div className="mt-2.5 flex items-center gap-2">
            {(
              [
                ['all', '全部'],
                ['planning', '计划中'],
                ['completed', '已复盘'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`cookie-btn-sm rounded-[13px] px-3.5 py-1.5 text-[12px] font-extrabold ${
                  filter === key
                    ? 'bg-[#FFE38D] text-[#4B362A]'
                    : 'bg-[#FFFDF9] text-[#6B5345]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="space-y-5 px-4 pt-1">
        {subMode === 'letters' ? (
          <LettersView
            letters={letters}
            activeJournalId={activeJournalId}
            currentUserId={currentUserId}
            partnerNickname={partnerNickname}
            editorOpen={letterEditorOpen}
            onCloseEditor={() => setLetterEditorOpen(false)}
            onOpenNewEditor={() => setLetterEditorOpen(true)}
            onSaveLetter={onSaveLetter}
            onDeleteLetter={onDeleteLetter}
          />
        ) : (
          <>
        {/* 新建计划便签表单 */}
        {showCreateForm && (
          <ScrapbookCard
            variant="stitch"
            tape="butter"
            tapeSize="sm"
            tapePosition="top-right"
            className="animate-fade-up"
            innerClassName="p-4"
          >
            <form onSubmit={handleCreatePlan} className="space-y-3">
              <h2 className="text-[15px] font-extrabold text-[#4B362A]">
                制定一份新计划
              </h2>

              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="想去哪玩或做什么？"
                className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-bold"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                    开始日期
                  </label>
                  <CookieDatePicker
                    value={newStartDate}
                    ariaLabel="选择计划开始日期"
                    onChange={(val) => {
                      setNewStartDate(val);
                      if (newEndDate < val) setNewEndDate(val);
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                    结束日期
                  </label>
                  <CookieDatePicker
                    value={newEndDate}
                    minDate={newStartDate}
                    ariaLabel="选择计划结束日期"
                    onChange={setNewEndDate}
                  />
                </div>
              </div>

              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="地点"
                className="cookie-input w-full rounded-[14px] px-3.5 py-2 text-[13px] font-bold"
              />

              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="计划备忘"
                className="cookie-input w-full resize-none rounded-[14px] px-3.5 py-2 text-[13px]"
              />

              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-[#6B5345]">
                  计划清单
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDraftItemText}
                    onChange={(e) => setNewDraftItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDraftItem();
                      }
                    }}
                    placeholder="加一件想去做的事..."
                    className="cookie-input flex-1 rounded-[13px] px-3 py-2 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftItem}
                    className="cookie-btn-sm rounded-[13px] bg-[#FFE38D] px-3.5 text-[12.5px] font-extrabold text-[#4B362A]"
                  >
                    添加
                  </button>
                </div>
                {newDraftItems.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {newDraftItems.map((txt, idx) => (
                      <li
                        key={`${txt}-${idx}`}
                        className="flex items-center justify-between rounded-xl border border-[#DFCAB4] bg-[#FFF9EC] px-3 py-1.5 text-[12.5px] font-medium text-[#4B362A]"
                      >
                        <span>• {txt}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setNewDraftItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#937B6C] hover:text-[#E26255]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="cookie-btn-soft rounded-full bg-[#FFFDF9] px-4 py-1.5 text-[12.5px] font-bold text-[#6B5345]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-5 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                  <span>保存</span>
                </button>
              </div>
            </form>
          </ScrapbookCard>
        )}

        {/* 奶油活页便签风格计划卡片（与事件卡片统一奶油手账质感，又保有独立便签形态） */}
        {visiblePlans.length === 0 ? (
          <ScrapbookCard
            variant="scallop"
            tape="sky"
            tapeSize="md"
            className="mt-6"
            innerClassName="px-6 py-12 text-center"
          >
            <p className="text-[14.5px] font-extrabold text-[#4B362A]">
              还没有计划哦
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="cookie-btn mt-4 inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-4 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
              <span>新建计划</span>
            </button>
          </ScrapbookCard>
        ) : (
          visiblePlans.map((plan, idx) => {
            const stats = getPlanStats(plan);
            const progressPct =
              stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
            const isExpanded = expandedPlanId === plan.id;
            const itemPhotoIds = plan.items
              .map((i) => i.photoMediaId)
              .filter((id): id is string => Boolean(id));
            const tapeVariant = WASHI_TRIO[idx % WASHI_TRIO.length];
            const headerTint = memoHeaderTints[idx % memoHeaderTints.length];

            return (
              <div key={plan.id} className="relative pt-1">
                <WashiTape
                  variant={tapeVariant}
                  size="sm"
                  position="top-left"
                />

                <article
                  ref={(el) => {
                    planRefs.current[plan.id] = el;
                  }}
                  className={`relative scroll-mt-4 overflow-hidden rounded-[22px] border-[1.8px] bg-[#FFFDF9] transition-all ${
                    isExpanded
                      ? 'border-[#BA9B7C] shadow-[0_5px_0_#E2CEB7,0_12px_24px_rgba(105,76,52,0.09)]'
                      : 'border-[#CDB49A] shadow-[0_4px_0_#E8D7C4,0_8px_16px_rgba(105,76,52,0.06)] hover:-translate-y-0.5'
                  }`}
                >
                  {/* 顶部手账活页装订圆孔点缀 + 柔和底色头栏（点开即展开详情） */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setExpandedPlanId((curr) => (curr === plan.id ? null : plan.id))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedPlanId((curr) => (curr === plan.id ? null : plan.id));
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {/* 奶油活页便签顶部色区 */}
                    <div
                      style={{ backgroundColor: headerTint }}
                      className="border-b-[1.5px] border-dashed border-[#E2CEB7] px-4 pb-3 pt-4"
                    >
                      {/* 微型活页装订小圆点（右上） */}
                      <div className="mb-1.5 flex items-center justify-end gap-1.5 opacity-60">
                        <span className="h-1.5 w-1.5 rounded-full border border-[#C6A98D] bg-[#FCF5E8]" />
                        <span className="h-1.5 w-1.5 rounded-full border border-[#C6A98D] bg-[#FCF5E8]" />
                        <span className="h-1.5 w-1.5 rounded-full border border-[#C6A98D] bg-[#FCF5E8]" />
                      </div>

                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="truncate text-[16px] font-black text-[#4B362A]">
                              {plan.title}
                            </h2>
                            {plan.status === 'completed' ? (
                              <span className="inline-flex shrink-0 items-center gap-1">
                                <span className="rounded-full border-[1.3px] border-[#95C99C] bg-[#DFF3E2] px-2 py-0.5 text-[10px] font-extrabold text-[#2F6638]">
                                  已复盘
                                </span>
                                <CuteTiltCheckIcon className="h-[15px] w-[15px]" />
                              </span>
                            ) : (
                              <span className="shrink-0 rounded-full border-[1.3px] border-[#E9B5AC] bg-[#FDECE8] px-2 py-0.5 text-[10px] font-extrabold text-[#A9493E]">
                                计划中
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] font-bold text-[#755B4C]">
                            <span className="rounded-[9px] border-[1.3px] border-[#E0C173] bg-[#FFF4C9] px-2 py-0.5 font-journal-num text-[#6A4C1B]">
                              {formatDateRange(plan.targetStartDate, plan.targetEndDate)}
                            </span>
                            {plan.location && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E5D3BE] bg-[#FFFDF9]/90 px-2 py-0.5 text-[11px]">
                                <MapPin className="h-3 w-3 text-[#E26255]" />
                                <span>{plan.location}</span>
                              </span>
                            )}
                            {stats.avgRating > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E4C77B] bg-[#FFFDF9]/90 px-2 py-0.5 text-[#7A541A]">
                                <Star
                                  className="h-3 w-3 fill-[#FFD96B] text-[#6E4D1B]"
                                  strokeWidth={2}
                                />
                                <span>{stats.avgRating}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {!isExpanded && itemPhotoIds.length > 0 && (
                            <div className="h-11 w-11 overflow-hidden rounded-[12px] border-[1.6px] border-[#C9AE93] bg-[#FFFDF9] p-0.5 shadow-[0_2px_0_#E6D3BE]">
                              <div className="h-full w-full overflow-hidden rounded-[9px]">
                                <EventMediaImage
                                  mediaId={itemPhotoIds[0]}
                                  variant="thumb"
                                  alt="打卡小图"
                                  compactFallback
                                />
                              </div>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditPlanModal(plan);
                            }}
                            aria-label={`编辑计划「${plan.title}」`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[1.4px] border-[#E0CEB9] bg-[#FFFDF9]/90 text-[#7A6152] transition hover:border-[#5A4032] hover:bg-[#FFE38D] hover:text-[#4B362A]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDeletePlan(plan);
                            }}
                            aria-label={`删除计划「${plan.title}」`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[1.4px] border-[#E0CEB9] bg-[#FFFDF9]/90 text-[#9B8577] transition hover:border-[#E26255] hover:bg-[#FDECE8] hover:text-[#E26255]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] transition-transform duration-200 ${
                              isExpanded
                                ? 'rotate-180 border-[#5A4032] bg-[#FFE38D] text-[#33231A]'
                                : 'border-[#C9AE93] bg-[#FFFDF9] text-[#5A4032]'
                            }`}
                          >
                            <ChevronDown className="h-4 w-4" strokeWidth={2.5} />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 下半部简介与柔和奶油糖果进度条 */}
                    <div className="px-4 py-3">
                      {!isExpanded && plan.description && (
                        <p className="mb-2.5 line-clamp-1 text-[12.5px] text-[#7D6658]">
                          {plan.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2.5">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full border-[1.4px] border-[#D7C0A8] bg-[#F7EEE0]">
                          <div
                            className="candy-progress-fill h-full rounded-full transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <span className="shrink-0 font-journal-num text-[11px] font-extrabold text-[#8A6D5B]">
                          {stats.done}/{stats.total} 项
                        </span>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <AuthorStamp
                          compact
                          createdBy={plan.createdBy}
                          updatedBy={plan.updatedBy}
                          createdAt={plan.createdAt}
                          updatedAt={plan.updatedAt}
                          currentUserId={currentUserId}
                          partnerNickname={partnerNickname}
                        />
                        {((plan.likes?.length ?? 0) > 0 || (plan.comments?.length ?? 0) > 0) && (
                          <span className="shrink-0 font-journal-num text-[10.5px] font-extrabold text-[#8A7060]">
                            {(plan.likes?.length ?? 0) > 0 ? `♥ ${plan.likes?.length}` : ''}
                            {(plan.likes?.length ?? 0) > 0 && (plan.comments?.length ?? 0) > 0 ? ' · ' : ''}
                            {(plan.comments?.length ?? 0) > 0 ? `评 ${plan.comments?.length}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 原地展开的完整清单、评星与贴小图区 */}
                  {isExpanded && (
                    <div className="animate-fade-up border-t-[1.5px] border-dashed border-[#E4D4C0] bg-[#FCF8F1]/80 px-4 pb-4 pt-3.5">
                      <div className="mb-3">
                        <ImeSafeTextarea
                          rows={2}
                          value={plan.description ?? ''}
                          onCommit={(desc) =>
                            onSavePlan({
                              ...plan,
                              description: desc,
                              updatedAt: Date.now(),
                            })
                          }
                          placeholder="写点什么吧"
                          className="w-full resize-none rounded-[13px] border-[1.5px] border-dashed border-[#DFCAB4] bg-[#FFFDF9] px-3 py-1.5 text-[12.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878]"
                        />
                      </div>

                      <div className="mb-2.5 flex items-center gap-2">
                        <span className="text-[12.5px] font-extrabold text-[#5A4032]">
                          计划清单
                        </span>
                        <WavyRule color="#E2D0BC" className="h-[8px] flex-1" />
                      </div>

                      <div className="space-y-2.5">
                        {plan.items.map((item) => (
                          <div
                            key={item.id}
                            className={`rounded-[16px] border-[1.6px] border-[#DEC9B3] p-3 shadow-[0_2px_0_#EFE1D0] transition ${
                              item.done ? 'bg-[#FFFDF9]' : 'bg-[#FFFBF2]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updatePlanItem(plan, item.id, { done: !item.done })
                                    }
                                    aria-label={item.done ? '取消完成' : '勾选完成'}
                                    className="mt-0.5 shrink-0 transition active:scale-90"
                                  >
                                    {item.done ? (
                                      <CheckCircle2
                                        className="h-5 w-5 fill-[#FFE38D] text-[#5A4032]"
                                        strokeWidth={2.2}
                                      />
                                    ) : (
                                      <Circle
                                        className="h-5 w-5 text-[#B49E8B]"
                                        strokeWidth={2}
                                      />
                                    )}
                                  </button>

                                  <ImeSafeInput
                                    value={item.text}
                                    onCommit={(nextText) => {
                                      const trimmed = nextText.trim();
                                      if (trimmed && trimmed !== item.text) {
                                        updatePlanItem(plan, item.id, { text: trimmed });
                                      }
                                    }}
                                    aria-label="编辑计划项内容"
                                    className={`min-w-0 flex-1 rounded-lg bg-transparent px-1 py-0.5 text-[13.5px] font-bold leading-snug outline-none transition focus:bg-[#FFF9EC] focus:ring-1 focus:ring-[#D4B89B] ${
                                      item.done
                                        ? 'text-[#877061] line-through decoration-[#C9B5A2] decoration-2'
                                        : 'text-[#4B362A]'
                                    }`}
                                  />

                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteItem({ plan, item })}
                                    aria-label="删除这项"
                                    className="shrink-0 p-0.5 text-[#B4A090] hover:text-[#E26255]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pl-6">
                                  <StarRating
                                    value={item.rating}
                                    onChange={(rating) =>
                                      updatePlanItem(plan, item.id, { rating })
                                    }
                                  />

                                  <div className="flex items-center gap-1">
                                    {EXPECTATION_OPTIONS.map((opt) => {
                                      const active = item.expectation === opt.value;
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          onClick={() =>
                                            updatePlanItem(plan, item.id, {
                                              expectation: active ? undefined : opt.value,
                                            })
                                          }
                                          className={`rounded-full border-[1.4px] px-2 py-0.5 text-[10px] transition active:scale-95 ${
                                            active
                                              ? opt.activeCls
                                              : 'border-[#E2D1BE] bg-[#FFFDF9] font-bold text-[#8A7364]'
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>

                              {/* 完成项右侧小图片贴纸（支持看图、换图与确认删图） */}
                              {item.done && (
                                <div className="shrink-0">
                                  {item.photoMediaId ? (
                                    <div className="flex flex-col items-center gap-1">
                                      <div className="relative h-[58px] w-[58px] rounded-[13px] border-[1.6px] border-[#C9AE93] bg-[#FFFDF9] p-0.5 shadow-[0_2px_0_#E6D3BE]">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setLightboxMediaId(item.photoMediaId!)
                                          }
                                          className="h-full w-full cursor-pointer overflow-hidden rounded-[9px]"
                                          aria-label="查看小图"
                                        >
                                          <EventMediaImage
                                            mediaId={item.photoMediaId}
                                            variant="thumb"
                                            alt={item.text}
                                            compactFallback
                                          />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPendingDeleteItemPhoto({ plan, item })
                                          }
                                          aria-label="删除小图片"
                                          className="absolute -right-1 -top-1 flex h-4.5 w-4.5 cursor-pointer items-center justify-center rounded-full border border-[#E7B5AC] bg-[#FDECE8] text-[#C84A3E]"
                                        >
                                          <X className="h-2.5 w-2.5" />
                                        </button>
                                      </div>
                                      <label className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#DFCAB4] bg-[#FFFDF9] px-1.5 py-0.2 text-[9.5px] font-extrabold text-[#7A6152] hover:bg-[#FFE38D]">
                                        <RefreshCw className={`h-2.5 w-2.5 ${uploadingItemId === item.id ? 'animate-spin' : ''}`} />
                                        <span>{uploadingItemId === item.id ? '换中' : '换图'}</span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(e) => {
                                            handleUploadItemPhoto(
                                              plan,
                                              item.id,
                                              e.target.files?.[0],
                                            );
                                            e.target.value = '';
                                          }}
                                        />
                                      </label>
                                    </div>
                                  ) : (
                                    <label
                                      aria-label="添加小图片"
                                      className="flex h-[58px] w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[13px] border-[1.6px] border-dashed border-[#D3BCA5] bg-[#FAF4E8] text-[#8A7060] transition hover:border-[#B89878] hover:bg-[#FFF7D6]"
                                    >
                                      <Camera className="h-4 w-4 text-[#E26255]" />
                                      <span className="text-[9.5px] font-extrabold">
                                        {uploadingItemId === item.id ? '保存中' : '加小图'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                          handleUploadItemPhoto(
                                            plan,
                                            item.id,
                                            e.target.files?.[0],
                                          );
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              )}
                            </div>

                            {(item.done || item.rating > 0 || item.note) && (
                              <div className="mt-2 pl-6">
                                <ImeSafeInput
                                  value={item.note ?? ''}
                                  onCommit={(nextNote) =>
                                    updatePlanItem(plan, item.id, { note: nextNote })
                                  }
                                  placeholder="写点什么吧"
                                  className="w-full rounded-[11px] border-[1.4px] border-dashed border-[#E2CEB7] bg-[#FAF4E8]/85 px-2.5 py-1.5 text-[12px] font-medium text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878] focus:bg-[#FFFDF9]"
                                />
                              </div>
                            )}
                          </div>
                        ))}

                        <div className="flex items-center gap-2 pt-0.5">
                          <input
                            type="text"
                            value={inlineItemInputs[plan.id] ?? ''}
                            onChange={(e) =>
                              setInlineItemInputs((prev) => ({
                                ...prev,
                                [plan.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addInlineItem(plan);
                              }
                            }}
                            placeholder="+ 再加一项..."
                            className="flex-1 rounded-[13px] border-[1.6px] border-dashed border-[#D3BCA5] bg-[#FFFDF9] px-3 py-2 text-[12.5px] font-medium text-[#4B362A] outline-none focus:border-[#B89878]"
                          />
                          <button
                            type="button"
                            onClick={() => addInlineItem(plan)}
                            className="cookie-btn-sm rounded-[13px] bg-[#FFE38D] px-3.5 py-2 text-[12px] font-extrabold text-[#4B362A]"
                          >
                            添加
                          </button>
                        </div>
                      </div>

                      <div className="mt-3">
                        <ImeSafeTextarea
                          rows={2}
                          value={plan.overallFeedback}
                          onCommit={(nextFeedback) =>
                            onSavePlan({
                              ...plan,
                              overallFeedback: nextFeedback,
                              updatedAt: Date.now(),
                            })
                          }
                          placeholder="总体反馈..."
                          className="w-full resize-none rounded-[14px] border-[1.5px] border-dashed border-[#DFCAB4] bg-[#FFFDF9] px-3 py-2 text-[12.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878]"
                        />
                      </div>

                      <div className="mt-3 flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onSavePlan({
                              ...plan,
                              status: plan.status === 'planning' ? 'completed' : 'planning',
                              updatedAt: Date.now(),
                            })
                          }
                          className="cookie-btn-soft min-h-[42px] rounded-[15px] bg-[#FFFDF9] px-3.5 py-2 text-[12px] font-extrabold text-[#6B5345]"
                        >
                          {plan.status === 'planning' ? '标记已完成' : '恢复计划中'}
                        </button>

                        {plan.convertedEventId ? (
                          <button
                            type="button"
                            onClick={() => onOpenConvertedEvent(plan.convertedEventId!)}
                            className="cookie-btn flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[15px] bg-[#FFECC7] py-2 text-[13px] font-extrabold text-[#4B362A]"
                          >
                            <BookHeart className="h-4 w-4 text-[#E26255]" strokeWidth={2.3} />
                            <span>查看对应事件手账</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onConvertPlanToEvent(plan)}
                            className="cookie-btn flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[15px] bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
                          >
                            <BookHeart className="h-4 w-4" strokeWidth={2.4} />
                            <span>一键转为事件手账</span>
                          </button>
                        )}
                      </div>

                      <div className="mt-3 border-t border-dashed border-[#E4D4C0] pt-3">
                        <InteractionPanel
                          compact
                          likes={plan.likes}
                          comments={plan.comments}
                          currentUserId={currentUserId}
                          partnerNickname={partnerNickname}
                          onToggleLike={() => onTogglePlanLike(plan)}
                          onAddComment={(text) => onAddPlanComment(plan, text)}
                          onDeleteComment={(cid) => onDeletePlanComment(plan, cid)}
                        />
                      </div>
                    </div>
                  )}
                </article>
              </div>
            );
          })
        )}
          </>
        )}
      </main>

      {/* 编辑计划基础信息弹层 */}
      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/48 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={requestCloseEditPlan}
          role="dialog"
          aria-modal="true"
          aria-label="编辑计划信息"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up max-h-[88dvh] w-full max-w-[420px] overflow-y-auto rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[16px] font-black text-[#4B362A]">
                编辑计划信息
              </h3>
              <button
                type="button"
                onClick={requestCloseEditPlan}
                aria-label="关闭编辑"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF1E4] text-[#4B362A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditPlan} className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#6B5345]">
                  计划标题
                </label>
                <input
                  type="text"
                  value={editPlanTitle}
                  onChange={(e) => setEditPlanTitle(e.target.value)}
                  className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[14px] font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                    开始日期
                  </label>
                  <CookieDatePicker
                    value={editPlanStartDate}
                    ariaLabel="选择计划开始日期"
                    onChange={(val) => {
                      setEditPlanStartDate(val);
                      if (editPlanEndDate < val) setEditPlanEndDate(val);
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                    结束日期
                  </label>
                  <CookieDatePicker
                    value={editPlanEndDate}
                    minDate={editPlanStartDate}
                    ariaLabel="选择计划结束日期"
                    onChange={setEditPlanEndDate}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                  地点
                </label>
                <input
                  type="text"
                  value={editPlanLocation}
                  onChange={(e) => setEditPlanLocation(e.target.value)}
                  placeholder="如：莫干山民宿"
                  className="cookie-input w-full rounded-[14px] px-3.5 py-2 text-[13px] font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#7D6658]">
                  计划备忘
                </label>
                <textarea
                  rows={3}
                  value={editPlanDesc}
                  onChange={(e) => setEditPlanDesc(e.target.value)}
                  placeholder="写点什么吧"
                  className="cookie-input w-full resize-none rounded-[14px] px-3.5 py-2 text-[13px]"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={requestCloseEditPlan}
                  className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2.5 text-[13px] font-extrabold text-[#6B5345]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={!editPlanTitle.trim()}
                  className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-55"
                >
                  保存修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 编辑计划未保存离开确认弹窗 */}
      {confirmUnsavedEditPlan && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmUnsavedEditPlan(false)}
          role="dialog"
          aria-modal="true"
          aria-label="编辑尚未保存"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              编辑内容尚未保存
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              离开前要先保存这次修改吗？
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={!editPlanTitle.trim()}
                onClick={() => void saveEditPlanChanges()}
                className="cookie-btn-sm w-full rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-55"
              >
                保存并返回
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmUnsavedEditPlan(false);
                  setEditingPlan(null);
                }}
                className="cookie-btn-soft w-full rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                不保存直接离开
              </button>
              <button
                type="button"
                onClick={() => setConfirmUnsavedEditPlan(false)}
                className="w-full cursor-pointer py-1.5 text-[12px] font-bold text-[#8A7060] hover:text-[#4B362A]"
              >
                继续编辑
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除单条计划清单项确认弹窗 */}
      {pendingDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除计划项"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              确定删除这项计划内容吗？
            </h3>
            <p className="mt-1.5 line-clamp-2 text-[12.5px] font-medium text-[#7D6658]">
              「{pendingDeleteItem.item.text}」
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteItem(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { plan, item } = pendingDeleteItem;
                  setPendingDeleteItem(null);
                  await removePlanItem(plan, item.id);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除计划项打卡小图确认弹窗 */}
      {pendingDeleteItemPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteItemPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除打卡小图"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              确定删除这张打卡小图吗？
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              只会移除图片，这条计划的文字与评分会保留。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteItemPhoto(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { plan, item } = pendingDeleteItemPhoto;
                  const oldId = item.photoMediaId;
                  setPendingDeleteItemPhoto(null);
                  await updatePlanItem(plan, item.id, { photoMediaId: undefined });
                  if (oldId) await cleanupOrphanMedia([oldId]);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除计划确认弹窗 */}
      {pendingDeletePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeletePlan(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除计划"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定删除这份计划吗？
            </h3>
            <p className="mt-1.5 text-[13px] font-medium text-[#7D6658]">
              「{pendingDeletePlan.title}」删除后无法恢复。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeletePlan(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeletePlan.id;
                  setPendingDeletePlan(null);
                  if (expandedPlanId === id) setExpandedPlanId(null);
                  await onDeletePlan(id);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxMediaId && (
        <PhotoLightbox
          mediaIds={[lightboxMediaId]}
          currentIndex={0}
          onIndexChange={() => {}}
          onClose={() => setLightboxMediaId(null)}
        />
      )}
    </div>
  );
}
