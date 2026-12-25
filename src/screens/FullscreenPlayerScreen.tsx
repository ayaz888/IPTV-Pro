import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  CalendarDays,
  Info,
  List,
  Maximize,
  MoreHorizontal,
  Pause,
  Play,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AspectRatioMode, Channel, EpgProgramme, ScreenId } from '../types/iptv';
import { ChannelLogo } from '../components/ChannelLogo';
import { PlaybackCapabilities, VideoPlayerEngine } from '../components/VideoPlayerEngine';

interface FullscreenPlayerScreenProps {
  channel: Channel | null;
  channels: Channel[];
  programmes: EpgProgramme[];
  isFavorite: boolean;
  aspectRatio: AspectRatioMode;
  onChangeAspectRatio: (mode: AspectRatioMode) => void;
  onToggleFavorite: (channelId: string) => void;
  onSwitchChannel: (channel: Channel) => void;
  onBack: () => void;
  onNavigate: (screen: ScreenId) => void;
  onStartQuickRecord: (channel: Channel) => void;
}

function formatHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Image 04 exact layout:
 * - Edge-to-edge black video viewport
 * - Top-right channel badge only
 * - Bottom 2-row dark OSD bar:
 *   Row 1: Logo | 001 | Channel Name & programme subtitle (left) | Time range (right)
 *   Row 2: Pause | Volume | straight #E8EAED bar | Info | CC | Audio | Aspect | More
 */
export const FullscreenPlayerScreen: React.FC<FullscreenPlayerScreenProps> = ({
  channel,
  channels,
  programmes,
  isFavorite,
  aspectRatio,
  onChangeAspectRatio,
  onToggleFavorite,
  onSwitchChannel,
  onBack,
  onNavigate,
  onStartQuickRecord,
}) => {
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume] = useState(0.85);
  const [showOsd, setShowOsd] = useState(false);
  const [channelOverlay, setChannelOverlay] = useState(false);
  const [overlayChannelIndex, setOverlayChannelIndex] = useState(0);
  const [openMenu, setOpenMenu] = useState<'none' | 'info' | 'cc' | 'audio' | 'aspect' | 'more'>('none');
  const [caps, setCaps] = useState<PlaybackCapabilities>({
    canSeek: false,
    seekableStart: 0,
    seekableEnd: 0,
    duration: 0,
    audioTracks: [],
    subtitleTracks: [],
    activeAudioTrack: -1,
    activeSubtitleTrack: -1,
    engine: 'none',
  });
  const hlsRef = useRef<Hls | null>(null);
  const osdTimerRef = useRef<number | null>(null);

  const revealOsd = () => {
    setShowOsd(true);
    if (osdTimerRef.current !== null) window.clearTimeout(osdTimerRef.current);
    osdTimerRef.current = window.setTimeout(() => {
      if (openMenu === 'none') setShowOsd(false);
    }, 6000);
  };

  useEffect(() => {
    revealOsd();
    return () => {
      if (osdTimerRef.current !== null) window.clearTimeout(osdTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, openMenu]);

  const currentIdx = useMemo(
    () => (channel ? channels.findIndex((c) => c.id === channel.id) : -1),
    [channel, channels]
  );

  const goRelative = (delta: number) => {
    if (!channels.length) return;
    const base = currentIdx >= 0 ? currentIdx : 0;
    onSwitchChannel(channels[(base + delta + channels.length) % channels.length]);
    revealOsd();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const isBack = ['Escape', 'Backspace', 'BrowserBack', 'GoBack'].includes(key);
      const isOk = ['Enter', 'NumpadEnter', 'Select', 'DPAD_CENTER'].includes(key);
      if (isBack) {
        e.preventDefault(); e.stopPropagation();
        if (channelOverlay) setChannelOverlay(false);
        else if (openMenu !== 'none') setOpenMenu('none');
        else if (showOsd) setShowOsd(false);
        else onBack();
        return;
      }
      if (channelOverlay) {
        if (key === 'ArrowUp' || key === 'PageUp') { e.preventDefault(); setOverlayChannelIndex((i) => Math.max(0, i - 1)); }
        else if (key === 'ArrowDown' || key === 'PageDown') { e.preventDefault(); setOverlayChannelIndex((i) => Math.min(channels.length - 1, i + 1)); }
        else if (isOk && channels[overlayChannelIndex]) { e.preventDefault(); e.stopPropagation(); onSwitchChannel(channels[overlayChannelIndex]); setChannelOverlay(false); revealOsd(); }
        return;
      }
      if (key === 'ArrowUp' || key === 'PageUp') { e.preventDefault(); e.stopPropagation(); goRelative(-1); return; }
      if (key === 'ArrowDown' || key === 'PageDown') { e.preventDefault(); e.stopPropagation(); goRelative(1); return; }
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        if (showOsd) { e.preventDefault();
          const items = Array.from(document.querySelectorAll<HTMLElement>('[data-player-control="true"]'));
          if (items.length) { const at = items.indexOf(document.activeElement as HTMLElement); items[(at + (key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]?.focus(); }
        } return;
      }
      if (isOk || key === ' ') {
        e.preventDefault(); e.stopPropagation();
        if (!showOsd) { revealOsd(); document.querySelector<HTMLElement>('[data-player-control="true"]')?.focus(); }
        else if (key === ' ') setPaused((p) => !p);
        else { const active = document.activeElement; if (active instanceof HTMLElement && active.matches('[data-player-control="true"]')) active.click(); else document.querySelector<HTMLElement>('[data-player-control="true"]')?.focus(); }
        return;
      }
      if (key === 'ChannelUp') { e.preventDefault(); goRelative(-1); }
      else if (key === 'ChannelDown') { e.preventDefault(); goRelative(1); }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMenu, currentIdx, channels.length, channelOverlay, overlayChannelIndex, showOsd]);

  const { currentProg, nextProg, progressPct } = useMemo(() => {
    if (!channel) return { currentProg: null, nextProg: null, progressPct: 0 };
    const now = Date.now();
    const list = programmes
      .filter((p) => p.channelId === channel.id)
      .sort((a, b) => a.start - b.start);
    const cur = list.find((p) => p.start <= now && p.end >= now) || null;
    const nxt = cur
      ? list.find((p) => p.start >= cur.end) || null
      : list.find((p) => p.start > now) || null;
    const pct = cur
      ? Math.min(100, Math.max(0, ((now - cur.start) / (cur.end - cur.start)) * 100))
      : 45;
    return { currentProg: cur, nextProg: nxt, progressPct: pct };
  }, [channel, programmes]);

  return (
    <div
      className="relative h-full w-full bg-black text-white overflow-hidden select-none"
      onMouseMove={revealOsd}
      onClick={() => {
        if (openMenu !== 'none') setOpenMenu('none');
        else setShowOsd((v) => !v);
      }}
    >
      <VideoPlayerEngine
        streamUrl={channel?.streamUrl}
        title={channel?.name || 'Kanal seçilməyib'}
        muted={muted}
        volume={volume}
        paused={paused}
        aspectRatio={aspectRatio}
        onCapabilities={setCaps}
        onHlsInstance={(h) => {
          hlsRef.current = h;
        }}
        onAddPlaylist={() => onNavigate('add-playlist')}
      />

      {/* Top-right channel badge matching Image 04 */}
      {channel && (
        <div
          className={`absolute top-6 right-7 flex items-center gap-2.5 bg-black/75 border border-[#31363F] rounded-[5px] px-3.5 py-1.5 transition-opacity ${
            showOsd ? 'opacity-100' : 'opacity-60'
          }`}
        >
          <span className="text-[17px] font-semibold tracking-tight text-white">{channel.name}</span>
          {channel.quality && (
            <span className="text-[13px] font-mono text-[#E8EAED]">{channel.quality}</span>
          )}
        </div>
      )}

      {channelOverlay && (
        <div className="absolute left-7 top-1/2 -translate-y-1/2 z-40 w-[min(420px,42vw)] max-h-[72vh] overflow-hidden rounded-[8px] border border-[#4A90E2] bg-[#121417]/95 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="px-5 py-3 border-b border-[#31363F] text-[18px] font-semibold text-white">Kanal siyahısı</div>
          <div className="max-h-[calc(72vh-56px)] overflow-y-auto p-2">
            {channels.map((item, index) => (
              <button key={item.id} type="button" data-player-menu-item="true" onMouseEnter={() => setOverlayChannelIndex(index)} onClick={() => { onSwitchChannel(item); setOverlayChannelIndex(index); setChannelOverlay(false); revealOsd(); }} className={'w-full flex items-center gap-3 rounded-[5px] px-3 py-2.5 text-left ' + (index === overlayChannelIndex ? 'bg-[#E8EAED] text-[#121417] ring-2 ring-[#64B5F6]' : 'text-white hover:bg-[#252930]')}>
                <span className="w-9 text-[13px] font-mono opacity-70">{String(item.number).padStart(3, '0')}</span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{item.name}</span>
                {item.id === channel?.id && <span className="text-[11px] font-semibold">CANLI</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popover menu */}
      {openMenu !== 'none' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-7 bottom-[174px] w-[300px] bg-[#1A1D21] border border-[#31363F] rounded-[6px] p-4 z-30"
        >
          {openMenu === 'info' && (
            <div className="space-y-2 text-[14px]">
              <div className="font-semibold pb-1.5 border-b border-[#31363F]">Məlumat</div>
              <div className="flex justify-between">
                <span className="text-[#9AA0A6]">Mühərrik</span>
                <span className="font-mono">{caps.engine}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA0A6]">Timeshift</span>
                <span>{caps.canSeek ? 'Aktiv' : 'Əlçatan deyil'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA0A6]">Audio trek</span>
                <span className="tabular-nums">{caps.audioTracks.length}</span>
              </div>
            </div>
          )}
          {openMenu === 'audio' && (
            <div className="space-y-1 text-[14px]">
              <div className="font-semibold pb-1.5 border-b border-[#31363F]">Audio</div>
              {caps.audioTracks.length === 0 ? (
                <p className="text-[#9AA0A6] py-1">Əlavə audio trek yoxdur.</p>
              ) : (
                caps.audioTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (hlsRef.current) hlsRef.current.audioTrack = t.id;
                      setOpenMenu('none');
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded ${
                      caps.activeAudioTrack === t.id ? 'bg-[#E8EAED]' : 'hover:bg-[#252930]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))
              )}
            </div>
          )}
          {openMenu === 'cc' && (
            <div className="space-y-1 text-[14px]">
              <div className="font-semibold pb-1.5 border-b border-[#31363F]">Altyazı</div>
              <button
                type="button"
                onClick={() => {
                  if (hlsRef.current) hlsRef.current.subtitleTrack = -1;
                  setOpenMenu('none');
                }}
                className={`w-full text-left px-3 py-1.5 rounded ${
                  caps.activeSubtitleTrack === -1 ? 'bg-[#E8EAED]' : 'hover:bg-[#252930]'
                }`}
              >
                Bağlı
              </button>
              {caps.subtitleTracks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (hlsRef.current) hlsRef.current.subtitleTrack = t.id;
                    setOpenMenu('none');
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded ${
                    caps.activeSubtitleTrack === t.id ? 'bg-[#E8EAED]' : 'hover:bg-[#252930]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          {openMenu === 'aspect' && (
            <div className="space-y-1 text-[14px]">
              <div className="font-semibold pb-1.5 border-b border-[#31363F]">Ekran nisbəti</div>
              {(['fit', 'fill', '16:9', '4:3'] as AspectRatioMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onChangeAspectRatio(m);
                    setOpenMenu('none');
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded ${
                    aspectRatio === m ? 'bg-[#E8EAED]' : 'hover:bg-[#252930]'
                  }`}
                >
                  {m === 'fit' ? 'Avto (Fit)' : m === 'fill' ? 'Doldur' : m}
                </button>
              ))}
            </div>
          )}
          {openMenu === 'more' && channel && (
            <div className="space-y-1 text-[14px]">
              <button
                type="button"
                onClick={() => {
                  onToggleFavorite(channel.id);
                  setOpenMenu('none');
                }}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                {isFavorite ? 'Sevimlilərdən çıxar' : 'Sevimlilərə əlavə et'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('epg')}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                TV Guide / EPG
              </button>
              <button
                type="button"
                onClick={() => { setOverlayChannelIndex(Math.max(0, currentIdx)); setChannelOverlay(true); revealOsd(); }}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                Kanal siyahısı
              </button>
              <button
                type="button"
                onClick={() => onNavigate('timeshift')}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                Timeshift
              </button>
              <button
                type="button"
                onClick={() => onNavigate('multiview')}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                Multiview
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartQuickRecord(channel);
                  onNavigate('recordings');
                }}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930]"
              >
                Yazıya al
              </button>
              <button
                type="button"
                onClick={onBack}
                className="w-full text-left px-3 py-2 rounded hover:bg-[#252930] text-[#9AA0A6]"
              >
                Geri qayıt
              </button>
            </div>
          )}
        </div>
      )}

      {/* Exact 2-row Bottom OSD matching Image 04 TV scale */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 bg-black/85 border-t border-[#31363F]/50 transition-opacity duration-200 ${
          showOsd ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {channel && (
          <div className="px-8 py-5 flex items-center justify-between gap-5">
            <div className="flex items-center gap-5 min-w-0">
              <ChannelLogo channel={channel} size="lg" />
              <div className="min-w-0">
                <div className="flex items-center gap-3.5">
                  <span className="font-mono text-[22px] text-[#E5E5E5] tabular-nums">
                    {String(channel.number).padStart(3, '0')}
                  </span>
                  <span className="text-[25px] font-semibold text-white truncate">
                    {channel.name}
                  </span>
                </div>
                <div className="text-[19px] text-[#D4D4D4] truncate mt-0.5">
                  {currentProg
                    ? `${currentProg.title}${nextProg ? ` · ${nextProg.title}` : ''}`
                    : channel.group}
                </div>
              </div>
            </div>

            <span className="text-[23px] text-[#E5E5E5] tabular-nums shrink-0">
              {currentProg
                ? `${formatHHMM(currentProg.start)} – ${formatHHMM(currentProg.end)}`
                : 'Canlı'}
            </span>
          </div>
        )}

        <div className="bg-black px-8 py-4 flex items-center gap-6">
          <button
            type="button"
            data-tv-focusable="true" data-player-control="true"
            onClick={() => setPaused((p) => !p)}
            className="p-1.5 text-white hover:text-[#E8EAED]"
            aria-label={paused ? 'Oynat' : 'Pauza'}
          >
            {paused ? <Play className="w-8 h-8 fill-current" /> : <Pause className="w-8 h-8 fill-current" />}
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setMuted((m) => !m)}
            className="p-1.5 text-white hover:text-[#E8EAED]"
            aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
          >
            {muted ? <VolumeX className="w-8 h-8" /> : <Volume2 className="w-8 h-8" />}
          </button>

          <div className="flex-1 h-[6px] bg-[#31363F] overflow-hidden">
            <div
              className="h-full bg-[#E8EAED]"
              style={{ width: `${currentProg ? progressPct : 55}%` }}
            />
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setOpenMenu((m) => (m === 'info' ? 'none' : 'info'))}
              className={`p-1.5 ${openMenu === 'info' ? 'text-[#E8EAED]' : 'text-white hover:text-[#E8EAED]'}`}
              aria-label="Məlumat"
            >
              <Info className="w-8 h-8" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setOpenMenu((m) => (m === 'cc' ? 'none' : 'cc'))}
              className={`p-1.5 ${openMenu === 'cc' ? 'text-[#E8EAED]' : 'text-white hover:text-[#E8EAED]'}`}
              aria-label="Altyazı"
            >
              <Subtitles className="w-8 h-8" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setOpenMenu((m) => (m === 'audio' ? 'none' : 'audio'))}
              className={`p-1.5 ${openMenu === 'audio' ? 'text-[#E8EAED]' : 'text-white hover:text-[#E8EAED]'}`}
              aria-label="Audio"
            >
              <Volume2 className="w-8 h-8" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setOpenMenu((m) => (m === 'aspect' ? 'none' : 'aspect'))}
              className={`p-1.5 ${openMenu === 'aspect' ? 'text-[#E8EAED]' : 'text-white hover:text-[#E8EAED]'}`}
              aria-label="Ekran nisbəti"
            >
              <Maximize className="w-8 h-8" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('epg')}
              className="inline-flex items-center gap-2 rounded-[5px] px-2.5 py-2 text-white hover:bg-[#252930] focus-visible:bg-[#E8EAED] focus-visible:text-[#121417]"
              aria-label="TV Guide / EPG"
              title="TV Guide / EPG"
            >
              <CalendarDays className="w-7 h-7" />
              <span className="text-[13px] font-medium">TV Guide</span>
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('channels')}
              className="inline-flex items-center gap-2 rounded-[5px] px-2.5 py-2 text-white hover:bg-[#252930] focus-visible:bg-[#E8EAED] focus-visible:text-[#121417]"
              aria-label="Kanal siyahısı"
              title="Kanal siyahısı"
            >
              <List className="w-7 h-7" />
              <span className="text-[13px] font-medium">Kanallar</span>
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setOpenMenu((m) => (m === 'more' ? 'none' : 'more'))}
              className={`p-1.5 ${openMenu === 'more' ? 'text-[#E8EAED]' : 'text-white hover:text-[#E8EAED]'}`}
              aria-label="Daha çox"
            >
              <MoreHorizontal className="w-8 h-8" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
