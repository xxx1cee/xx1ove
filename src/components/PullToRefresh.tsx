import { Check, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';

interface PullToRefreshProps {
  enabled: boolean;
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
}

const TRIGGER_THRESHOLD = 54;
const MAX_PULL = 76;

export function PullToRefresh({
  enabled,
  onRefresh,
  children,
}: PullToRefreshProps) {
  const [pullPx, setPullPx] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'pulling' | 'refreshing' | 'done'>(
    'idle',
  );
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!enabled || phase === 'refreshing') return;
    if (window.scrollY > 2) return;
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    activeRef.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!activeRef.current || startYRef.current === null || startXRef.current === null) {
      return;
    }
    if (window.scrollY > 2) {
      activeRef.current = false;
      setPullPx(0);
      setPhase('idle');
      return;
    }
    const dy = e.touches[0].clientY - startYRef.current;
    const dx = Math.abs(e.touches[0].clientX - startXRef.current);
    if (dy <= 10 || dx > dy) {
      if (pullPx > 0) {
        setPullPx(0);
        setPhase('idle');
      }
      return;
    }
    const damped = Math.min(MAX_PULL, Math.round((dy - 10) * 0.48));
    setPullPx(damped);
    setPhase('pulling');
  };

  const handleTouchEnd = async () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    startYRef.current = null;
    startXRef.current = null;

    if (pullPx >= TRIGGER_THRESHOLD) {
      setPhase('refreshing');
      setPullPx(44);
      try {
        await onRefresh();
        setPhase('done');
        window.setTimeout(() => {
          setPhase('idle');
          setPullPx(0);
        }, 700);
      } catch {
        setPhase('idle');
        setPullPx(0);
      }
    } else {
      setPhase('idle');
      setPullPx(0);
    }
  };

  const visible = phase !== 'idle' && pullPx > 6;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={() => {
        activeRef.current = false;
        setPullPx(0);
        setPhase('idle');
      }}
      className="relative"
    >
      <div
        className="pointer-events-none flex items-center justify-center overflow-hidden transition-[height,opacity] duration-150"
        style={{
          height: visible ? `${pullPx}px` : '0px',
          opacity: visible ? Math.min(1, pullPx / 32) : 0,
        }}
      >
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DFCAB4] bg-[#FFFDF9]/95 px-3 py-1 text-[11.5px] font-extrabold text-[#6B5345] shadow-sm">
          {phase === 'done' ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#3B8245]" strokeWidth={2.8} />
              <span>已同步最新内容</span>
            </>
          ) : phase === 'refreshing' ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#B8683C]" />
              <span>正在同步...</span>
            </>
          ) : pullPx >= TRIGGER_THRESHOLD ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 text-[#B8683C]" />
              <span>松手立即同步</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5 text-[#8A7060]" />
              <span>下拉同步</span>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
