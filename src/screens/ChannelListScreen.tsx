import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { CategoryId, Channel, EpgProgramme, ScreenId } from '../types/iptv';
import { Sidebar } from '../components/Sidebar';
import { ChannelLogo } from '../components/ChannelLogo';
import { VideoPlayerEngine } from '../components/VideoPlayerEngine';

interface ChannelListScreenProps {
  activeCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  channels: Channel[];
  programmes: EpgProgramme[];
  selectedChannel: Channel | null;
  onSelectChannel: (ch: Channel) => void;
  onOpenFullscreen: (ch: Channel) => void;
  previewDelayMs: number;
  clockText: string;
  showClock: boolean;
}

function formatHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Image 03 exact layout:
 * - Left #16181C sidebar with logo + 8 categories only
 * - Right pure #121417 area:
 *   - Compact top-right: Search + Clock (21:48) + Menu trigger
 *   - Upper-right wide 16:9 mini live preview with dark bottom scrim (title left, time right)
 *   - Lower-right flush compact stacked rows: 001 | Logo | Name (solid #E8EAED selected row)
 */
export const ChannelListScreen: React.FC<ChannelListScreenProps> = ({
  activeCategory,
  onSelectCategory,
  onNavigate,
  onOpenMenu,
  channels,
  programmes,
  selectedChannel,
  onSelectChannel,
  onOpenFullscreen,
  previewDelayMs,
  clockText,
  showClock,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [previewChannel, setPreviewChannel] = useState<Channel | null>(selectedChannel);
  const debounceRef = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!selectedChannel) {
      setFocusedIndex(0);
      return;
    }
    const idx = filteredChannels.findIndex((c) => c.id === selectedChannel.id);
    if (idx >= 0) setFocusedIndex(idx);
  }, [selectedChannel, filteredChannels]);

  const activeFocusedChannel =
    filteredChannels[focusedIndex] || selectedChannel || filteredChannels[0] || null;

  // 600ms debounced preview loading
  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (!activeFocusedChannel) {
      setPreviewChannel(null);
      return;
    }
    if (previewChannel?.id === activeFocusedChannel.id) return;

    debounceRef.current = window.setTimeout(() => {
      setPreviewChannel(activeFocusedChannel);
      onSelectChannel(activeFocusedChannel);
    }, previewDelayMs);

    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFocusedChannel?.id, previewDelayMs]);

  // D-pad remote keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.min(filteredChannels.length - 1, prev + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && activeFocusedChannel) {
        if (document.activeElement?.tagName !== 'BUTTON') {
          e.preventDefault();
          onOpenFullscreen(activeFocusedChannel);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredChannels.length, activeFocusedChannel, onOpenFullscreen]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-ch-idx="${focusedIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
      el.focus({ preventScroll: true });
    }
  }, [focusedIndex]);

  const currentProgramme = useMemo(() => {
    if (!previewChannel) return null;
    const now = Date.now();
    return (
      programmes.find(
        (p) => p.channelId === previewChannel.id && p.start <= now && p.end >= now
      ) || null
    );
  }, [programmes, previewChannel]);

  return (
    <div className="flex h-full w-full bg-[#121417] text-white overflow-hidden">
      <Sidebar
        activeCategory={activeCategory}
        activeScreen="channels"
        onSelectCategory={onSelectCategory}
        onNavigate={onNavigate}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#121417] overflow-hidden">
        {/* Minimal top-right bar matching Image 03 (Search + Clock) */}
        <header className="px-6 py-3 flex items-center justify-end gap-4 shrink-0">
          {searchOpen ? (
            <div className="mr-auto flex items-center gap-2 bg-[#1A1D21] border border-[#E8EAED] rounded-[6px] px-3 py-1.5 w-[260px]">
              <Search className="w-4 h-4 text-[#9AA0A6] shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setFocusedIndex(0);
                }}
                placeholder="Kanal axtar..."
                className="bg-transparent text-[14.5px] text-white placeholder-[#777] outline-none w-full"
              />
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchOpen(false);
                }}
                className="text-[#9AA0A6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            data-tv-focusable="true"
            onClick={onOpenMenu}
            className="p-1.5 rounded-[5px] text-[#9AA0A6] hover:text-white hover:bg-[#252930]"
            aria-label="Bütün ekranlar"
            title="Bütün ekranlar (M)"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setSearchOpen((v) => !v)}
            className="p-1.5 rounded-[5px] text-[#E5E5E5] hover:bg-[#252930]"
            aria-label="Axtarış"
          >
            <Search className="w-6 h-6" />
          </button>
          {showClock && (
            <span className="text-[28px] font-medium text-white tabular-nums pl-1 leading-none">
              {clockText}
            </span>
          )}
        </header>

        {/* Upper-right wide mini live preview player (~44% height) matching Image 03 */}
        <div className="px-5 pb-3 shrink-0 h-[44%] min-h-[220px] max-h-[320px]">
          <div
            className="relative w-full h-full bg-[#1A1D21] rounded-[6px] overflow-hidden cursor-pointer border border-[#1f1f1f]"
            onClick={() => previewChannel && onOpenFullscreen(previewChannel)}
          >
            <VideoPlayerEngine
              streamUrl={previewChannel?.streamUrl}
              title={previewChannel ? previewChannel.name : 'Canlı önbaxış'}
              muted
              compact
              onAddPlaylist={() => onNavigate('add-playlist')}
            />

            {/* Bottom dark info bar overlaid on preview matching Image 03 */}
            {previewChannel && (
              <div className="pointer-events-none absolute bottom-0 inset-x-0 bg-black/80 px-5 py-3 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[22px] font-semibold text-white truncate leading-tight">
                    {currentProgramme ? currentProgramme.title : previewChannel.name}
                  </div>
                  <div className="text-[14px] text-[#C8C8C8] truncate">
                    {previewChannel.group}
                  </div>
                </div>
                <span className="text-[20px] text-[#E5E5E5] tabular-nums shrink-0">
                  {currentProgramme
                    ? `${formatHHMM(currentProgramme.start)} – ${formatHHMM(currentProgramme.end)}`
                    : clockText}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Flush TV-scale vertical channel list matching Image 03 (~6 visible rows) */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-5 pb-3"
          role="listbox"
          aria-label="Kanallar"
        >
          {filteredChannels.map((ch, idx) => {
            const isFocused = idx === focusedIndex;

            return (
              <div
                key={ch.id}
                data-ch-idx={idx}
                tabIndex={isFocused ? 0 : -1}
                onClick={() => {
                  if (isFocused) onOpenFullscreen(ch);
                  else setFocusedIndex(idx);
                }}
                onDoubleClick={() => onOpenFullscreen(ch)}
                role="option"
                aria-selected={isFocused}
                className={`flex items-center gap-5 px-4 h-[58px] cursor-pointer transition-colors ${
                  isFocused
                    ? 'bg-[#E8EAED] text-[#121417] rounded-[6px]'
                    : 'bg-[#121417] hover:bg-[#1A1D21] text-white border-b border-[#191919]'
                }`}
              >
                <span
                  className={`font-mono text-[21px] w-11 tabular-nums shrink-0 ${
                    isFocused ? 'text-white' : 'text-[#D4D4D4]'
                  }`}
                >
                  {String(ch.number).padStart(3, '0')}
                </span>
                <ChannelLogo channel={ch} size="md" />
                <span className="text-[21px] font-medium truncate flex-1">{ch.name}</span>
              </div>
            );
          })}

          {filteredChannels.length === 0 && (
            <div className="py-10 text-center text-[14px] text-[#9AA0A6]">
              Uyğun kanal tapılmadı.
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
