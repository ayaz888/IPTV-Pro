import React, { useMemo, useState } from 'react';
import {
  Film,
  Gamepad2,
  Menu,
  Music,
  Play,
  Search,
  Settings,
  Smile,
  Trophy,
  X,
} from 'lucide-react';
import { CategoryId, Channel, ScreenId, VodItem } from '../types/iptv';
import { Sidebar } from '../components/Sidebar';

interface HomeScreenProps {
  activeCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  channels: Channel[];
  vodItems: VodItem[];
  clockText: string;
  showClock: boolean;
  onOpenChannel: (channel: Channel, fullscreen?: boolean) => void;
  onOpenVod: (item: VodItem) => void;
  hasRealPlaylist: boolean;
}

const HOME_CARDS: {
  id: string;
  title: string;
  categoryId: CategoryId;
  screen: ScreenId;
  bg: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'c1', title: 'İdman', categoryId: 'sports', screen: 'channels', bg: '#16281c', icon: Trophy },
  { id: 'c2', title: 'Kino', categoryId: 'movies', screen: 'vod', bg: '#1a1111', icon: Film },
  { id: 'c3', title: 'Əyləncə', categoryId: 'entertainment', screen: 'channels', bg: '#261b12', icon: Gamepad2 },
  { id: 'c4', title: 'Cizgi filmləri', categoryId: 'cartoons', screen: 'channels', bg: '#14202b', icon: Smile },
  { id: 'c5', title: 'Musiqi', categoryId: 'music', screen: 'channels', bg: '#1c1824', icon: Music },
];

/**
 * Image 01 exact layout:
 * - Left #080808 sidebar with logo + 8 categories only
 * - Right pure #050505 area:
 *   - Upper ~66%: full-bleed featured panel with top-right Search, Settings, Clock
 *   - Lower ~34%: 5 equal-width cards directly beneath (no extra scrolling sections)
 */
export const HomeScreen: React.FC<HomeScreenProps> = ({
  activeCategory,
  onSelectCategory,
  onNavigate,
  onOpenMenu,
  channels,
  clockText,
  showClock,
  onOpenChannel,
  hasRealPlaylist,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredChannels = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? channels
        : channels.filter((c) => c.categoryId === activeCategory);
    if (!query.trim()) return base;
    const q = query.toLowerCase();
    return base.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        String(c.number).includes(q)
    );
  }, [channels, activeCategory, query]);

  const featuredChannel = filteredChannels[0] || channels[0] || null;

  return (
    <div className="flex h-full w-full bg-[#050505] text-white overflow-hidden">
      <Sidebar
        activeCategory={activeCategory}
        activeScreen="home"
        onSelectCategory={onSelectCategory}
        onNavigate={onNavigate}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#050505] overflow-hidden">
        {/* Upper featured banner (~74% height) — pure dark neutral surface matching Image 01 */}
        <section className="relative flex-1 min-h-0 w-full bg-[#0d0d0d] flex flex-col justify-between overflow-hidden">
          <div className="absolute inset-0 bg-[#0d0d0d]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-black/30" />

          {/* Floating top-right utility bar matching Image 01 */}
          <div className="relative z-10 flex items-center justify-end gap-4 px-7 pt-5">
            {searchOpen ? (
              <div className="mr-auto flex items-center gap-2 bg-[#080808] border border-[#0878F9] rounded-[6px] px-3.5 py-2 w-[300px]">
                <Search className="w-5 h-5 text-[#A8A8A8] shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Kanal axtar..."
                  className="bg-transparent text-[15px] text-white placeholder-[#777] outline-none w-full"
                />
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSearchOpen(false);
                  }}
                  className="text-[#A8A8A8] hover:text-white"
                  aria-label="Bağla"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : null}

            <button
              type="button"
              data-tv-focusable="true"
              onClick={onOpenMenu}
              className="p-2 rounded-[6px] text-[#A8A8A8] hover:bg-[#171717] hover:text-white transition-colors"
              aria-label="Bütün ekranlar"
              title="Bütün ekranlar (M)"
            >
              <Menu className="w-[22px] h-[22px]" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setSearchOpen((v) => !v)}
              className="p-2 rounded-[6px] text-[#E5E5E5] hover:bg-[#171717] hover:text-white transition-colors"
              aria-label="Axtarış"
            >
              <Search className="w-[26px] h-[26px]" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('settings')}
              className="p-2 rounded-[6px] text-[#E5E5E5] hover:bg-[#171717] hover:text-white transition-colors"
              aria-label="Parametrlər"
            >
              <Settings className="w-[26px] h-[26px]" />
            </button>
            {showClock && (
              <span className="text-[28px] font-medium text-white tabular-nums tracking-tight pl-1">
                {clockText}
              </span>
            )}
          </div>

          {/* Search dropdown results when typing */}
          {searchOpen && query.trim() && (
            <div className="relative z-20 mx-7 mt-2 max-w-md bg-[#080808] border border-[#292929] rounded-[6px] max-h-[220px] overflow-y-auto divide-y divide-[#1a1a1a]">
              {filteredChannels.slice(0, 8).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChannel(ch, false)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#0878F9] text-[15px]"
                >
                  <span className="truncate">{ch.name}</span>
                  <span className="text-[12.5px] opacity-75 ml-2 shrink-0">{ch.group}</span>
                </button>
              ))}
              {filteredChannels.length === 0 && (
                <div className="px-4 py-3.5 text-[14px] text-[#A8A8A8]">Kanal tapılmadı.</div>
              )}
            </div>
          )}

          {/* Centered-bottom featured title overlay matching Image 01 placement */}
          <div className="relative z-10 px-8 pb-8 flex flex-col items-center text-center mt-auto">
            <h1 className="text-[52px] lg:text-[64px] font-bold tracking-tight text-white leading-[1.06]">
              {hasRealPlaylist && featuredChannel ? featuredChannel.name : 'AuraPlay IPTV'}
            </h1>
            <p className="text-[16px] text-[#A8A8A8] mt-2">
              {hasRealPlaylist && featuredChannel
                ? `${featuredChannel.group} · ${filteredChannels.length} kanal`
                : `${channels.length} kanal · Canlı yayım üçün playlist əlavə edin`}
            </p>
            <div className="mt-5 flex items-center gap-3.5">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  if (featuredChannel) onOpenChannel(featuredChannel, false);
                  else onNavigate('channels');
                }}
                className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-[6px] bg-[#0878F9] hover:bg-[#1a84ff] text-white text-[16px] font-semibold whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Kanallar
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => onNavigate('add-playlist')}
                className="px-5 py-2.5 rounded-[6px] bg-[#171717] border border-[#292929] hover:border-[#0878F9] text-white text-[16px] font-medium whitespace-nowrap"
              >
                Playlist əlavə et
              </button>
            </div>
          </div>
        </section>

        {/* Bottom 5-card compact row matching Image 01 square tiles */}
        <section className="h-[172px] px-5 pt-2 pb-4 bg-[#050505] shrink-0">
          <div className="grid grid-cols-5 gap-3.5 h-full">
            {HOME_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    onSelectCategory(card.categoryId);
                    onNavigate(card.screen);
                  }}
                  style={{ backgroundColor: card.bg }}
                  className="h-full rounded-[8px] border border-[#242424] hover:border-[#0878F9] focus-visible:border-[#0878F9] flex flex-col items-center justify-center gap-2.5 p-3 text-center transition-colors"
                >
                  <Icon className="w-11 h-11 text-white/95" />
                  <span className="text-[16px] font-semibold text-white truncate max-w-full">
                    {card.title}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
