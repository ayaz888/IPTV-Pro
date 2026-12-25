import React from 'react';
import {
  Film,
  FolderOpen,
  Gamepad2,
  LayoutGrid,
  Music,
  Newspaper,
  Smile,
  Trophy,
} from 'lucide-react';
import { CATEGORIES } from '../lib/defaults';
import { CategoryId, ScreenId } from '../types/iptv';
import { AuraPlayLogo } from './AuraPlayLogo';

interface SidebarProps {
  activeCategory: CategoryId;
  activeScreen: ScreenId;
  onSelectCategory: (cat: CategoryId) => void;
  onNavigate: (screen: ScreenId) => void;
  showBrand?: boolean;
}

const CATEGORY_ICONS: Record<CategoryId, React.ComponentType<{ className?: string }>> = {
  all: LayoutGrid,
  movies: Film,
  news: Newspaper,
  sports: Trophy,
  music: Music,
  cartoons: Smile,
  entertainment: Gamepad2,
  other: FolderOpen,
};

/**
 * Pure reference-matched left sidebar (#16181C):
 * AuraPlay logo + exact 8 vertical categories only.
 * Zero extra grids, badges, or clutter.
 */
export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  onSelectCategory,
  onNavigate,
  showBrand = true,
}) => {
  return (
    <aside
      className="w-[260px] lg:w-[344px] shrink-0 bg-[#16181C] border-r border-[#1a1a1a] flex flex-col h-full select-none"
      aria-label="AuraPlay IPTV menyu"
    >
      {showBrand && (
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => onNavigate('home')}
          className="px-6 pt-6 pb-5 flex items-center text-left hover:bg-white/[0.03] transition-colors shrink-0"
          title="Əsas ekran"
        >
          <AuraPlayLogo size={38} textClassName="text-[22px]" />
        </button>
      )}

      <nav
        className={`flex-1 overflow-y-auto px-4 ${showBrand ? 'pt-2' : 'pt-6'} pb-5 space-y-1.5`}
        aria-label="Kateqoriyalar"
      >
        {CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const isSelected = activeCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              data-tv-focusable="true"
              onClick={() => onSelectCategory(cat.id)}
              className={`w-full h-[56px] flex items-center gap-4 px-4 rounded-[8px] text-[19px] font-medium transition-colors whitespace-nowrap text-left ${
                isSelected
                  ? 'bg-[#E8EAED] text-[#121417]'
                  : 'bg-transparent text-[#E5E5E5] hover:bg-[#252930] hover:text-white'
              }`}
            >
              <Icon className="w-[24px] h-[24px] shrink-0" />
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
