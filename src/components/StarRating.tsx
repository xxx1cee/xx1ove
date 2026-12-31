import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  onChange?: (next: number) => void;
  size?: 'sm' | 'md';
  readonly?: boolean;
}

export function StarRating({
  value,
  onChange,
  size = 'sm',
  readonly = false,
}: StarRatingProps) {
  const iconCls = size === 'sm' ? 'h-4.5 w-4.5' : 'h-5.5 w-5.5';

  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label="星级评价">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        return (
          <button
            key={star}
            type="button"
            disabled={readonly}
            onClick={() => {
              if (!onChange || readonly) return;
              onChange(value === star ? 0 : star);
            }}
            aria-label={`${star} 颗星`}
            className={`rounded-md p-0.5 transition-transform ${
              readonly ? 'cursor-default' : 'cursor-pointer hover:scale-110 active:scale-125'
            }`}
          >
            <Star
              className={`${iconCls} transition-colors ${
                filled
                  ? 'fill-[#FFE38D] text-[#4B362A]'
                  : 'fill-[#FAF4EA] text-[#CBBBA8]'
              }`}
              strokeWidth={2}
            />
          </button>
        );
      })}
    </div>
  );
}
