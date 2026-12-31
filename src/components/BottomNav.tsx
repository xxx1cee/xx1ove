import { createT } from '../i18n';
import type { ActiveTab, AppLanguage } from '../types/models';
import {
  CuteBookIcon,
  CuteCalendarIcon,
  CutePlanIcon,
  CuteProfileIcon,
} from './CuteIcons';

interface BottomNavProps {
  activeTab: ActiveTab;
  language?: AppLanguage;
  onChange: (tab: ActiveTab) => void;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  i18nKey: 'navEvents' | 'navCalendar' | 'navPlans' | 'navProfile';
  renderIcon: (active: boolean) => React.ReactNode;
}> = [
  { id: 'events', i18nKey: 'navEvents', renderIcon: (a) => <CuteBookIcon active={a} /> },
  { id: 'calendar', i18nKey: 'navCalendar', renderIcon: (a) => <CuteCalendarIcon active={a} /> },
  { id: 'plans', i18nKey: 'navPlans', renderIcon: (a) => <CutePlanIcon active={a} /> },
  { id: 'profile', i18nKey: 'navProfile', renderIcon: (a) => <CuteProfileIcon active={a} /> },
];

export function BottomNav({ activeTab, language, onChange }: BottomNavProps) {
  const t = createT(language);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3.5 pb-safe">
      <nav
        aria-label="主导航"
        className="pointer-events-auto mb-2 grid w-full max-w-[392px] grid-cols-4 gap-1 rounded-[23px] border-[1.8px] border-[#C5A98D] bg-[#FFFDF9]/96 p-1.5 backdrop-blur-md float-shadow"
      >
        {NAV_ITEMS.map(({ id, i18nKey, renderIcon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[43px] items-center justify-center gap-1.5 rounded-[16px] text-[12px] font-extrabold transition-all duration-150 ${
                isActive
                  ? 'border-[1.7px] border-[#5A4032] bg-[#FFA495] text-[#4B362A] shadow-[0_2.5px_0_#5A4032]'
                  : 'border-[1.7px] border-transparent text-[#7C6353] hover:bg-[#FAF1E4] active:scale-95'
              }`}
            >
              {renderIcon(isActive)}
              <span>{t(i18nKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
