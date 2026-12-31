import { Check, ImagePlus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  createId,
  getJournalCoverPreset,
  JOURNAL_COVER_COLORS,
} from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type {
  JournalBook,
  JournalCoverColorKey,
  JournalIconKey,
} from '../types/models';
import { CookieColorPicker } from './CookieColorPicker';
import {
  CuteMiniHeart,
  JOURNAL_ICON_OPTIONS,
  JournalBookIcon,
  WashiTape,
} from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';

interface JournalBookModalProps {
  initialBook?: JournalBook;
  canDelete: boolean;
  onClose: () => void;
  onSave: (book: JournalBook, isNew: boolean) => Promise<void>;
  onDelete?: (bookId: string) => Promise<void>;
}

export function JournalBookModal({
  initialBook,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: JournalBookModalProps) {
  const isEditing = Boolean(initialBook);
  const [name, setName] = useState(initialBook?.name ?? '');
  const [coverMode, setCoverMode] = useState<'solid' | 'photo'>(
    initialBook?.coverMediaId ? 'photo' : 'solid',
  );
  const [icon, setIcon] = useState<JournalIconKey>(initialBook?.icon ?? 'heart');
  const [coverColor, setCoverColor] = useState<JournalCoverColorKey>(
    initialBook?.coverColor ?? 'peach',
  );
  const [coverMediaId, setCoverMediaId] = useState<string | undefined>(
    initialBook?.coverMediaId,
  );
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedCover = getJournalCoverPreset(coverColor);

  const handleUploadCover = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setUploading(true);
    try {
      const asset = await saveImageBlob(file);
      setCoverMediaId(asset.id);
      setCoverMode('photo');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    setSaving(true);
    try {
      const book: JournalBook = initialBook
        ? {
            ...initialBook,
            name: cleanName,
            icon,
            coverColor,
            coverMediaId: coverMode === 'photo' ? coverMediaId : undefined,
          }
        : {
            id: createId('book'),
            name: cleanName,
            icon,
            coverColor,
            coverMediaId: coverMode === 'photo' ? coverMediaId : undefined,
            createdAt: Date.now(),
          };
      await onSave(book, !isEditing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? '编辑手账本' : '新建手账本'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="cookie-card animate-fade-up relative max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
      >
        <WashiTape variant="sky" size="md" position="top-center" />

        <div className="flex items-center justify-between pb-2 pt-1">
          <h2 className="text-[16px] font-black text-[#4B362A]">
            {isEditing ? '编辑手账本' : '新建手账本'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF9EC] text-[#4B362A]"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        {/* 轻巧一句提示（替代旧的冗余大预览框） */}
        <div className="mb-3.5 inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#DFCAB4] bg-[#FFF9EC] px-3 py-1 text-[11.5px] font-bold text-[#7D6353]">
          <CuteMiniHeart className="h-3.5 w-3.5 shrink-0" />
          <span>每本手账的事件、日历与计划都是独立的哦~</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 名称输入 */}
          <div>
            <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#4B362A]">
              手账本名称
            </label>
            <input
              type="text"
              required
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="比如：旅行手账、美食日记、纪念册"
              className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-bold"
            />
          </div>

          {/* 封面模式：纯色封面 or 照片封面 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-[12.5px] font-extrabold text-[#4B362A]">
                封面样式
              </label>
              <div className="inline-flex rounded-full border-[1.5px] border-[#DFCAB4] bg-[#FAF4E8] p-0.5">
                <button
                  type="button"
                  onClick={() => setCoverMode('solid')}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-extrabold transition ${
                    coverMode === 'solid'
                      ? 'bg-[#FFE38D] text-[#4B362A] shadow-[0_1.5px_0_#C9A652]'
                      : 'text-[#8A7060]'
                  }`}
                >
                  纯色封面
                </button>
                <button
                  type="button"
                  onClick={() => setCoverMode('photo')}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-extrabold transition ${
                    coverMode === 'photo'
                      ? 'bg-[#FFA495] text-[#4B362A] shadow-[0_1.5px_0_#C86A5B]'
                      : 'text-[#8A7060]'
                  }`}
                >
                  照片封面
                </button>
              </div>
            </div>

            {coverMode === 'photo' ? (
              <div className="space-y-2.5 rounded-[18px] border-[1.6px] border-dashed border-[#D6C1AA] bg-[#FAF4E8]/80 p-3.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadCover(e.target.files?.[0])}
                />

                <div className="flex items-center gap-3.5">
                  <div
                    style={{ borderColor: resolvedCover.border }}
                    className="relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-[18px] border-[1.8px] bg-[#FFFDF9] shadow-[0_2.5px_0_#E6D3BE]"
                  >
                    {coverMediaId ? (
                      <EventMediaImage
                        mediaId={coverMediaId}
                        variant="thumb"
                        alt="手账封面预览"
                        compactFallback
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center text-[#A99282]">
                        <ImagePlus className="h-5 w-5 text-[#E26255]" />
                        <span className="mt-0.5 text-[10px] font-bold">暂无照片</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-2">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="cookie-btn-sm inline-flex items-center justify-center gap-1.5 rounded-[13px] bg-[#FFE38D] px-3.5 py-2 text-[12px] font-extrabold text-[#4B362A] disabled:opacity-60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {uploading
                          ? '正在保存...'
                          : coverMediaId
                            ? '更换封面照片'
                            : '上传封面照片'}
                      </span>
                    </button>

                    {coverMediaId && (
                      <button
                        type="button"
                        onClick={() => setCoverMediaId(undefined)}
                        className="text-left text-[11px] font-bold text-[#9A8170] hover:text-[#E26255]"
                      >
                        移除当前封面照片
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* 纯色模式：8 枚可爱图标选择 */
              <div className="grid grid-cols-4 gap-2">
                {JOURNAL_ICON_OPTIONS.map((opt) => {
                  const active = icon === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setIcon(opt.key)}
                      style={
                        active
                          ? {
                              backgroundColor: resolvedCover.softBg,
                              borderColor: '#5A4032',
                            }
                          : undefined
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-[15px] border-[1.6px] py-2 transition ${
                        active
                          ? 'shadow-[0_2.5px_0_#5A4032]'
                          : 'border-[#E5D3BE] bg-[#FFFDF9] hover:border-[#C9AE93]'
                      }`}
                    >
                      <JournalBookIcon icon={opt.key} size={23} />
                      <span className="text-[10.5px] font-extrabold text-[#5A4032]">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 封面配色：8 款丰富奶油色 + 自定义圆形调色仪表盘 */}
          <div>
            <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#4B362A]">
              {coverMode === 'photo' ? '卡片主题底色' : '封面颜色'}
            </label>
            <CookieColorPicker
              value={coverColor}
              resolvedHex={resolvedCover.bg}
              swatches={JOURNAL_COVER_COLORS.map((c) => ({
                key: c.key,
                label: c.label,
                color: c.bg,
              }))}
              minLightness={64}
              maxLightness={90}
              onChange={(next) => setCoverColor(next)}
            />
          </div>

          {/* 删除与保存 */}
          <div className="flex items-center justify-between gap-2 pt-2">
            {isEditing && canDelete && onDelete && initialBook ? (
              confirmDelete ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDelete(initialBook.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="cookie-btn-sm rounded-full bg-[#FDE2DC] px-3.5 py-2 text-[12px] font-extrabold text-[#B73D31]"
                >
                  确认删除本子及内容
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E7B5AC] bg-[#FDECE8] px-3 py-1.5 text-[12px] font-bold text-[#B74A3E]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>删除</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cookie-btn-soft rounded-full bg-[#FFFDF9] px-4 py-2 text-[12.5px] font-extrabold text-[#6B5345]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving || uploading || !name.trim()}
                className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-5 py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                <span>{isEditing ? '保存修改' : '创建并切换'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
