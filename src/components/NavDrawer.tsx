import {
  CalendarClock,
  Clock,
  FolderCog,
  Heart,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tv,
} from 'lucide-react';
import type { ScreenId } from '../types/iptv';

interface NavDrawerProps {
  activeScreen: ScreenId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: (screen: Exclude<ScreenId, 'player'>) => void;
  favoriteCount: number;
  recentCount: number;
  playlistCount: number;
}

interface NavItem {
  id: Exclude<ScreenId, 'player'>;
  label: string;
  icon: typeof Tv;
  count?: number;
}

export function NavDrawer({
  activeScreen,
  collapsed,
  onToggleCollapse,
  onNavigate,
  favoriteCount,
  recentCount,
  playlistCount,
}: NavDrawerProps) {
  const items: NavItem[] = [
    { id: 'home', label: 'Canlı TV', icon: Tv },
    { id: 'channels', label: 'Kanal Siyahısı', icon: List },
    { id: 'epg', label: 'TV Proqramı', icon: CalendarClock },
    { id: 'favorites', label: 'Sevimlilər', icon: Heart, count: favoriteCount },
    { id: 'recent', label: 'Son Baxılanlar', icon: Clock, count: recentCount },
    { id: 'playlists', label: 'Pleylistlər', icon: FolderCog, count: playlistCount },
    { id: 'settings', label: 'Parametrlər', icon: Settings },
  ];

  return (
    <aside
      aria-label="Əsas naviqasiya"
      className={`tv-sidebar flex h-full shrink-0 flex-col border-r border-[#31363F] bg-[#16181C] text-[#F1F3F5] transition-[width] duration-150 ${
        collapsed ? 'w-[68px]' : 'w-[216px]'
      }`}
    >
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-[#31363F] px-3">
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#4A90E2]/50 bg-[#1F2C3D] text-[#64B5F6]">
              <Tv className="h-4 w-4" />
            </div>
            <span className="truncate text-[15px] font-semibold tracking-tight text-[#F1F3F5]">
              AuraPlay
            </span>
          </div>
        ) : (
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-md border border-[#4A90E2]/50 bg-[#1F2C3D] text-[#64B5F6]">
            <Tv className="h-4 w-4" />
          </div>
        )}
      </div>

      {/* Navigation Items */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-selected={isActive ? 'true' : 'false'}
              onClick={() => onNavigate(item.id)}
              title={collapsed ? item.label : undefined}
              className={`tv-row flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-[13.5px] font-medium whitespace-nowrap ${
                isActive
                  ? 'bg-[#2D323B] text-[#FFFFFF] border border-[#64B5F6]/50'
                  : 'text-[#F1F3F5] border border-transparent'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[#64B5F6]' : 'text-[#9AA0A6]'
                }`}
              />
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono-tabular shrink-0 text-[11px] ${
                        isActive ? 'text-[#64B5F6]' : 'text-[#9AA0A6]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Collapse Toggle */}
      <div className="border-t border-[#31363F] p-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? 'Menyunu genişləndir' : 'Menyunu yığ'}
          className="tv-row flex h-10 w-full items-center justify-center gap-2 rounded-md px-2 text-xs font-medium text-[#9AA0A6]"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4 shrink-0 text-[#9AA0A6]" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4 shrink-0 text-[#9AA0A6]" />
              <span className="truncate whitespace-nowrap text-[#F1F3F5]">Menyunu yığ</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
