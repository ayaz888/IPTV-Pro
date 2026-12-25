import React from 'react';
import {
  CalendarDays,
  Clapperboard,
  Clock,
  Disc,
  Home,
  LayoutGrid,
  ListVideo,
  PlaySquare,
  PlusSquare,
  Server,
  Settings,
  Tv,
  X,
} from 'lucide-react';
import { ScreenId } from '../types/iptv';
import { AuraPlayLogo } from './AuraPlayLogo';

interface NavDrawerProps {
  open: boolean;
  activeScreen: ScreenId;
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
}

const ALL_SCREENS: {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Əsas ekran', icon: Home },
  { id: 'epg', label: 'TV Guide / EPG', icon: CalendarDays },
  { id: 'channels', label: 'Kanal siyahısı + Mini pleyer', icon: Tv },
  { id: 'player', label: 'Tam ekran pleyer', icon: PlaySquare },
  { id: 'add-playlist', label: 'Playlist əlavə et', icon: PlusSquare },
  { id: 'playlists', label: 'Playlist idarəetməsi', icon: ListVideo },
  { id: 'xtream', label: 'Xtream Codes', icon: Server },
  { id: 'recordings', label: 'Recording / Yazılar', icon: Disc },
  { id: 'timeshift', label: 'Timeshift', icon: Clock },
  { id: 'multiview', label: 'Multiview', icon: LayoutGrid },
  { id: 'vod', label: 'Filmlər və seriallar', icon: Clapperboard },
  { id: 'settings', label: 'Parametrlər', icon: Settings },
];

export const NavDrawer: React.FC<NavDrawerProps> = ({
  open,
  activeScreen,
  onClose,
  onNavigate,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ekranlar"
    >
      <div
        className="w-[290px] max-w-[85vw] h-full bg-[#080808] border-r border-[#292929] flex flex-col p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 mb-2 border-b border-[#292929]">
          <AuraPlayLogo size={24} />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[5px] hover:bg-[#171717] text-[#A8A8A8] hover:text-white"
            aria-label="Bağla"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto space-y-1">
          {ALL_SCREENS.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[5px] text-[14px] font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#0878F9] text-white'
                    : 'text-[#D4D4D4] hover:bg-[#171717] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-3 mt-2 border-t border-[#292929] text-[11.5px] text-[#A8A8A8]">
          Pult / Klaviatura: Oxlar · Enter · Esc · M (Menyu)
        </div>
      </div>
    </div>
  );
};
