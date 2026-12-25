import React, { useMemo, useState } from 'react';
import { ChevronDown, Menu, RefreshCw } from 'lucide-react';
import { CategoryId, Channel, EpgProgramme, ScreenId } from '../types/iptv';
import { Sidebar } from '../components/Sidebar';
import { ChannelLogo } from '../components/ChannelLogo';

interface EpgScreenProps {
  activeCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  channels: Channel[];
  programmes: EpgProgramme[];
  epgUrl: string;
  epgLastUpdated: string | null;
  epgLoading: boolean;
  epgError: string | null;
  onRefreshEpg: (url?: string) => void;
  onOpenChannel: (channel: Channel, fullscreen?: boolean) => void;
  clockText: string;
}

const SLOT_WIDTH = 310; // px per 30-min block
const SLOT_COUNT = 6;   // 3-hour window visible cleanly

function formatHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Image 02 exact layout:
 * - Left #16181C sidebar with logo + 8 categories only
 * - Right pure #121417 EPG grid:
 *   - Compact top bar: [Bu gün ▾] above channel column, 21:00 / 21:30 / 22:00... above timeline
 *   - Tight 50px rows: 001 | Logo | Channel Name | Current Programme (solid #E8EAED when focused) | Next Programme
 */
export const EpgScreen: React.FC<EpgScreenProps> = ({
  activeCategory,
  onSelectCategory,
  onNavigate,
  onOpenMenu,
  channels,
  programmes,
  epgUrl,
  epgLoading,
  epgError,
  onRefreshEpg,
  onOpenChannel,
}) => {
  const [dayOffset, setDayOffset] = useState(0);
  const [selectedChannelId, setSelectedChannelId] = useState<string>(channels[0]?.id || '');
  const [selectedProgId, setSelectedProgId] = useState<string | null>(null);
  const [epgModalOpen, setEpgModalOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(epgUrl);

  const visibleChannels = useMemo(() => {
    return activeCategory === 'all'
      ? channels
      : channels.filter((c) => c.categoryId === activeCategory);
  }, [channels, activeCategory]);

  const windowStartMs = useMemo(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() >= 30 ? 30 : 0, 0, 0);
    now.setDate(now.getDate() + dayOffset);
    return now.getTime();
  }, [dayOffset]);

  const windowEndMs = windowStartMs + SLOT_COUNT * 30 * 60 * 1000;

  const timeSlots = useMemo(() => {
    const arr: number[] = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      arr.push(windowStartMs + i * 30 * 60 * 1000);
    }
    return arr;
  }, [windowStartMs]);

  const nowMs = Date.now();
  const nowLinePercent =
    nowMs >= windowStartMs && nowMs <= windowEndMs
      ? ((nowMs - windowStartMs) / (windowEndMs - windowStartMs)) * 100
      : null;

  const progsByChannel = useMemo(() => {
    const map = new Map<string, EpgProgramme[]>();
    for (const p of programmes) {
      if (p.end <= windowStartMs || p.start >= windowEndMs) continue;
      const list = map.get(p.channelId) || [];
      list.push(p);
      map.set(p.channelId, list);
    }
    return map;
  }, [programmes, windowStartMs, windowEndMs]);

  const dayLabel =
    dayOffset === 0
      ? 'Bu gün'
      : dayOffset === 1
        ? 'Sabah'
        : dayOffset === -1
          ? 'Dünən'
          : new Date(windowStartMs).toLocaleDateString('az-AZ', {
              day: '2-digit',
              month: 'short',
            });

  return (
    <div className="flex h-full w-full bg-[#121417] text-white overflow-hidden">
      <Sidebar
        activeCategory={activeCategory}
        activeScreen="epg"
        onSelectCategory={onSelectCategory}
        onNavigate={onNavigate}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#121417] overflow-hidden">
        {/* Compact aligned EPG table matching Image 02 */}
        <div className="flex-1 overflow-auto relative">
          <div style={{ minWidth: `${310 + SLOT_COUNT * SLOT_WIDTH}px` }}>
            {/* Top Header row directly matching Image 02 */}
            <div className="sticky top-0 z-20 flex items-center bg-[#121417] border-b border-[#242424] h-[68px]">
              <div className="sticky left-0 z-30 w-[310px] shrink-0 px-5 bg-[#121417] border-r border-[#1a1a1a] flex items-center justify-between gap-2 h-full">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setDayOffset((d) => (d >= 2 ? 0 : d + 1))}
                  className="inline-flex items-center gap-2.5 px-4 py-2 rounded-[6px] bg-[#0e0e0e] border border-[#31363F] hover:border-[#E8EAED] text-[18px] font-medium text-white whitespace-nowrap"
                >
                  <span>{dayLabel}</span>
                  <ChevronDown className="w-5 h-5 text-[#9AA0A6]" />
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setEpgModalOpen(true)}
                    className="p-2 rounded-[4px] hover:bg-[#252930] text-[#9AA0A6] hover:text-white"
                    title="XMLTV EPG yenilə"
                    aria-label="XMLTV EPG yenilə"
                  >
                    <RefreshCw className={`w-5 h-5 ${epgLoading ? 'animate-spin text-[#E8EAED]' : ''}`} />
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={onOpenMenu}
                    className="p-2 rounded-[4px] hover:bg-[#252930] text-[#9AA0A6] hover:text-white"
                    title="Bütün ekranlar"
                    aria-label="Bütün ekranlar"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex relative h-full" style={{ width: `${SLOT_COUNT * SLOT_WIDTH}px` }}>
                {timeSlots.map((slot) => (
                  <div
                    key={slot}
                    style={{ width: `${SLOT_WIDTH}px` }}
                    className="shrink-0 px-5 flex items-center text-[19px] font-medium text-[#E5E5E5] border-r border-[#1c1c1c] tabular-nums"
                  >
                    {formatHHMM(slot)}
                  </div>
                ))}
                {nowLinePercent !== null && (
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-[#E8EAED] pointer-events-none"
                    style={{ left: `${nowLinePercent}%` }}
                  />
                )}
              </div>
            </div>

            {/* Channel & Programme rows matching Image 02 */}
            {visibleChannels.map((ch) => {
              const chProgs = progsByChannel.get(ch.id) || [];
              const isSelected = selectedChannelId === ch.id;

              return (
                <div
                  key={ch.id}
                  className="flex border-b border-[#1c1c1c] h-[76px]"
                >
                  {/* Sticky left channel info cell */}
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      if (isSelected) onOpenChannel(ch, true);
                      else setSelectedChannelId(ch.id);
                    }}
                    className={`sticky left-0 z-10 w-[310px] shrink-0 px-5 flex items-center gap-4 border-r border-[#1c1c1c] text-left transition-colors ${
                      isSelected ? 'bg-[#0e1014]' : 'bg-[#121417] hover:bg-[#1A1D21]'
                    }`}
                  >
                    <span className="font-mono text-[19px] text-[#E5E5E5] w-10 tabular-nums shrink-0">
                      {String(ch.number).padStart(3, '0')}
                    </span>
                    <ChannelLogo channel={ch} size="md" />
                    <span className="text-[18.5px] font-medium text-white truncate">
                      {ch.name}
                    </span>
                  </button>

                  {/* Timeline cells */}
                  <div
                    className="relative flex bg-[#121417]"
                    style={{ width: `${SLOT_COUNT * SLOT_WIDTH}px` }}
                  >
                    {nowLinePercent !== null && (
                      <div
                        className="absolute top-0 bottom-0 w-[2px] bg-[#E8EAED]/60 pointer-events-none z-10"
                        style={{ left: `${nowLinePercent}%` }}
                      />
                    )}

                    {chProgs.length === 0 ? (
                      <>
                        <button
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => {
                            if (isSelected) onOpenChannel(ch, true);
                            else setSelectedChannelId(ch.id);
                          }}
                          style={{ width: `${SLOT_WIDTH}px` }}
                          className={`shrink-0 h-full px-5 flex items-center text-[18px] text-left border-r border-[#1c1c1c] truncate transition-colors ${
                            isSelected
                              ? 'bg-[#E8EAED] text-[#121417] font-medium'
                              : 'bg-[#0c0c0c] text-[#D4D4D4] hover:bg-[#252930]'
                          }`}
                        >
                          <span className="truncate">
                            {epgUrl ? 'Məlumat yoxdur' : 'XMLTV yüklənməyib'}
                          </span>
                        </button>
                        <div className="flex-1 h-full px-5 flex items-center text-[17.5px] text-[#9A9A9A] bg-[#16181C]">
                          <span>{ch.group}</span>
                        </div>
                      </>
                    ) : (
                      chProgs.map((prog) => {
                        const clampedStart = Math.max(prog.start, windowStartMs);
                        const clampedEnd = Math.min(prog.end, windowEndMs);
                        const leftPct =
                          ((clampedStart - windowStartMs) / (windowEndMs - windowStartMs)) * 100;
                        const widthPct =
                          ((clampedEnd - clampedStart) / (windowEndMs - windowStartMs)) * 100;
                        const isFocused = selectedProgId === prog.id;

                        return (
                          <button
                            key={prog.id}
                            type="button"
                            data-tv-focusable="true"
                            onClick={() => {
                              setSelectedChannelId(ch.id);
                              setSelectedProgId(prog.id);
                            }}
                            onDoubleClick={() => onOpenChannel(ch, true)}
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.max(widthPct, 2)}%`,
                            }}
                            className={`absolute top-0 bottom-0 px-5 flex items-center justify-between gap-2 text-left border-r border-[#31363F] transition-colors overflow-hidden ${
                              isFocused
                                ? 'bg-[#E8EAED] text-[#121417] z-20 font-medium'
                                : 'bg-[#0c0c0c] text-[#E5E5E5] hover:bg-[#252930]'
                            }`}
                          >
                            <span className="text-[18px] truncate">{prog.title}</span>
                            <span
                              className={`text-[14px] tabular-nums shrink-0 ${
                                isFocused ? 'text-white/85' : 'text-[#9AA0A6]'
                              }`}
                            >
                              {formatHHMM(prog.start)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* XMLTV URL Modal (keeps main EPG grid completely clean and faithful to Image 02) */}
      {epgModalOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[460px] bg-[#1A1D21] border border-[#31363F] rounded-[8px] p-6 space-y-4">
            <h3 className="text-[18px] font-semibold text-white">XMLTV EPG ünvanı</h3>
            <p className="text-[13px] text-[#9AA0A6]">
              Saxta proqram vaxtları göstərilmir. Real EPG cədvəli üçün XMLTV fayl ünvanını daxil edin.
            </p>
            <input
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="https://example.com/epg.xml"
              className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] focus:border-[#E8EAED] text-[14px] text-white outline-none font-mono"
            />
            {epgError && <p className="text-[12.5px] text-[#ef4444]">{epgError}</p>}
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setEpgModalOpen(false)}
                className="px-4 py-2 rounded-[5px] hover:bg-[#252930] text-[#E5E5E5] text-[14px]"
              >
                Bağla
              </button>
              <button
                type="button"
                onClick={() => {
                  onRefreshEpg(draftUrl);
                  setEpgModalOpen(false);
                }}
                disabled={epgLoading}
                className="px-5 py-2 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[14px] font-semibold"
              >
                Yüklə
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
