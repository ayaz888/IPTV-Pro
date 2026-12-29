import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Loader2,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import type { Channel, EpgData, EpgProgramme } from '../types/iptv';
import { formatClock, formatDurationMinutes, matchChannelToEpgId, normalizeGroupName } from '../lib/parsers';
import { ChannelLogo } from '../components/ChannelLogo';

interface EpgScreenProps {
  channels: Channel[];
  activeChannelId: string | null;
  epg: EpgData;
  onRefreshEpg: (url: string) => Promise<void>;
  onSelectChannel: (channel: Channel, fullscreen: boolean) => void;
}

const HOUR_WIDTH_PX = 240;
const HOURS_SHOWN = 6;

export function EpgScreen({
  channels,
  activeChannelId,
  epg,
  onRefreshEpg,
  onSelectChannel,
}: EpgScreenProps) {
  const [urlInput, setUrlInput] = useState(epg.sourceUrl || '');
  const [loading, setLoading] = useState(false);
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [selectedProg, setSelectedProg] = useState<{
    channel: Channel;
    programme: EpgProgramme;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setUrlInput(epg.sourceUrl || '');
  }, [epg.sourceUrl]);

  // Keep current-time indicator fresh every 30 seconds
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Anchor timeline start to 30 minutes before current half-hour
  const timelineStart = useMemo(() => {
    const d = new Date(nowMs);
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() >= 30 ? 30 : 0);
    return d.getTime() - 30 * 60 * 1000;
  }, [Math.floor(nowMs / (30 * 60 * 1000))]);

  const timelineEnd = timelineStart + HOURS_SHOWN * 60 * 60 * 1000;
  const totalWidth = HOURS_SHOWN * HOUR_WIDTH_PX;
  const nowOffsetPx = ((nowMs - timelineStart) / (timelineEnd - timelineStart)) * totalWidth;

  const groups = useMemo(() => {
    const s = new Set<string>();
    for (const ch of channels) s.add(normalizeGroupName(ch.group));
    return Array.from(s);
  }, [channels]);

  const visibleChannels = useMemo(() => {
    return groupFilter === 'ALL'
      ? channels
      : channels.filter((c) => normalizeGroupName(c.group) === groupFilter);
  }, [channels, groupFilter]);

  const timeSlots = useMemo(() => {
    const slots: number[] = [];
    for (let t = timelineStart; t < timelineEnd; t += 30 * 60 * 1000) {
      slots.push(t);
    }
    return slots;
  }, [timelineStart, timelineEnd]);

  const programmesByChannel = useMemo(() => {
    const map = new Map<string, EpgProgramme[]>();
    if (!epg.channels.length || !epg.programmes.length) return map;
    for (const ch of visibleChannels) {
      const epgId = matchChannelToEpgId(ch, epg.channels);
      if (!epgId) continue;
      const items = epg.programmes.filter(
        (p) => p.channelId === epgId && p.stop > timelineStart && p.start < timelineEnd
      );
      if (items.length) map.set(ch.id, items);
    }
    return map;
  }, [visibleChannels, epg, timelineStart, timelineEnd]);

  const matchedCount = programmesByChannel.size;

  const handleLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setLoading(true);
    try {
      await onRefreshEpg(urlInput.trim());
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#121417] text-[#F1F3F5]">
      {/* Header & EPG Source Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31363F] bg-[#16181C] px-5 py-3">
        <div>
          <h1 className="text-lg font-semibold text-[#F1F3F5]">TV Proqramı (EPG)</h1>
          <p className="text-xs text-[#9AA0A6]">
            {epg.lastUpdated
              ? `Son yenilənmə: ${new Date(epg.lastUpdated).toLocaleString('az-AZ')} · ${matchedCount}/${visibleChannels.length} kanal uyğunlaşdı`
              : 'Hələ real XMLTV proqram faylı yüklənməyib'}
          </p>
        </div>

        <form onSubmit={handleLoad} className="flex flex-wrap items-center gap-2">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Qrup filtri"
            className="h-9 rounded-md px-2.5 text-xs"
          >
            <option value="ALL">Bütün qruplar</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="XMLTV EPG URL (https://.../guide.xml)"
            className="h-9 w-64 rounded-md px-3 text-xs"
          />
          <button
            type="submit"
            disabled={loading || !urlInput.trim()}
            className="tv-btn-primary inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            EPG yenilə
          </button>
        </form>
      </header>

      {/* Error banner if EPG refresh failed */}
      {epg.lastError && (
        <div className="flex items-center gap-2 border-b border-[#69363C] bg-[#3A2326] px-5 py-2 text-xs text-[#FFD7D7]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{epg.lastError}</span>
        </div>
      )}

      {/* Selected Programme Detail Strip */}
      <div className="flex min-h-[76px] items-center justify-between gap-4 border-b border-[#31363F] bg-[#1A1D21] px-5 py-2.5">
        {selectedProg ? (
          <>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#64B5F6]">
                  {selectedProg.channel.name}
                </span>
                <span className="text-[#6E757D]">·</span>
                <span className="font-mono-tabular text-[#D0D5DC]">
                  {formatClock(selectedProg.programme.start)} –{' '}
                  {formatClock(selectedProg.programme.stop)}
                </span>
                <span className="text-[#6E757D]">·</span>
                <span className="text-[#9AA0A6]">
                  {formatDurationMinutes(
                    selectedProg.programme.start,
                    selectedProg.programme.stop
                  )}
                </span>
              </div>
              <p className="truncate text-sm font-semibold text-[#F1F3F5]">
                {selectedProg.programme.title}
              </p>
              {selectedProg.programme.desc && (
                <p className="line-clamp-1 text-xs text-[#9AA0A6]">
                  {selectedProg.programme.desc}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onSelectChannel(selectedProg.channel, true)}
              className="tv-btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Canlı izlə
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3 text-xs text-[#9AA0A6]">
            <CalendarClock className="h-4 w-4 shrink-0 text-[#64B5F6]" />
            <span>
              {epg.programmes.length > 0
                ? 'Təfərrüatları görmək üçün cədvəldən hər hansı bir proqramı seçin.'
                : 'Saxta proqram cədvəli göstərilmir. Real yayım proqramını görmək üçün XMLTV (.xml) mənbə ünvanını daxil edib "EPG yenilə" düyməsini sıxın.'}
            </span>
          </div>
        )}
      </div>

      {/* EPG Horizontal Grid */}
      <div className="flex-1 overflow-auto">
        <div className="min-w-max">
          {/* Time Ruler Row */}
          <div className="sticky top-0 z-20 flex border-b border-[#31363F] bg-[#16181C]">
            <div className="sticky left-0 z-30 flex h-10 w-[230px] shrink-0 items-center justify-between border-r border-[#31363F] bg-[#16181C] px-3 text-xs font-semibold text-[#D0D5DC]">
              <span>Kanal</span>
              <span className="font-mono-tabular text-[#64B5F6]">
                {formatClock(nowMs)}
              </span>
            </div>
            <div className="relative flex h-10" style={{ width: `${totalWidth}px` }}>
              {timeSlots.map((ts) => (
                <div
                  key={ts}
                  className="font-mono-tabular flex h-full shrink-0 items-center border-r border-[#252930] px-2 text-[11px] font-medium text-[#9AA0A6]"
                  style={{ width: `${HOUR_WIDTH_PX / 2}px` }}
                >
                  {formatClock(ts)}
                </div>
              ))}
              {nowOffsetPx >= 0 && nowOffsetPx <= totalWidth && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#64B5F6]"
                  style={{ left: `${nowOffsetPx}px` }}
                />
              )}
            </div>
          </div>

          {/* Channel Rows */}
          {visibleChannels.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#9AA0A6]">
              Aktiv kanal siyahısı boşdur.
            </div>
          ) : (
            visibleChannels.map((ch) => {
              const items = programmesByChannel.get(ch.id) || [];
              const isSelected = activeChannelId === ch.id;
              return (
                <div
                  key={ch.id}
                  className="flex h-[58px] border-b border-[#252930] bg-[#121417]"
                >
                  {/* Sticky Channel Cell */}
                  <button
                    type="button"
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => onSelectChannel(ch, false)}
                    onDoubleClick={() => onSelectChannel(ch, true)}
                    className={`tv-row sticky left-0 z-10 flex h-full w-[230px] shrink-0 items-center gap-2.5 border-r border-[#31363F] px-3 text-left ${
                      isSelected ? 'bg-[#2D323B]' : 'bg-[#16181C]'
                    }`}
                  >
                    <span className="font-mono-tabular w-5 shrink-0 text-right text-[11px] text-[#9AA0A6]">
                      {ch.number}
                    </span>
                    <ChannelLogo src={ch.logo} name={ch.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F1F3F5]">
                        {ch.name}
                      </p>
                      <p className="truncate text-[10px] text-[#9AA0A6]">{ch.group}</p>
                    </div>
                  </button>

                  {/* Timeline Programmes Track */}
                  <div
                    className="relative h-full bg-[#121417]"
                    style={{ width: `${totalWidth}px` }}
                  >
                    {nowOffsetPx >= 0 && nowOffsetPx <= totalWidth && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-[#64B5F6]/70"
                        style={{ left: `${nowOffsetPx}px` }}
                      />
                    )}
                    {items.length === 0 ? (
                      <div className="flex h-full items-center px-4 text-xs text-[#6E757D]">
                        {epg.programmes.length > 0
                          ? `EPG uyğunluğu tapılmadı (tvg-id: ${ch.tvgId || 'yoxdur'})`
                          : 'EPG məlumatı yoxdur'}
                      </div>
                    ) : (
                      items.map((p) => {
                        const clampedStart = Math.max(p.start, timelineStart);
                        const clampedStop = Math.min(p.stop, timelineEnd);
                        const leftPx =
                          ((clampedStart - timelineStart) / (timelineEnd - timelineStart)) *
                          totalWidth;
                        const widthPx = Math.max(
                          48,
                          ((clampedStop - clampedStart) / (timelineEnd - timelineStart)) *
                            totalWidth
                        );
                        const isLive = p.start <= nowMs && p.stop > nowMs;
                        const progress = isLive
                          ? ((nowMs - p.start) / (p.stop - p.start)) * 100
                          : 0;
                        const isFocusedProg = selectedProg?.programme.id === p.id;

                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setSelectedProg({ channel: ch, programme: p })
                            }
                            style={{
                              left: `${leftPx + 1}px`,
                              width: `${Math.max(40, widthPx - 2)}px`,
                            }}
                            className={`absolute top-1 bottom-1 flex flex-col justify-between overflow-hidden rounded border px-2.5 py-1 text-left transition-colors ${
                              isFocusedProg
                                ? 'border-[#64B5F6] bg-[#2D3B4E] text-[#FFFFFF]'
                                : isLive
                                  ? 'border-[#4A90E2]/70 bg-[#252E3B] text-[#F1F3F5]'
                                  : 'border-[#31363F] bg-[#1E2228] text-[#F1F3F5] hover:bg-[#252930]'
                            }`}
                          >
                            <span className="truncate text-xs font-medium">
                              {p.title}
                            </span>
                            <div className="space-y-1">
                              <span className="font-mono-tabular block text-[10px] text-[#9AA0A6]">
                                {formatClock(p.start)} – {formatClock(p.stop)}
                              </span>
                              {isLive && (
                                <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#31363F]">
                                  <div
                                    className="h-full bg-[#4A90E2]"
                                    style={{ width: `${progress}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
