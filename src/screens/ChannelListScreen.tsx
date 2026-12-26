import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Heart,
  Loader2,
  Maximize2,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { Channel, StreamProbeResult } from '../types/iptv';
import { ChannelLogo } from '../components/ChannelLogo';

interface ChannelListScreenProps {
  title: string;
  subtitle: string;
  channels: Channel[];
  activeChannelId: string | null;
  favorites: string[];
  emptyMessage: string;
  onSelectAndPlay: (channel: Channel, fullscreen: boolean) => void;
  onToggleFavorite: (channelId: string) => void;
  onProbeChannel: (channel: Channel) => Promise<StreamProbeResult>;
}

export function ChannelListScreen({
  title,
  subtitle,
  channels,
  activeChannelId,
  favorites,
  emptyMessage,
  onSelectAndPlay,
  onToggleFavorite,
  onProbeChannel,
}: ChannelListScreenProps) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'playable' | 'unavailable'>('all');
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeMap, setProbeMap] = useState<Record<string, StreamProbeResult>>({});

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const ch of channels) set.add(ch.group);
    return Array.from(set);
  }, [channels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return channels.filter((ch) => {
      if (groupFilter !== 'ALL' && ch.group !== groupFilter) return false;
      if (statusFilter === 'playable' && (!ch.url || ch.availability === 'unavailable')) {
        return false;
      }
      if (statusFilter === 'unavailable' && ch.url && ch.availability !== 'unavailable') {
        return false;
      }
      if (
        q &&
        !ch.name.toLowerCase().includes(q) &&
        !ch.group.toLowerCase().includes(q) &&
        !ch.tvgId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [channels, groupFilter, statusFilter, search]);

  const handleProbe = async (ch: Channel) => {
    if (!ch.url || probingId) return;
    setProbingId(ch.id);
    try {
      const result = await onProbeChannel(ch);
      setProbeMap((prev) => ({ ...prev, [ch.id]: result }));
    } finally {
      setProbingId(null);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#121417] text-[#F1F3F5]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31363F] bg-[#16181C] px-5 py-3.5">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-[#F1F3F5]">{title}</h1>
          <p className="text-xs text-[#9AA0A6]">
            {subtitle} · <span className="font-mono-tabular">{filtered.length}</span> kanal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA0A6]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ad və ya ID ilə axtar..."
              className="h-9 w-52 rounded-md pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Qrup filtri"
            className="h-9 rounded-md px-3 text-xs"
          >
            <option value="ALL">Bütün qruplar</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'playable' | 'unavailable')
            }
            aria-label="Status filtri"
            className="h-9 rounded-md px-3 text-xs"
          >
            <option value="all">Bütün statuslar</option>
            <option value="playable">Yayımı olanlar</option>
            <option value="unavailable">Əlçatan olmayanlar</option>
          </select>
        </div>
      </header>

      {/* Channel Table / Rows */}
      <div className="flex-1 overflow-y-auto p-4">
        {filtered.length === 0 ? (
          <div className="tv-card mx-auto mt-12 flex max-w-md flex-col items-center gap-2 rounded-lg p-8 text-center">
            <AlertCircle className="h-8 w-8 text-[#6E757D]" />
            <p className="text-sm font-semibold text-[#F1F3F5]">Kanal tapılmadı</p>
            <p className="text-xs text-[#9AA0A6]">{emptyMessage}</p>
          </div>
        ) : (
          <div className="mx-auto max-w-6xl divide-y divide-[#252930] rounded-lg border border-[#31363F] bg-[#16181C]">
            {filtered.map((ch) => {
              const isSelected = activeChannelId === ch.id;
              const isFav = favorites.includes(ch.id);
              const probe = probeMap[ch.id];

              return (
                <div
                  key={ch.id}
                  data-selected={isSelected ? 'true' : 'false'}
                  className={`[content-visibility:auto] [contain-intrinsic-size:64px] flex flex-wrap items-center gap-3 px-4 py-2.5 transition-colors ${
                    isSelected ? 'bg-[#2D323B]' : 'hover:bg-[#1F2329]'
                  }`}
                >
                  <span className="font-mono-tabular w-7 shrink-0 text-right text-xs text-[#9AA0A6]">
                    {ch.number}
                  </span>
                  <ChannelLogo src={ch.logo} name={ch.name} size="md" />

                  <div className="min-w-[180px] flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#F1F3F5]">
                        {ch.name}
                      </span>
                      {ch.quality && (
                        <span className="font-mono-tabular text-[11px] text-[#64B5F6]">
                          {ch.quality}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9AA0A6]">
                      <span>{ch.group}</span>
                      <span aria-hidden="true">·</span>
                      {!ch.url || ch.availability === 'unavailable' ? (
                        <span className="inline-flex items-center gap-1 text-[#EF9A9A]">
                          <AlertCircle className="h-3 w-3" />
                          Əlçatan deyil
                        </span>
                      ) : ch.availability === 'needs-proxy' ? (
                        <span className="inline-flex items-center gap-1 text-[#FFD54F]">
                          <ShieldAlert className="h-3 w-3" />
                          Proksi / ExoPlayer
                        </span>
                      ) : ch.availability === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[#81C784]">
                          <CheckCircle2 className="h-3 w-3" />
                          Yoxlanılıb
                        </span>
                      ) : (
                        <span>Yoxlanılmayıb</span>
                      )}
                    </div>
                    {(probe || ch.availabilityNote) && (
                      <p
                        className={`mt-1 text-[11px] ${
                          probe
                            ? probe.ok
                              ? 'text-[#A5D6A7]'
                              : 'text-[#EF9A9A]'
                            : 'text-[#9AA0A6]'
                        }`}
                      >
                        {probe
                          ? `HTTP ${probe.status || '—'} · ${probe.latencyMs}ms · ${probe.reason}`
                          : ch.availabilityNote}
                      </p>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-label={isFav ? 'Sevimlilərdən sil' : 'Sevimlilərə əlavə et'}
                      className="tv-btn flex h-9 w-9 items-center justify-center rounded-md"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isFav ? 'fill-[#64B5F6] text-[#64B5F6]' : 'text-[#9AA0A6]'
                        }`}
                      />
                    </button>
                    {ch.url && (
                      <button
                        type="button"
                        disabled={probingId === ch.id}
                        onClick={() => handleProbe(ch)}
                        title="Axını yoxla"
                        className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
                      >
                        {probingId === ch.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#64B5F6]" />
                        ) : (
                          <Activity className="h-3.5 w-3.5 text-[#64B5F6]" />
                        )}
                        Yoxla
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectAndPlay(ch, false)}
                      className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Seç
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAndPlay(ch, true)}
                      className="tv-btn-primary inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      İzlə
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
