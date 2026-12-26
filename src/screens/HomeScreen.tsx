import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Heart,
  List,
  Maximize2,
  Play,
  Search,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AppSettings,
  Channel,
  EpgData,
  EpgProgramme,
} from '../types/iptv';
import { formatClock, matchChannelToEpgId, normalizeGroupName } from '../lib/parsers';
import { ChannelLogo } from '../components/ChannelLogo';
import { VideoPlayerEngine } from '../components/VideoPlayerEngine';

interface HomeScreenProps {
  channels: Channel[];
  activeChannel: Channel | null;
  favorites: string[];
  recentIds: string[];
  epg: EpgData;
  settings: AppSettings;
  onSelectChannel: (channel: Channel) => void;
  onOpenFullscreen: (channel?: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
  onToggleMute: () => void;
  onOpenChannelList: () => void;
  onOpenEpg: () => void;
  onOpenPlaylists: () => void;
}

const ALL_GROUP = '__ALL__';
const FAV_GROUP = '__FAV__';
const REC_GROUP = '__REC__';

function AvailabilityTag({ channel }: { channel: Channel }) {
  if (!channel.url || channel.availability === 'unavailable') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EF9A9A]">
        <AlertCircle className="h-3 w-3 shrink-0" />
        Əlçatan deyil
      </span>
    );
  }
  if (channel.availability === 'needs-proxy') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FFD54F]">
        <ShieldAlert className="h-3 w-3 shrink-0" />
        Proksi / ExoPlayer
      </span>
    );
  }
  if (channel.availability === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#81C784]">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        Yoxlanılıb
      </span>
    );
  }
  return <span className="text-[11px] text-[#9AA0A6]">Yoxlanılmayıb</span>;
}

export function HomeScreen({
  channels,
  activeChannel,
  favorites,
  recentIds,
  epg,
  settings,
  onSelectChannel,
  onOpenFullscreen,
  onToggleFavorite,
  onToggleMute,
  onOpenChannelList,
  onOpenEpg,
  onOpenPlaylists,
}: HomeScreenProps) {
  const [selectedGroup, setSelectedGroup] = useState<string>('Azərbaycan');
  const [search, setSearch] = useState('');
  const [playerStatus, setPlayerStatus] = useState<{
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

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ch of channels) {
      const groupName = normalizeGroupName(ch.group);
      counts.set(groupName, (counts.get(groupName) || 0) + 1);
    }
    const preferredOrder = ['Azərbaycan', 'Türkiyə', 'Rusiya'];
    const sortedNames = Array.from(counts.keys()).sort((a, b) => {
      const ia = preferredOrder.indexOf(a);
      const ib = preferredOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'az');
    });
    return sortedNames.map((name) => ({ name, count: counts.get(name) || 0 }));
  }, [channels]);

  const categoryGroups = useMemo(() => {
    const order = ['Kino', 'Musiqi', 'Xəbərlər', 'İdman', 'Cizgi filmi', 'Təbiət', 'Əyləncə', 'Digər kanallar'];
    const counts = new Map<string, number>();
    for (const ch of channels) {
      const category = ch.category || 'Digər kanallar';
      counts.set(category, (counts.get(category) || 0) + 1);
    }
    return order.filter((name) => counts.has(name)).map((name) => ({ name, count: counts.get(name) || 0 }));
  }, [channels]);

  const effectiveGroup = useMemo(() => {
    if (selectedGroup === ALL_GROUP || selectedGroup === FAV_GROUP || selectedGroup === REC_GROUP) {
      return selectedGroup;
    }
    if (groups.some((g) => g.name === selectedGroup) || categoryGroups.some((g) => g.name === selectedGroup)) return selectedGroup;
    return ALL_GROUP;
  }, [selectedGroup, groups, categoryGroups]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return channels.filter((ch) => {
      if (effectiveGroup === FAV_GROUP && !favorites.includes(ch.id)) return false;
      if (effectiveGroup === REC_GROUP && !recentIds.includes(ch.id)) return false;
      if (
        effectiveGroup !== ALL_GROUP &&
        effectiveGroup !== FAV_GROUP &&
        effectiveGroup !== REC_GROUP
      ) {
        const isCountryGroup = groups.some((g) => g.name === effectiveGroup);
        if (isCountryGroup ? normalizeGroupName(ch.group) !== effectiveGroup : (ch.category || 'Digər kanallar') !== effectiveGroup) return false;
      }
      if (q && !ch.name.toLowerCase().includes(q) && !normalizeGroupName(ch.group).toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [channels, effectiveGroup, favorites, recentIds, search, groups]);

  const epgMap = useMemo(() => {
    const map = new Map<string, { current?: EpgProgramme; next?: EpgProgramme }>();
    if (!epg.programmes.length || !epg.channels.length) return map;
    const now = Date.now();
    for (const ch of channels) {
      const epgId = matchChannelToEpgId(ch, epg.channels);
      if (!epgId) continue;
      const list = epg.programmes.filter((p) => p.channelId === epgId && p.stop > now);
      if (list.length > 0) {
        const current = list.find((p) => p.start <= now && p.stop > now);
        const next = current
          ? list.find((p) => p.start >= current.stop)
          : list[0];
        map.set(ch.id, { current, next });
      }
    }
    return map;
  }, [channels, epg]);

  const activeEpg = activeChannel ? epgMap.get(activeChannel.id) : undefined;
  const isFav = activeChannel ? favorites.includes(activeChannel.id) : false;

  const nowTs = Date.now();
  const activeProgress =
    activeEpg?.current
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

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#121417] text-[#F1F3F5]">
      {/* Panel 2: Category / Group Rail */}
      <section
        aria-label="Kateqoriyalar"
        className="tv-panel hidden h-full w-[220px] shrink-0 flex-col border-r border-[#31363F] bg-[#1A1D21] md:flex"
      >
        <div className="flex h-14 items-center justify-between border-b border-[#31363F] px-4">
          <h2 className="text-[13px] font-semibold tracking-wide text-[#F1F3F5]">
            Kateqoriyalar
          </h2>
          <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">
            {groups.length}
          </span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          <button
            type="button"
            data-selected={effectiveGroup === ALL_GROUP ? 'true' : 'false'}
            onClick={() => setSelectedGroup(ALL_GROUP)}
            className="tv-row flex h-10 w-full items-center justify-between rounded-md px-3 text-left text-[13px] font-medium"
          >
            <span className="truncate">Bütün kanallar</span>
            <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">
              {channels.length}
            </span>
          </button>
          <button
            type="button"
            data-selected={effectiveGroup === FAV_GROUP ? 'true' : 'false'}
            onClick={() => setSelectedGroup(FAV_GROUP)}
            className="tv-row flex h-10 w-full items-center justify-between rounded-md px-3 text-left text-[13px] font-medium"
          >
            <span className="truncate">Sevimlilər</span>
            <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">
              {favorites.length}
            </span>
          </button>
          <button
            type="button"
            data-selected={effectiveGroup === REC_GROUP ? 'true' : 'false'}
            onClick={() => setSelectedGroup(REC_GROUP)}
            className="tv-row flex h-10 w-full items-center justify-between rounded-md px-3 text-left text-[13px] font-medium"
          >
            <span className="truncate">Son baxılanlar</span>
            <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">
              {recentIds.length}
            </span>
          </button>

          <div className="my-2 border-t border-[#31363F]" />

          {groups.map((g) => (
            <button
              key={g.name}
              type="button"
              data-selected={effectiveGroup === g.name ? 'true' : 'false'}
              onClick={() => setSelectedGroup(g.name)}
              className="tv-row flex h-10 w-full items-center justify-between rounded-md px-3 text-left text-[13px] font-medium"
            >
              <span className="truncate">{g.name}</span>
              <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">
                {g.count}
              </span>
            </button>
          ))}

          <div className="my-2 border-t border-[#31363F]" />
          <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E757D]">Janrlar</p>
          {categoryGroups.map((g) => (
            <button
              key={g.name}
              type="button"
              data-selected={effectiveGroup === g.name ? 'true' : 'false'}
              onClick={() => setSelectedGroup(g.name)}
              className="tv-row flex h-10 w-full items-center justify-between rounded-md px-3 text-left text-[13px] font-medium"
            >
              <span className="truncate">{g.name}</span>
              <span className="font-mono-tabular text-[11px] text-[#9AA0A6]">{g.count}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Panel 3: Channel List */}
      <section
        aria-label="Kanallar"
        className="flex h-full w-full shrink-0 flex-col border-r border-[#31363F] bg-[#16181C] md:w-[330px] xl:w-[380px]"
      >
        <div className="flex h-14 items-center gap-2 border-b border-[#31363F] px-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA0A6]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kanal axtar..."
              className="h-9 w-full rounded-md pl-8 pr-3 text-xs"
            />
          </div>
          <span className="font-mono-tabular shrink-0 text-[11px] text-[#9AA0A6]">
            {filteredChannels.length}
          </span>
        </div>

        {/* Mobile/narrow category selector */}
        <div className="border-b border-[#31363F] px-3 py-2 md:hidden">
          <select
            value={effectiveGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            aria-label="Kateqoriya seç"
            className="h-9 w-full rounded-md px-2.5 text-xs"
          >
            <option value={ALL_GROUP}>Bütün kanallar ({channels.length})</option>
            <option value={FAV_GROUP}>Sevimlilər ({favorites.length})</option>
            <option value={REC_GROUP}>Son baxılanlar ({recentIds.length})</option>
            {groups.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name} ({g.count})
              </option>
            ))}
            {categoryGroups.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name} ({g.count})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {filteredChannels.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
              <List className="h-8 w-8 text-[#6E757D]" />
              <p className="text-sm font-medium text-[#F1F3F5]">Kanal tapılmadı</p>
              <p className="text-xs text-[#9AA0A6]">
                {channels.length === 0
                  ? 'Aktiv pleylistdə kanal yoxdur. Pleylistlər bölməsindən M3U əlavə edin.'
                  : 'Axtarış və ya kateqoriya filtrini dəyişin.'}
              </p>
              {channels.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenPlaylists}
                  className="tv-btn-primary mt-1 h-9 rounded-md px-3.5 text-xs font-medium"
                >
                  Pleylist əlavə et
                </button>
              )}
            </div>
          ) : (
            filteredChannels.map((ch) => {
              const selected = activeChannel?.id === ch.id;
              const fav = favorites.includes(ch.id);
              const chEpg = epgMap.get(ch.id);
              const progress = chEpg?.current
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      ((nowTs - chEpg.current.start) /
                        (chEpg.current.stop - chEpg.current.start)) *
                        100
                    )
                  )
                : 0;

              return (
                <button
                  key={ch.id}
                  type="button"
                  data-selected={selected ? 'true' : 'false'}
                  onClick={() => {
                    if (selected && ch.url) {
                      onOpenFullscreen(ch);
                    } else {
                      onSelectChannel(ch);
                    }
                  }}
                  onDoubleClick={() => onOpenFullscreen(ch)}
                  className="tv-row [content-visibility:auto] [contain-intrinsic-size:58px] flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left"
                >
                  <span className="font-mono-tabular w-6 shrink-0 text-right text-[11px] text-[#9AA0A6]">
                    {ch.number}
                  </span>
                  <ChannelLogo src={ch.logo} name={ch.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-[#F1F3F5]">
                        {ch.name}
                      </span>
                      {fav && (
                        <Heart className="h-3 w-3 shrink-0 fill-[#64B5F6] text-[#64B5F6]" />
                      )}
                    </div>
                    {chEpg?.current ? (
                      <div className="mt-0.5 space-y-1">
                        <p className="truncate text-[11px] text-[#9AA0A6]">
                          {chEpg.current.title}
                        </p>
                        <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#31363F]">
                          <div
                            className="h-full bg-[#4A90E2]"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="truncate text-[11px] text-[#9AA0A6]">
                          {ch.group}
                        </span>
                        <span className="text-[#6E757D]">·</span>
                        <AvailabilityTag channel={ch} />
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Panel 4: Live Preview & Programme Details */}
      <section
        aria-label="Canlı önizləmə"
        className="hidden h-full min-w-0 flex-1 flex-col bg-[#121417] lg:flex"
      >
        <div className="flex h-14 items-center justify-between border-b border-[#31363F] px-5">
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold text-[#F1F3F5]">
              {activeChannel ? activeChannel.name : 'AuraPlay IPTV'}
            </h1>
            <p className="truncate text-[11px] text-[#9AA0A6]">
              {activeChannel
                ? `${activeChannel.group}${activeChannel.quality ? ` · ${activeChannel.quality}` : ''}${
                    playerStatus.resolution ? ` · ${playerStatus.resolution}` : ''
                  }`
                : 'Canlı yayım seçin'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenChannelList}
              className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
            >
              <List className="h-3.5 w-3.5 text-[#64B5F6]" />
              Kanal Siyahısı
            </button>
            <button
              type="button"
              onClick={onOpenEpg}
              className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
            >
              <CalendarClock className="h-3.5 w-3.5 text-[#64B5F6]" />
              TV Proqramı
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {/* 16:9 Live Preview Window */}
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#31363F] bg-[#0B0D10]">
            <VideoPlayerEngine
              channel={activeChannel}
              engineMode={settings.playbackEngine}
              aspectRatio={settings.aspectRatio}
              autoFallbackToProxy={settings.autoFallbackToProxy}
              muted={settings.muted}
              volume={settings.volume}
              onStatusChange={setPlayerStatus}
            />
          </div>

          {/* Action Bar */}
          {activeChannel && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFullscreen(activeChannel)}
                  className="tv-btn-primary inline-flex h-10 items-center gap-2 rounded-md px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Tam ekran
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeChannel.id)}
                  className="tv-btn inline-flex h-10 items-center gap-2 rounded-md px-3.5 text-xs font-medium whitespace-nowrap"
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isFav ? 'fill-[#64B5F6] text-[#64B5F6]' : 'text-[#9AA0A6]'
                    }`}
                  />
                  {isFav ? 'Sevimlilərdən sil' : 'Sevimlilərə əlavə et'}
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="tv-btn inline-flex h-10 items-center gap-2 rounded-md px-3.5 text-xs font-medium whitespace-nowrap"
                >
                  {settings.muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#EF9A9A]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#64B5F6]" />
                  )}
                  {settings.muted ? 'Səsi aç' : 'Səsi bağla'}
                </button>
              </div>
              <div className="text-xs text-[#9AA0A6]">
                {playerStatus.usingNative
                  ? 'Media3 ExoPlayer (Native)'
                  : playerStatus.usingProxy
                    ? 'Proksi rejimi aktivdir'
                    : playerStatus.playing
                      ? 'Birbaşa HLS yayım'
                      : null}
              </div>
            </div>
          )}

          {/* Channel / EPG Details Card */}
          {activeChannel && (
            <div className="tv-card rounded-lg border border-[#31363F] bg-[#1A1D21] p-4">
              <div className="flex items-start gap-3.5">
                <ChannelLogo src={activeChannel.logo} name={activeChannel.name} size="lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[#F1F3F5]">
                      {activeChannel.name}
                    </h2>
                    <AvailabilityTag channel={activeChannel} />
                  </div>

                  {activeEpg?.current ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F1F3F5]">
                          İndi: {activeEpg.current.title}
                        </span>
                        <span className="font-mono-tabular text-[#9AA0A6]">
                          {formatClock(activeEpg.current.start)} –{' '}
                          {formatClock(activeEpg.current.stop)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#31363F]">
                        <div
                          className="h-full bg-[#4A90E2]"
                          style={{ width: `${activeProgress}%` }}
                        />
                      </div>
                      {activeEpg.current.desc && (
                        <p className="text-xs leading-relaxed text-[#9AA0A6]">
                          {activeEpg.current.desc}
                        </p>
                      )}
                      {activeEpg.next && (
                        <p className="pt-1 text-xs text-[#9AA0A6]">
                          <span className="font-medium text-[#D0D5DC]">Növbəti:</span>{' '}
                          {formatClock(activeEpg.next.start)} · {activeEpg.next.title}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-[#9AA0A6]">
                      {activeChannel.availabilityNote ||
                        'Bu kanal üçün XMLTV proqram məlumatı yüklənməyib. TV Proqramı bölməsindən XMLTV URL əlavə edə bilərsiniz.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#31363F] pt-3 text-[11px] text-[#9AA0A6]">
                <span>ID: {activeChannel.tvgId || '—'}</span>
                <span>Qrup: {activeChannel.group}</span>
                <span>
                  Pult qısayolları: ↑/↓ kanal · Enter tam ekran · G TV proqramı · L siyahı
                </span>
              </div>
            </div>
          )}

          {/* Small hint for mobile/tablet users on narrow screens */}
          {!activeChannel && (
            <div className="tv-card flex items-center justify-between rounded-lg p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F1F3F5]">Yayım seçilməyib</p>
                <p className="text-xs text-[#9AA0A6]">
                  Sol siyahıdan kanala toxunaraq önizləməni və ya tam ekran yayımını açın.
                </p>
              </div>
              <Play className="h-5 w-5 text-[#64B5F6]" />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
