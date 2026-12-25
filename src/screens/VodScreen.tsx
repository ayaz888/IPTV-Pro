import React, { useMemo, useState } from 'react';
import { Bookmark, Menu, Play, Search, Settings, X } from 'lucide-react';
import { CategoryId, ScreenId, VodItem, VodSourceConfig } from '../types/iptv';
import { Sidebar } from '../components/Sidebar';
import { VideoPlayerEngine } from '../components/VideoPlayerEngine';

interface VodScreenProps {
  activeCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  vodItems: VodItem[];
  watchlistIds: string[];
  onToggleWatchlist: (id: string) => void;
  vodSources: VodSourceConfig[];
  initialSelectedVod?: VodItem | null;
}

/**
 * Image 11 exact layout:
 * - Left #16181C sidebar with logo + 8 categories only (Kino highlighted in #E8EAED)
 * - Right pure #121417 content:
 *   - Top-right Search + Settings + Menu icons only
 *   - "Filmlər" heading directly above exact 5-column vertical poster grid (centered titles below posters)
 */
export const VodScreen: React.FC<VodScreenProps> = ({
  activeCategory,
  onSelectCategory,
  onNavigate,
  onOpenMenu,
  vodItems,
  watchlistIds,
  onToggleWatchlist,
  vodSources,
  initialSelectedVod = null,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<VodItem | null>(initialSelectedVod);
  const [playingStreamUrl, setPlayingStreamUrl] = useState<string | null>(null);
  const [playingTitle, setPlayingTitle] = useState('');

  const watchSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);

  const filtered = useMemo(() => {
    if (!query.trim()) return vodItems;
    const q = query.toLowerCase();
    return vodItems.filter(
      (v) => v.title.toLowerCase().includes(q) || v.genre.toLowerCase().includes(q)
    );
  }, [vodItems, query]);

  return (
    <div className="flex h-full w-full bg-[#121417] text-white overflow-hidden">
      <Sidebar
        activeCategory={activeCategory}
        activeScreen="vod"
        onSelectCategory={onSelectCategory}
        onNavigate={onNavigate}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#121417] overflow-y-auto px-7 pt-5 pb-8">
        {/* Top row matching Image 11 */}
        <div className="flex items-center justify-between gap-4 mb-5 shrink-0">
          <h1 className="text-[28px] font-semibold text-white">Filmlər</h1>

          <div className="flex items-center gap-2.5">
            {searchOpen ? (
              <div className="flex items-center gap-2 bg-[#1A1D21] border border-[#E8EAED] rounded-[5px] px-2.5 py-1 w-[220px]">
                <Search className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Film axtar..."
                  className="bg-transparent text-[13px] text-white placeholder-[#777] outline-none w-full"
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
            ) : (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setSearchOpen(true)}
                className="p-2 rounded-[5px] text-white hover:bg-[#252930]"
                aria-label="Axtarış"
              >
                <Search className="w-7 h-7" />
              </button>
            )}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('settings')}
              className="p-2 rounded-[5px] text-white hover:bg-[#252930]"
              aria-label="Parametrlər"
            >
              <Settings className="w-7 h-7" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={onOpenMenu}
              className="p-2 rounded-[5px] text-[#9AA0A6] hover:text-white hover:bg-[#252930]"
              aria-label="Bütün ekranlar"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Exact 5-column poster grid matching Image 11 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {filtered.map((item) => {
            const saved = watchSet.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-tv-focusable="true"
                onClick={() => setSelectedItem(item)}
                className="group flex flex-col focus-visible:outline-none text-center"
              >
                <div
                  className="relative w-full aspect-[2/3] rounded-[8px] overflow-hidden border border-[#31363F] group-hover:border-[#E8EAED] group-focus-visible:border-[#E8EAED] transition-colors flex flex-col items-center justify-center p-4"
                  style={{ backgroundColor: item.posterPalette[0] }}
                >
                  {item.posterUrl && (
                    <img
                      src={item.posterUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
                  {saved && (
                    <Bookmark className="w-5 h-5 text-[#E8EAED] fill-current absolute top-3 right-3 z-10" />
                  )}
                  {!item.posterUrl && (
                    <span className="relative z-10 text-[12px] uppercase tracking-wider text-white/55 font-medium">
                      {item.type === 'series' ? 'Serial' : 'Film'}
                    </span>
                  )}
                </div>
                <span className="mt-3 text-[16.5px] font-medium text-white truncate">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Configured source links tucked cleanly below the fold */}
        <section className="mt-10 pt-5 border-t border-[#1f1f1f]">
          <h2 className="text-[14px] font-medium text-[#9AA0A6] mb-3">
            Film və serial mənbələri
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {vodSources.map((src) => (
              <div
                key={src.id}
                className="px-4 py-3 rounded-[6px] bg-[#0e0e0e] border border-[#31363F] flex items-center justify-between gap-2"
              >
                <span className="text-[13.5px] font-medium text-white">{src.name}</span>
                <span className="text-[12px] text-[#9AA0A6]">
                  {src.configured && src.url ? 'Aktiv' : 'Təyin edilməyib'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {selectedItem && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[600px] max-h-[85vh] bg-[#1A1D21] border border-[#31363F] rounded-[8px] overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-[#31363F] flex items-start justify-between gap-4 bg-[#0a0a0a]">
              <div>
                <h3 className="text-[22px] font-bold text-white">{selectedItem.title}</h3>
                <p className="text-[13px] text-[#9AA0A6] mt-1">
                  {selectedItem.type === 'series' ? 'Serial' : 'Film'}
                  {selectedItem.year ? ` · ${selectedItem.year}` : ''}
                  {selectedItem.duration ? ` · ${selectedItem.duration}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded hover:bg-[#252930] text-[#E5E5E5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-5">
              <p className="text-[14px] text-[#D4D4D4] leading-relaxed">{selectedItem.synopsis}</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedItem.streamUrl) {
                      setPlayingTitle(selectedItem.title);
                      setPlayingStreamUrl(selectedItem.streamUrl);
                    } else {
                      onNavigate('xtream');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[14px] font-semibold"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {selectedItem.streamUrl ? 'İzlə' : 'Xtream qoş'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(selectedItem.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] text-white text-[14px]"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      watchSet.has(selectedItem.id) ? 'text-[#E8EAED] fill-current' : ''
                    }`}
                  />
                  {watchSet.has(selectedItem.id) ? 'Siyahıdadır' : 'Siyahıya əlavə et'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {playingStreamUrl && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col">
          <div className="px-5 py-3 bg-[#16181C] border-b border-[#31363F] flex items-center justify-between">
            <span className="text-[15px] font-semibold text-white">{playingTitle}</span>
            <button
              type="button"
              onClick={() => setPlayingStreamUrl(null)}
              className="px-4 py-1.5 rounded-[5px] bg-[#252930] border border-[#31363F] text-white text-[13px]"
            >
              Bağla
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <VideoPlayerEngine streamUrl={playingStreamUrl} title={playingTitle} />
          </div>
        </div>
      )}
    </div>
  );
};
