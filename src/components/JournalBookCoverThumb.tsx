import { getJournalCoverPreset } from '../storage/db';
import type { JournalBook } from '../types/models';
import { JournalBookIcon } from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';

interface JournalBookCoverThumbProps {
  book: Pick<JournalBook, 'icon' | 'coverColor' | 'coverMediaId' | 'name'>;
  sizeClass: string;
  iconSize: number;
  roundedClass?: string;
  className?: string;
}

/** 统一展示手账本封面：有自定义照片则显示照片，否则显示纯色 + 手绘可爱图标 */
export function JournalBookCoverThumb({
  book,
  sizeClass,
  iconSize,
  roundedClass = 'rounded-[15px]',
  className = '',
}: JournalBookCoverThumbProps) {
  const cover = getJournalCoverPreset(book.coverColor);

  if (book.coverMediaId) {
    return (
      <div
        style={{ borderColor: cover.border }}
        className={`relative shrink-0 overflow-hidden border-[1.6px] bg-[#F5EBDC] ${sizeClass} ${roundedClass} ${className}`}
      >
        <EventMediaImage
          mediaId={book.coverMediaId}
          variant="thumb"
          alt={book.name}
          compactFallback
        />
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: cover.bg,
        borderColor: cover.border,
      }}
      className={`flex shrink-0 items-center justify-center border-[1.6px] ${sizeClass} ${roundedClass} ${className}`}
    >
      <JournalBookIcon icon={book.icon} size={iconSize} />
    </div>
  );
}
