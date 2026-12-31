import { useMediaUrl } from '../storage/mediaService';

interface EventMediaImageProps {
  mediaId?: string;
  variant?: 'thumb' | 'full';
  alt: string;
  className?: string;
  accentColor?: string;
  fallbackText?: string;
  compactFallback?: boolean;
  naturalAspect?: boolean;
}

export function EventMediaImage({
  mediaId,
  variant = 'thumb',
  alt,
  className = '',
  accentColor = '#DF7A6F',
  fallbackText,
  compactFallback = false,
  naturalAspect = false,
}: EventMediaImageProps) {
  const url = useMediaUrl(mediaId, variant);

  if (url) {
    return (
      <img
        src={url}
        alt={alt}
        loading="lazy"
        className={
          naturalAspect
            ? `block h-auto w-full ${className}`
            : `h-full w-full object-cover ${className}`
        }
      />
    );
  }

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(145deg, ${accentColor}38 0%, #F5EBDD 58%, ${accentColor}26 100%)`,
      }}
    >
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-35 blur-xl"
        style={{ backgroundColor: accentColor }}
      />
      <div
        className="pointer-events-none absolute -bottom-8 -left-6 h-24 w-24 rounded-full opacity-25 blur-xl"
        style={{ backgroundColor: '#C9956B' }}
      />
      {!compactFallback && fallbackText && (
        <span className="relative z-10 px-6 text-center font-journal-num text-lg tracking-wider text-[#6B5B50]/75">
          {fallbackText}
        </span>
      )}
    </div>
  );
}
