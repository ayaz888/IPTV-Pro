import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Menu, Play, Search, Settings, X } from 'lucide-react';
import { CategoryId, ScreenId, VodItem, VodSourceConfig, XtreamAccount, VodEpisode } from '../types/iptv';
import { proxyFetch, fetchXtreamSeriesEpisodes } from '../lib/xtream';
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
  xtreamAccounts: XtreamAccount[];
  tmdbApiKey: string;
  initialSelectedVod?: VodItem | null;
}

/**
 * Image 11 exact layout:
 * - Left #080808 sidebar with logo + 8 categories only (Kino highlighted in #0878F9)
 * - Right pure #050505 content:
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
  xtreamAccounts,
  tmdbApiKey,
  initialSelectedVod = null,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<VodItem | null>(initialSelectedVod);
  const [playingStreamUrl, setPlayingStreamUrl] = useState<string | null>(null);
  const [playingTitle, setPlayingTitle] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'TR' | 'RU'>('all');
  const [episodes, setEpisodes] = useState<VodEpisode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState('');


  useEffect(() => {
    let cancelled = false;
    setEpisodes([]);
    setSelectedSeason(1);
    setEpisodesError('');
    if (!selectedItem || selectedItem.type !== 'series') return;
    const load = async () => {
      setEpisodesLoading(true);
      try {
        let list: VodEpisode[] = [];
        if (selectedItem.xtreamSeriesId && selectedItem.xtreamAccountId) {
          const account = xtreamAccounts.find((a) => a.id === selectedItem.xtreamAccountId);
          if (!account) throw new Error('Serialın Xtream hesabı tapılmadı.');
          list = await fetchXtreamSeriesEpisodes({
            serverUrl: account.serverUrl, username: account.username,
            password: account.password, seriesId: selectedItem.xtreamSeriesId,
          });
        } else if (selectedItem.tmdbId) {
          if (!tmdbApiKey.trim()) throw new Error('Mövsüm və seriya məlumatları üçün TMDB API açarını Parametrlərdə daxil edin.');
          const lang = selectedItem.language === 'RU' ? 'ru-RU' : 'tr-TR';
          const details = await proxyFetch(`https://api.themoviedb.org/3/tv/${selectedItem.tmdbId}?api_key=${encodeURIComponent(tmdbApiKey)}&language=${lang}`, 'json');
          if (!details.ok || !details.body) throw new Error(details.error || 'Mövsümlər yüklənmədi.');
          const info = JSON.parse(details.body) as { seasons?: Array<{ season_number: number }> };
          const seasons = (info.seasons || []).filter((s) => s.season_number > 0);
          const batches = await Promise.all(seasons.map(async (season) => {
            const response = await proxyFetch(`https://api.themoviedb.org/3/tv/${selectedItem.tmdbId}/season/${season.season_number}?api_key=${encodeURIComponent(tmdbApiKey)}&language=${lang}`, 'json');
            if (!response.ok || !response.body) return [];
            const data = JSON.parse(response.body) as { episodes?: Array<{ id:number; episode_number:number; name:string; overview?:string; still_path?:string|null; runtime?:number }> };
            return (data.episodes || []).map((ep) => ({
              id: `tmdb-ep:${ep.id}`, season: season.season_number, episode: ep.episode_number,
              title: ep.name, synopsis: ep.overview,
              duration: ep.runtime ? `${ep.runtime} dəq.` : undefined,
              stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : undefined,
            }));
          }));
          list = batches.flat();
        } else if (selectedItem.episodes?.length) list = selectedItem.episodes;
        else throw new Error('Seriya siyahısı üçün video provayderi qoşulmayıb.');
        if (!cancelled) setEpisodes(list);
      } catch (error) {
        if (!cancelled) setEpisodesError(error instanceof Error ? error.message : 'Seriyalar yüklənmədi.');
      } finally {
        if (!cancelled) setEpisodesLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [selectedItem, xtreamAccounts, tmdbApiKey]);

  const watchSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vodItems.filter((v) =>
      (languageFilter === 'all' || v.language === languageFilter) &&
      (!q || v.title.toLowerCase().includes(q) || v.genre.toLowerCase().includes(q))
    );
  }, [vodItems, query, languageFilter]);

  return (
    <div className="flex h-full w-full bg-[#050505] text-white overflow-hidden">
      <Sidebar
        activeCategory={activeCategory}
        activeScreen="vod"
        onSelectCategory={onSelectCategory}
        onNavigate={onNavigate}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#050505] overflow-y-auto px-7 pt-5 pb-8">
        {/* Top row matching Image 11 */}
        <div className="flex items-center justify-between gap-4 mb-5 shrink-0">
          <h1 className="text-[28px] font-semibold text-white">Filmlər və seriallar</h1>

          <div className="flex items-center gap-2.5">
            {searchOpen ? (
              <div className="flex items-center gap-2 bg-[#111111] border border-[#0878F9] rounded-[5px] px-2.5 py-1 w-[220px]">
                <Search className="w-4 h-4 text-[#A8A8A8] shrink-0" />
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
                  className="text-[#A8A8A8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setSearchOpen(true)}
                className="p-2 rounded-[5px] text-white hover:bg-[#171717]"
                aria-label="Axtarış"
              >
                <Search className="w-7 h-7" />
              </button>
            )}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('settings')}
              className="p-2 rounded-[5px] text-white hover:bg-[#171717]"
              aria-label="Parametrlər"
            >
              <Settings className="w-7 h-7" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={onOpenMenu}
              className="p-2 rounded-[5px] text-[#A8A8A8] hover:text-white hover:bg-[#171717]"
              aria-label="Bütün ekranlar"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-4 shrink-0">
          {([{ id: 'all', label: 'Hamısı' }, { id: 'TR', label: 'Türk' }, { id: 'RU', label: 'Rus' }] as const).map((item) => (
            <button key={item.id} type="button" data-tv-focusable="true" onClick={() => setLanguageFilter(item.id)}
              className={`px-4 py-2 rounded-[5px] text-[13px] font-medium border ${languageFilter === item.id ? 'bg-[#0878F9] border-[#0878F9] text-white' : 'bg-[#111] border-[#292929] text-[#bbb]'}`}>
              {item.label}
            </button>
          ))}
        </div>
        {/* Poster grid; metadata posters are populated from TMDB when an API key is configured. */}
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
                  className="relative w-full aspect-[2/3] rounded-[8px] overflow-hidden border border-[#292929] group-hover:border-[#0878F9] group-focus-visible:border-[#0878F9] transition-colors flex flex-col items-center justify-center p-4"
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
                    <Bookmark className="w-5 h-5 text-[#0878F9] fill-current absolute top-3 right-3 z-10" />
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
          <h2 className="text-[14px] font-medium text-[#A8A8A8] mb-3">
            Film və serial mənbələri
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {vodSources.map((src) => (
              <div
                key={src.id}
                className="px-4 py-3 rounded-[6px] bg-[#0e0e0e] border border-[#292929] flex items-center justify-between gap-2"
              >
                <span className="text-[13.5px] font-medium text-white">{src.name}</span>
                <span className="text-[12px] text-[#A8A8A8]">
                  {src.configured && src.url ? 'Aktiv' : 'Təyin edilməyib'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {selectedItem && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[600px] max-h-[85vh] bg-[#111111] border border-[#292929] rounded-[8px] overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-[#292929] flex items-start justify-between gap-4 bg-[#0a0a0a]">
              <div>
                <h3 className="text-[22px] font-bold text-white">{selectedItem.title}</h3>
                <p className="text-[13px] text-[#A8A8A8] mt-1">
                  {selectedItem.type === 'series' ? 'Serial' : 'Film'}
                  {selectedItem.year ? ` · ${selectedItem.year}` : ''}
                  {selectedItem.duration ? ` · ${selectedItem.duration}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded hover:bg-[#171717] text-[#E5E5E5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-5">
              <p className="text-[14px] text-[#D4D4D4] leading-relaxed">{selectedItem.synopsis}</p>

              {selectedItem.type === 'series' && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-[17px] font-semibold text-white">Mövsümlər və seriyalar</h4>
                    {episodes.length > 0 && <select value={selectedSeason} onChange={(e) => setSelectedSeason(Number(e.target.value))} className="bg-[#171717] border border-[#333] rounded px-3 py-2 text-white text-[13px]">
                      {Array.from(new Set(episodes.map((ep) => ep.season))).sort((a,b) => a-b).map((s) => <option key={s} value={s}>Mövsüm {s}</option>)}
                    </select>}
                  </div>
                  {episodesLoading && <p className="text-[13px] text-[#aaa]">Seriyalar yüklənir...</p>}
                  {episodesError && <p className="text-[13px] text-[#fbbf24]">{episodesError}</p>}
                  {!episodesLoading && episodes.filter((ep) => ep.season === selectedSeason).map((ep) => (
                    <div key={ep.id} className="flex items-center gap-3 p-2.5 rounded bg-[#191919] border border-[#292929]">
                      {ep.stillUrl && <img src={ep.stillUrl} alt="" loading="lazy" className="w-[92px] aspect-video object-cover rounded" />}
                      <div className="flex-1 min-w-0"><p className="text-[13px] font-semibold text-white">{ep.episode}. {ep.title}</p>{ep.duration && <p className="text-[11px] text-[#999]">{ep.duration}</p>}</div>
                      {ep.streamUrl ? <button type="button" data-tv-focusable="true" onClick={() => { setPlayingTitle(`${selectedItem.title} — ${ep.episode}. ${ep.title}`); setPlayingStreamUrl(ep.streamUrl!); }} className="px-3 py-2 rounded bg-[#0878F9] text-white text-[12px] font-semibold">İzlə</button> : <span className="text-[11px] text-[#888]">Video yoxdur</span>}
                    </div>
                  ))}
                  {episodes.length > 0 && !episodes.some((ep) => ep.streamUrl) && <p className="text-[12px] text-[#999]">Afişa və seriya məlumatları kataloqdan gəlir. Videonu izləmək üçün həmin seriyanın açıq və ya qoşulmuş yayım mənbəyi lazımdır.</p>}
                </section>
              )}


              {selectedItem.type === 'series' && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-[17px] font-semibold text-white">Mövsümlər və seriyalar</h4>
                    {episodes.length > 0 && (
                      <select value={selectedSeason} onChange={(e) => setSelectedSeason(Number(e.target.value))}
                        className="bg-[#171717] border border-[#333] rounded px-3 py-2 text-white text-[13px]">
                        {Array.from(new Set(episodes.map((ep) => ep.season))).sort((a,b) => a-b).map((season) => (
                          <option key={season} value={season}>Mövsüm {season}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  {episodesLoading && <p className="text-[13px] text-[#aaa]">Seriyalar yüklənir...</p>}
                  {episodesError && <p className="text-[13px] text-[#fbbf24]">{episodesError}</p>}
                  {!episodesLoading && episodes.length > 0 && (
                    <div className="max-h-[250px] overflow-y-auto space-y-2 pr-1">
                      {episodes.filter((ep) => ep.season === selectedSeason).map((ep) => (
                        <div key={ep.id} className="flex items-center gap-3 p-2.5 rounded bg-[#191919] border border-[#292929]">
                          {ep.stillUrl && <img src={ep.stillUrl} alt="" loading="lazy" className="w-[92px] aspect-video object-cover rounded" />}
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-white">{ep.episode}. {ep.title}</p>
                            {ep.duration && <p className="text-[11px] text-[#999]">{ep.duration}</p>}
                          </div>
                          {ep.streamUrl ? (
                            <button type="button" data-tv-focusable="true" onClick={() => {
                              setPlayingTitle(`${selectedItem.title} — ${ep.episode}. ${ep.title}`);
                              setPlayingStreamUrl(ep.streamUrl!);
                            }} className="px-3 py-2 rounded bg-[#0878F9] text-white text-[12px] font-semibold">İzlə</button>
                          ) : (
                            <span className="text-[11px] text-[#888]">Video mənbəyi yoxdur</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {!episodesLoading && !episodesError && episodes.length === 0 && (
                    <p className="text-[12px] text-[#999]">Seriya məlumatı tapılmadı.</p>
                  )}
                  {episodes.length > 0 && !episodes.some((ep) => ep.streamUrl) && (
                    <p className="text-[12px] text-[#999]">Burada seriya adları və afişaları göstərilir. Videonu izləmək üçün həmin seriyanı təqdim edən açıq və ya şəxsi yayım mənbəyi lazımdır.</p>
                  )}
                </section>
              )}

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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[5px] bg-[#0878F9] hover:bg-[#1a84ff] text-white text-[14px] font-semibold"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {selectedItem.streamUrl ? 'İzlə' : 'Xtream qoş'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(selectedItem.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white text-[14px]"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      watchSet.has(selectedItem.id) ? 'text-[#0878F9] fill-current' : ''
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
          <div className="px-5 py-3 bg-[#080808] border-b border-[#292929] flex items-center justify-between">
            <span className="text-[15px] font-semibold text-white">{playingTitle}</span>
            <button
              type="button"
              onClick={() => setPlayingStreamUrl(null)}
              className="px-4 py-1.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white text-[13px]"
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
