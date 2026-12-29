import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Heart,
  List,
  Maximize,
  MoreHorizontal,
  RefreshCw,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AppSettings,
  AspectRatioMode,
  Channel,
  EpgData,
  TrackOption,
} from '../types/iptv';
import { formatClock, matchChannelToEpgId } from '../lib/parsers';
import { ChannelLogo } from '../components/ChannelLogo';
import {
  VideoPlayerEngine,
  type VideoPlayerHandle,
} from '../components/VideoPlayerEngine';
import type { RemoteAction } from '../lib/remoteControl';

interface FullscreenPlayerScreenProps {
  channels: Channel[];
  activeChannel: Channel | null;
  favorites: string[];
  epg: EpgData;
  settings: AppSettings;
  remoteSignal: { action: RemoteAction; seq: number } | null;
  onSelectChannel: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenChannelList: () => void;
  onOpenEpg: () => void;
  onBack: () => void;
}

type PlayerOverlay = 'none' | 'audio' | 'subtitles' | 'more' | 'channelList';

const ASPECT_CYCLE: AspectRatioMode[] = ['contain', 'cover', 'fill', '16:9', '4:3'];
const ASPECT_LABELS: Record<AspectRatioMode, string> = {
  contain: 'Uyğun',
  cover: 'Doldur',
  fill: 'Dart',
  '16:9': '16:9',
  '4:3': '4:3',
};

const ALL_GROUPS = '__ALL__';
const FAVORITES_GROUP = '__FAVORITES__';
const CHANNEL_CATEGORIES = [
  'Kino',
  'Musiqi',
  'Xəbərlər',
  'İdman',
  'Cizgi filmi',
  'Təbiət',
  'Digər kanallar',
];

function getChannelCategory(channel: Channel): string {
  const value = `${channel.name} ${channel.group} ${channel.tvgId}`.toLocaleLowerCase();
  if (/(cartoon|kids|junior|nickelodeon|disney|cizgi|multfilm|анимац|детск)/i.test(value)) return 'Cizgi filmi';
  if (/(sport|sports|idman|futbol|football|match|arena|eurosport|bein|матч)/i.test(value)) return 'İdman';
  if (/(news|xəbər|xeber|cnn|bbc news|euronews|al jazeera|инфо|новост)/i.test(value)) return 'Xəbərlər';
  if (/(music|musıc|музык|muzik|mtv|vh1|clubbing|radio|hit tv)/i.test(value)) return 'Musiqi';
  if (/(nature|wild|animal|planet|discovery|nat geo|national geographic|təbiət|heyvan|животн|природ)/i.test(value)) return 'Təbiət';
  if (/(kino|cinema|movie|film|serial|tv1000|кино|фильм)/i.test(value)) return 'Kino';
  return 'Digər kanallar';
}

export function FullscreenPlayerScreen({
  channels,
  activeChannel,
  favorites,
  epg,
  settings,
  remoteSignal,
  onSelectChannel,
  onToggleFavorite,
  onUpdateSettings,
  onOpenChannelList: _onOpenChannelList,
  onOpenEpg,
  onBack,
}: FullscreenPlayerScreenProps) {
  const playerRef = useRef<VideoPlayerHandle | null>(null);
  const osdTimerRef = useRef<number | null>(null);
  const controlRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const overlayChannelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const moreItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const audioItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const subItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [osdVisible, setOsdVisible] = useState(true);
  const [overlay, setOverlay] = useState<PlayerOverlay>('none');
  const [focusedControlIdx, setFocusedControlIdx] = useState(0);
  const [selectedOverlayGroup, setSelectedOverlayGroup] = useState<string>(ALL_GROUPS);
  const [focusedChannelIdx, setFocusedChannelIdx] = useState(0);
  const [focusedSubMenuIdx, setFocusedSubMenuIdx] = useState(0);
  const [audioTracks, setAudioTracks] = useState<TrackOption[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<TrackOption[]>([]);
  const [status, setStatus] = useState<{
    playing: boolean;
    buffering: boolean;
    usingProxy: boolean;
    usingNative: boolean;
    error: string | null;
    resolution?: string | null;
  }>({
    playing: false,
    buffering: false,
    usingProxy: false,
    usingNative: false,
    error: null,
    resolution: null,
  });

  const activeIdx = useMemo(() => {
    if (!activeChannel) return -1;
    return channels.findIndex((c) => c.id === activeChannel.id);
  }, [channels, activeChannel]);

  const isFav = activeChannel ? favorites.includes(activeChannel.id) : false;

  const groupTabs = useMemo(() => {
    const names = new Set<string>();
    for (const ch of channels) names.add(ch.group);
    const preferred = ['Azərbaycan', 'Türkiyə', 'Rusiya'];
    const sorted = Array.from(names).sort((a, b) => {
      const ia = preferred.indexOf(a);
      const ib = preferred.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'az');
    });
    return [
      { id: ALL_GROUPS, label: 'Hamısı' },
      ...CHANNEL_CATEGORIES.map((category) => ({ id: `CATEGORY:${category}`, label: category })),
      { id: FAVORITES_GROUP, label: 'Sevimlilər' },
      ...sorted.map((g) => ({ id: g, label: g })),
    ];
  }, [channels]);

  const overlayChannels = useMemo(() => {
    if (selectedOverlayGroup === ALL_GROUPS) return channels;
    if (selectedOverlayGroup === FAVORITES_GROUP) {
      return channels.filter((channel) => favorites.includes(channel.id));
    }
    if (selectedOverlayGroup.startsWith('CATEGORY:')) {
      const category = selectedOverlayGroup.slice('CATEGORY:'.length);
      return channels.filter((channel) => getChannelCategory(channel) === category);
    }
    return channels.filter((c) => c.group === selectedOverlayGroup);
  }, [channels, selectedOverlayGroup, favorites]);

  const activeEpg = useMemo(() => {
    if (!activeChannel || !epg.programmes.length || !epg.channels.length) return null;
    const epgId = matchChannelToEpgId(activeChannel, epg.channels);
    if (!epgId) return null;
    const now = Date.now();
    const upcoming = epg.programmes.filter((p) => p.channelId === epgId && p.stop > now);
    const current = upcoming.find((p) => p.start <= now && p.stop > now);
    const next = current ? upcoming.find((p) => p.start >= current.stop) : upcoming[0];
    return { current, next };
  }, [activeChannel, epg]);

  const epgTitleByChannel = useMemo(() => {
    const map = new Map<string, string>();
    if (!epg.programmes.length || !epg.channels.length) return map;
    const now = Date.now();
    const currentByEpgId = new Map<string, string>();
    for (const programme of epg.programmes) {
      if (programme.start <= now && programme.stop > now && !currentByEpgId.has(programme.channelId)) {
        currentByEpgId.set(programme.channelId, programme.title);
      }
    }
    for (const ch of channels) {
      const epgId = matchChannelToEpgId(ch, epg.channels);
      const title = epgId ? currentByEpgId.get(epgId) : undefined;
      if (title) map.set(ch.id, title);
    }
    return map;
  }, [channels, epg]);

  const scheduleOsdHide = () => {
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    setOsdVisible(true);
    osdTimerRef.current = window.setTimeout(() => {
      setOsdVisible(false);
    }, 6000);
  };

  useEffect(() => {
    scheduleOsdHide();
    return () => {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    };
  }, [activeChannel?.id]);

  // Keep OSD open when a popup/menu overlay is open, hide cleanly after timeout when closed
  useEffect(() => {
    if (overlay !== 'none') {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      if (overlay === 'channelList') {
        setOsdVisible(false);
      } else {
        setOsdVisible(true);
      }
      setFocusedSubMenuIdx(0);
    }
  }, [overlay]);

  const openChannelListOverlay = () => {
    // Open directly on top of the playing channel, starting focused on the active channel
    const targetGroup = ALL_GROUPS;
    setSelectedOverlayGroup(targetGroup);
    const idx = activeChannel
      ? Math.max(0, channels.findIndex((c) => c.id === activeChannel.id))
      : 0;
    setFocusedChannelIdx(idx);
    setOverlay('channelList');
  };

  // Scroll focused channel row inside overlay into view smoothly
  useEffect(() => {
    if (overlay !== 'channelList') return;
    const el = overlayChannelRefs.current[focusedChannelIdx];
    if (el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }, [overlay, focusedChannelIdx, selectedOverlayGroup]);

  const switchRelative = (delta: -1 | 1) => {
    if (!channels.length) return;
    const current = activeIdx >= 0 ? activeIdx : 0;
    const nextIdx = (current + delta + channels.length) % channels.length;
    onSelectChannel(channels[nextIdx]);
    scheduleOsdHide();
  };

  const cycleAspectRatio = () => {
    const idx = ASPECT_CYCLE.indexOf(settings.aspectRatio);
    const next = ASPECT_CYCLE[(idx + 1) % ASPECT_CYCLE.length];
    onUpdateSettings({ aspectRatio: next });
    scheduleOsdHide();
  };

  const osdControls = useMemo(
    () => [
      {
        id: 'channels',
        label: 'Kanal Siyahısı',
        icon: List,
        onClick: openChannelListOverlay,
      },
      {
        id: 'epg',
        label: 'TV Proqramı',
        icon: CalendarClock,
        onClick: onOpenEpg,
      },
      {
        id: 'fav',
        label: isFav ? 'Sevimlidir' : 'Sevimli',
        icon: Heart,
        active: isFav,
        onClick: () => {
          if (activeChannel) onToggleFavorite(activeChannel.id);
        },
      },
      {
        id: 'aspect',
        label: `Nisbət: ${ASPECT_LABELS[settings.aspectRatio]}`,
        icon: Maximize,
        onClick: cycleAspectRatio,
      },
      {
        id: 'volume-down',
        label: 'Səsi azalt (−)',
        icon: Volume2,
        onClick: () => {
          onUpdateSettings({ volume: Math.max(0, Math.round((settings.volume - 0.1) * 100) / 100) });
          scheduleOsdHide();
        },
      },
      {
        id: 'volume-up',
        label: 'Səsi artır (+)',
        icon: Volume2,
        onClick: () => {
          onUpdateSettings({ volume: Math.min(1, Math.round((settings.volume + 0.1) * 100) / 100), muted: false });
          scheduleOsdHide();
        },
      },
      {
        id: 'audio',
        label: 'Səs trekləri',
        icon: settings.muted ? VolumeX : Volume2,
        onClick: () => setOverlay((o) => (o === 'audio' ? 'none' : 'audio')),
      },
      {
        id: 'subtitles',
        label: 'Altyazı',
        icon: Subtitles,
        onClick: () =>
          setOverlay((o) => (o === 'subtitles' ? 'none' : 'subtitles')),
      },
      {
        id: 'more',
        label: 'Daha çox',
        icon: MoreHorizontal,
        onClick: () => setOverlay((o) => (o === 'more' ? 'none' : 'more')),
      },
    ],
    [isFav, activeChannel, settings.aspectRatio, settings.muted, settings.volume, channels, onUpdateSettings]
  );

  const moreActions = useMemo(
    () => [
      {
        id: 'reload',
        label: 'Yayımı yenidən yüklə',
        icon: RefreshCw,
        accent: 'text-[#64B5F6]',
        onClick: () => {
          playerRef.current?.retry();
          setOverlay('none');
          scheduleOsdHide();
        },
      },
      {
        id: 'proxy',
        label: 'Proksi ilə yenidən sına',
        icon: RefreshCw,
        accent: 'text-[#FFD54F]',
        onClick: () => {
          playerRef.current?.retry(true);
          setOverlay('none');
          scheduleOsdHide();
        },
      },
      {
        id: 'mute',
        label: settings.muted ? 'Səsi aç' : 'Səsi bağla',
        icon: settings.muted ? Volume2 : VolumeX,
        accent: settings.muted ? 'text-[#64B5F6]' : 'text-[#EF9A9A]',
        onClick: () => {
          onUpdateSettings({ muted: !settings.muted });
          setOverlay('none');
          scheduleOsdHide();
        },
      },
      {
        id: 'list',
        label: 'Kanal siyahısı',
        icon: List,
        accent: 'text-[#64B5F6]',
        onClick: openChannelListOverlay,
      },
    ],
    [settings.muted, channels, activeChannel]
  );

  // Sync keyboard focus cleanly
  useEffect(() => {
    if (osdVisible && overlay === 'none') {
      controlRefs.current[focusedControlIdx]?.focus({ preventScroll: true });
    }
  }, [focusedControlIdx, osdVisible, overlay]);

  // Unified remote control handler dispatched exclusively from App.tsx
  const lastSeqRef = useRef<number>(-1);
  useEffect(() => {
    if (!remoteSignal || remoteSignal.seq === lastSeqRef.current) return;
    lastSeqRef.current = remoteSignal.seq;
    const { action } = remoteSignal;

    // 1. BACK always closes active overlay first, then hides OSD, then returns to previous screen
    if (action === 'BACK') {
      if (overlay !== 'none') {
        setOverlay('none');
        scheduleOsdHide();
        return;
      }
      if (osdVisible && !status.error) {
        setOsdVisible(false);
        if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
        return;
      }
      onBack();
      return;
    }

    // 2. Inside Channel List overlay (opened directly on top of the live playing channel)
    if (overlay === 'channelList') {
      if (action === 'UP') {
        if (overlayChannels.length) {
          setFocusedChannelIdx(
            (i) => (i - 1 + overlayChannels.length) % overlayChannels.length
          );
        }
        return;
      }
      if (action === 'DOWN') {
        if (overlayChannels.length) {
          setFocusedChannelIdx((i) => (i + 1) % overlayChannels.length);
        }
        return;
      }
      if (action === 'LEFT' || action === 'RIGHT') {
        const gIdx = Math.max(
          0,
          groupTabs.findIndex((g) => g.id === selectedOverlayGroup)
        );
        const delta = action === 'RIGHT' ? 1 : -1;
        const nextGroup = groupTabs[(gIdx + delta + groupTabs.length) % groupTabs.length];
        setSelectedOverlayGroup(nextGroup.id);
        setFocusedChannelIdx(0);
        return;
      }
      if (action === 'OK') {
        // Select the focused channel directly. Avoid DOM .click() dispatch,
        // which adds an unnecessary synthetic-event hop in Android WebView.
        const chosen = overlayChannels[focusedChannelIdx];
        if (chosen) {
          onSelectChannel(chosen);
          setOverlay('none');
          scheduleOsdHide();
        }
        return;
      }
      if (action === 'CHANNEL_LIST') {
        setOverlay('none');
        return;
      }
      return;
    }

    // 3. Inside Audio / Subtitles / More popup menus
    if (overlay === 'audio' || overlay === 'subtitles' || overlay === 'more') {
      const count =
        overlay === 'more'
          ? moreActions.length
          : overlay === 'audio'
            ? audioTracks.length + 1
            : subtitleTracks.length + 1;
      if (action === 'UP') {
        setFocusedSubMenuIdx((i) => (i - 1 + count) % count);
        return;
      }
      if (action === 'DOWN') {
        setFocusedSubMenuIdx((i) => (i + 1) % count);
        return;
      }
      if (action === 'OK') {
        if (overlay === 'more') {
          moreActions[focusedSubMenuIdx]?.onClick();
        } else if (overlay === 'audio') {
          if (focusedSubMenuIdx === 0) {
            onUpdateSettings({ muted: !settings.muted });
            setOverlay('none');
            scheduleOsdHide();
          } else {
            const track = audioTracks[focusedSubMenuIdx - 1];
            if (track) {
              playerRef.current?.selectAudioTrack(track.id);
              setOverlay('none');
              scheduleOsdHide();
            }
          }
        } else if (overlay === 'subtitles') {
          if (focusedSubMenuIdx === 0) {
            playerRef.current?.selectSubtitleTrack(-1);
            setOverlay('none');
            scheduleOsdHide();
          } else {
            const track = subtitleTracks[focusedSubMenuIdx - 1];
            if (track) {
              playerRef.current?.selectSubtitleTrack(track.id);
              setOverlay('none');
              scheduleOsdHide();
            }
          }
        }
        return;
      }
      return;
    }

    // 4. Watching live fullscreen (no overlay open)
    if (action === 'CH_UP' || action === 'UP') {
      switchRelative(-1);
      return;
    }
    if (action === 'CH_DOWN' || action === 'DOWN') {
      switchRelative(1);
      return;
    }

    if (action === 'OK') {
      // Pressing OK when bottom bar is hidden reveals the bottom controls
      if (!osdVisible) {
        setFocusedControlIdx(0);
        scheduleOsdHide();
        return;
      }
      // Pressing OK when bottom bar is visible activates the focused control
      osdControls[focusedControlIdx]?.onClick();
      if (osdControls[focusedControlIdx]?.id !== 'channels') {
        scheduleOsdHide();
      }
      return;
    }

    if (action === 'LEFT') {
      if (!osdVisible) {
        scheduleOsdHide();
        return;
      }
      setFocusedControlIdx((i) => (i - 1 + osdControls.length) % osdControls.length);
      scheduleOsdHide();
      return;
    }

    if (action === 'RIGHT') {
      if (!osdVisible) {
        scheduleOsdHide();
        return;
      }
      setFocusedControlIdx((i) => (i + 1) % osdControls.length);
      scheduleOsdHide();
      return;
    }

    if (action === 'GUIDE') {
      onOpenEpg();
      return;
    }
    if (action === 'CHANNEL_LIST') {
      openChannelListOverlay();
      return;
    }
    if (action === 'FAVORITE' && activeChannel) {
      onToggleFavorite(activeChannel.id);
      scheduleOsdHide();
      return;
    }
    if (action === 'ASPECT') {
      cycleAspectRatio();
      return;
    }
    if (action === 'MUTE') {
      onUpdateSettings({ muted: !settings.muted });
      scheduleOsdHide();
      return;
    }
    if (action === 'PLAY_PAUSE') {
      playerRef.current?.togglePlayPause();
      scheduleOsdHide();
      return;
    }
    if (action === 'INFO') {
      scheduleOsdHide();
    }
  }, [remoteSignal]);

  const nowTs = Date.now();
  const progressPct = activeEpg?.current
    ? Math.max(
        0,
        Math.min(
          100,
          ((nowTs - activeEpg.current.start) /
            (activeEpg.current.stop - activeEpg.current.start)) *
            100
        )
      )
    : 0;

  // Expose transparent WebView background when native Android Media3 ExoPlayer renders behind the OSD
  useEffect(() => {
    if (!status.usingNative) return;
    document.documentElement.setAttribute('data-native-fullscreen', 'true');
    return () => {
      document.documentElement.removeAttribute('data-native-fullscreen');
    };
  }, [status.usingNative]);

  return (
    <div
      className="native-transparent-layer relative h-screen w-screen overflow-hidden bg-[#0B0D10] text-[#F1F3F5]"
      onClick={() => {
        if (overlay !== 'none') {
          setOverlay('none');
          scheduleOsdHide();
          return;
        }
        if (!osdVisible) {
          scheduleOsdHide();
        }
      }}
    >
      {/* Fullscreen Live Video Layer (stays playing continuously under all overlays) */}
      <VideoPlayerEngine
        ref={playerRef}
        channel={activeChannel}
        engineMode={settings.playbackEngine}
        aspectRatio={settings.aspectRatio}
        autoFallbackToProxy={settings.autoFallbackToProxy}
        muted={settings.muted}
        volume={settings.volume}
        fullscreen
        onTracksChange={(audio, subs) => {
          setAudioTracks(audio);
          setSubtitleTracks(subs);
        }}
        onStatusChange={setStatus}
      />

      {/* Minimal Top-Right Status Badge (no Back button, no Up/Down arrow buttons) */}
      <div
        className={`pointer-events-none absolute top-0 right-0 z-20 flex items-center gap-3 rounded-bl-lg bg-gradient-to-bl from-black/75 via-black/40 to-transparent px-5 py-3 transition-opacity duration-200 ${
          osdVisible && overlay === 'none' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {status.resolution && (
          <span className="font-mono-tabular text-xs font-medium text-[#E4E7EB]">
            {status.resolution}
          </span>
        )}
        <span className="font-mono-tabular text-xs text-[#C4C9D0]">
          {status.usingNative
            ? 'ExoPlayer'
            : status.usingProxy
              ? 'Proksi'
              : 'Birbaşa'}
        </span>
        <span className="font-mono-tabular text-sm font-semibold text-[#F1F3F5]">
          {formatClock(nowTs)}
        </span>
      </div>

      {/* Bottom OSD Control Bar — appears when OK is pressed or channel switches */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/78 to-transparent px-6 pt-12 pb-5 transition-opacity duration-200 ${
          osdVisible && overlay !== 'channelList'
            ? 'opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto max-w-6xl space-y-3.5">
          {/* Active Channel + EPG Summary */}
          {activeChannel && (
            <div className="flex items-center gap-4">
              <ChannelLogo src={activeChannel.logo} name={activeChannel.name} size="lg" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-sm font-semibold text-[#64B5F6]">
                    {activeChannel.number}
                  </span>
                  <h1 className="truncate text-xl font-semibold text-[#F1F3F5]">
                    {activeChannel.name}
                  </h1>
                  <span className="text-xs text-[#B8BEC6]">· {activeChannel.group}</span>
                </div>
                {activeEpg?.current ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#E1E5EA]">
                      <span className="truncate font-medium">
                        {activeEpg.current.title}
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[#B8BEC6]">
                        {formatClock(activeEpg.current.start)} –{' '}
                        {formatClock(activeEpg.current.stop)}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#31363F]">
                      <div
                        className="h-full bg-[#4A90E2]"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#B8BEC6]">
                    {activeEpg?.next
                      ? `Növbəti: ${formatClock(activeEpg.next.start)} · ${activeEpg.next.title}`
                      : activeChannel.availabilityNote || 'Canlı yayım'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {osdControls.map((ctrl, idx) => {
              const Icon = ctrl.icon;
              return (
                <button
                  key={ctrl.id}
                  ref={(el) => {
                    controlRefs.current[idx] = el;
                  }}
                  type="button"
                  data-tv-focused={
                    osdVisible && overlay === 'none' && focusedControlIdx === idx
                      ? 'true'
                      : 'false'
                  }
                  onFocus={() => setFocusedControlIdx(idx)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFocusedControlIdx(idx);
                    ctrl.onClick();
                  }}
                  className="tv-btn inline-flex h-10 items-center gap-2 rounded-md bg-[#1E2228]/95 px-3.5 text-xs font-medium whitespace-nowrap text-[#F1F3F5]"
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      ctrl.active
                        ? 'fill-[#64B5F6] text-[#64B5F6]'
                        : 'text-[#64B5F6]'
                    }`}
                  />
                  {ctrl.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* In-Player Channel List Overlay — stays directly on top of the playing live channel */}
      {overlay === 'channelList' && (
        <div
          className="absolute inset-y-0 left-0 z-30 flex w-full max-w-[390px] flex-col border-r border-[#31363F] bg-[#121417]/92 shadow-2xl backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Overlay Header */}
          <div className="flex h-13 shrink-0 items-center justify-between border-b border-[#31363F] px-4">
            <div className="flex items-center gap-2">
              <List className="h-4 w-4 text-[#64B5F6]" />
              <span className="text-sm font-semibold text-[#F1F3F5]">
                Kanal Siyahısı
              </span>
              <span className="font-mono-tabular text-xs text-[#9AA0A6]">
                {overlayChannels.length}
              </span>
            </div>
            <span className="text-[11px] text-[#9AA0A6]">OK: dəyiş · Back: bağla</span>
          </div>

          {/* Group Filter Strip */}
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#31363F] bg-[#16181C]/90 px-3 py-2">
            {groupTabs.map((tab) => {
              const isGroupActive = tab.id === selectedOverlayGroup;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedOverlayGroup(tab.id);
                    setFocusedChannelIdx(0);
                  }}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    isGroupActive
                      ? 'border border-[#64B5F6] bg-[#2D3B4E] text-[#FFFFFF]'
                      : 'border border-transparent bg-[#22262D] text-[#D0D5DC] hover:bg-[#2D323B]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Channel Rows (UP/DOWN navigates, OK switches channel right over video) */}
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {overlayChannels.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#9AA0A6]">
                Bu qrupda kanal yoxdur.
              </p>
            ) : (
              overlayChannels.map((ch, idx) => {
                const isPlaying = ch.id === activeChannel?.id;
                const isFocused = idx === focusedChannelIdx;
                const isChFav = favorites.includes(ch.id);
                const progTitle = epgTitleByChannel.get(ch.id);
                return (
                  <button
                    key={ch.id}
                    ref={(el) => {
                      overlayChannelRefs.current[idx] = el;
                    }}
                    type="button"
                    data-selected={isPlaying ? 'true' : 'false'}
                    data-tv-focused={isFocused ? 'true' : 'false'}
                    onMouseEnter={() => setFocusedChannelIdx(idx)}
                    onFocus={() => setFocusedChannelIdx(idx)}
                    onClick={() => {
                      onSelectChannel(ch);
                      setOverlay('none');
                      scheduleOsdHide();
                    }}
                    className={`tv-row flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left ${
                      isFocused
                        ? 'border-[#64B5F6] bg-[#2C3B4E] text-[#FFFFFF] ring-2 ring-[#64B5F6]'
                        : isPlaying
                          ? 'border-[#4A90E2]/55 bg-[#252B35] text-[#F1F3F5]'
                          : 'text-[#F1F3F5]'
                    }`}
                  >
                    <span
                      className={`font-mono-tabular w-6 shrink-0 text-right text-[11px] ${
                        isPlaying || isFocused ? 'text-[#64B5F6]' : 'text-[#9AA0A6]'
                      }`}
                    >
                      {ch.number}
                    </span>
                    <ChannelLogo src={ch.logo} name={ch.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-medium">
                          {ch.name}
                        </span>
                        {isChFav && (
                          <Heart className="h-3 w-3 shrink-0 fill-[#64B5F6] text-[#64B5F6]" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#9AA0A6]">
                        {progTitle || ch.group}
                      </p>
                    </div>
                    {isPlaying && (
                      <span className="shrink-0 text-[10px] font-semibold text-[#64B5F6]">
                        Yayım
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Audio Track Menu */}
      {overlay === 'audio' && (
        <div
          className="absolute right-6 bottom-28 z-30 w-72 rounded-lg border border-[#31363F] bg-[#1A1D21]/96 p-3 text-[#F1F3F5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="mb-2 border-b border-[#31363F] pb-2 text-xs font-semibold text-[#F1F3F5]">
            Səs trekləri
          </h2>
          <div className="space-y-1">
            <button
              ref={(el) => {
                audioItemRefs.current[0] = el;
              }}
              type="button"
              data-tv-focused={focusedSubMenuIdx === 0 ? 'true' : 'false'}
              onMouseEnter={() => setFocusedSubMenuIdx(0)}
              onClick={() => {
                onUpdateSettings({ muted: !settings.muted });
                setOverlay('none');
                scheduleOsdHide();
              }}
              className="tv-row flex h-9 w-full items-center justify-between rounded px-2.5 text-xs"
            >
              <span>{settings.muted ? 'Səsi aç' : 'Səsi bağla'}</span>
              {settings.muted && <span className="text-[#EF9A9A]">Sönülü</span>}
            </button>
            {audioTracks.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[#9AA0A6]">
                Əlavə səs treki aşkarlanmadı.
              </p>
            ) : (
              audioTracks.map((t, idx) => (
                <button
                  key={t.id}
                  ref={(el) => {
                    audioItemRefs.current[idx + 1] = el;
                  }}
                  type="button"
                  data-selected={t.active ? 'true' : 'false'}
                  data-tv-focused={focusedSubMenuIdx === idx + 1 ? 'true' : 'false'}
                  onMouseEnter={() => setFocusedSubMenuIdx(idx + 1)}
                  onClick={() => {
                    playerRef.current?.selectAudioTrack(t.id);
                    setOverlay('none');
                    scheduleOsdHide();
                  }}
                  className="tv-row flex h-9 w-full items-center justify-between rounded px-2.5 text-xs"
                >
                  <span className="truncate">{t.label}</span>
                  {t.active && <span className="text-[#64B5F6]">Aktiv</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Subtitle Track Menu */}
      {overlay === 'subtitles' && (
        <div
          className="absolute right-6 bottom-28 z-30 w-72 rounded-lg border border-[#31363F] bg-[#1A1D21]/96 p-3 text-[#F1F3F5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="mb-2 border-b border-[#31363F] pb-2 text-xs font-semibold text-[#F1F3F5]">
            Altyazılar
          </h2>
          <div className="space-y-1">
            <button
              ref={(el) => {
                subItemRefs.current[0] = el;
              }}
              type="button"
              data-tv-focused={focusedSubMenuIdx === 0 ? 'true' : 'false'}
              onMouseEnter={() => setFocusedSubMenuIdx(0)}
              onClick={() => {
                playerRef.current?.selectSubtitleTrack(-1);
                setOverlay('none');
                scheduleOsdHide();
              }}
              className="tv-row flex h-9 w-full items-center justify-between rounded px-2.5 text-xs"
            >
              <span>Altyazını söndür</span>
            </button>
            {subtitleTracks.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[#9AA0A6]">
                Bu yayımda altyazı treki mövcud deyil.
              </p>
            ) : (
              subtitleTracks.map((t, idx) => (
                <button
                  key={t.id}
                  ref={(el) => {
                    subItemRefs.current[idx + 1] = el;
                  }}
                  type="button"
                  data-selected={t.active ? 'true' : 'false'}
                  data-tv-focused={focusedSubMenuIdx === idx + 1 ? 'true' : 'false'}
                  onMouseEnter={() => setFocusedSubMenuIdx(idx + 1)}
                  onClick={() => {
                    playerRef.current?.selectSubtitleTrack(t.id);
                    setOverlay('none');
                    scheduleOsdHide();
                  }}
                  className="tv-row flex h-9 w-full items-center justify-between rounded px-2.5 text-xs"
                >
                  <span className="truncate">{t.label}</span>
                  {t.active && <span className="text-[#64B5F6]">Aktiv</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* More Options Menu */}
      {overlay === 'more' && (
        <div
          className="absolute right-6 bottom-28 z-30 w-72 rounded-lg border border-[#31363F] bg-[#1A1D21]/96 p-3 text-[#F1F3F5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="mb-2 border-b border-[#31363F] pb-2 text-xs font-semibold text-[#F1F3F5]">
            Əlavə seçimlər
          </h2>
          <div className="space-y-1">
            {moreActions.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    moreItemRefs.current[idx] = el;
                  }}
                  type="button"
                  data-tv-focused={focusedSubMenuIdx === idx ? 'true' : 'false'}
                  onMouseEnter={() => setFocusedSubMenuIdx(idx)}
                  onClick={item.onClick}
                  className="tv-row flex h-9 w-full items-center gap-2 rounded px-2.5 text-xs"
                >
                  <Icon className={`h-3.5 w-3.5 ${item.accent}`} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
