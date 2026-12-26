import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  Channel,
  Playlist,
  ScreenId,
  StoredAppState,
  StreamProbeResult,
} from './types/iptv';
import { createInitialState, loadStoredState, saveStoredState } from './lib/storage';
import { normalizeGroupName, parseM3uPlaylist, parseXmltv } from './lib/parsers';
import { loadXtreamChannels } from './lib/xtream';
import {
  isTypingTarget,
  normalizeRemoteKey,
  type RemoteAction,
} from './lib/remoteControl';
import { NavDrawer } from './components/NavDrawer';
import { PlaylistModal } from './components/PlaylistModal';
import { HomeScreen } from './screens/HomeScreen';
import { ChannelListScreen } from './screens/ChannelListScreen';
import { EpgScreen } from './screens/EpgScreen';
import { PlaylistsScreen } from './screens/PlaylistsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { FullscreenPlayerScreen } from './screens/FullscreenPlayerScreen';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

function moveFocusWithDpad(action: RemoteAction): boolean {
  if (action !== 'UP' && action !== 'DOWN' && action !== 'LEFT' && action !== 'RIGHT') {
    return false;
  }

  const active = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;

  // Keep normal text editing and native select behaviour.
  if (active?.tagName === 'TEXTAREA') return false;
  if (active?.tagName === 'INPUT' && (action === 'LEFT' || action === 'RIGHT')) {
    return false;
  }

  const selector =
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== 'hidden' &&
      !element.closest('[inert]')
  );

  if (!candidates.length) return false;
  if (!active || !candidates.includes(active)) {
    candidates[0].focus();
    candidates[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  const from = active.getBoundingClientRect();
  const fromX = from.left + from.width / 2;
  const fromY = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    if (candidate === active) continue;
    const rect = candidate.getBoundingClientRect();
    const dx = rect.left + rect.width / 2 - fromX;
    const dy = rect.top + rect.height / 2 - fromY;
    const primary =
      action === 'RIGHT' ? dx :
      action === 'LEFT' ? -dx :
      action === 'DOWN' ? dy : -dy;
    if (primary <= 3) continue;
    const secondary = action === 'LEFT' || action === 'RIGHT' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.2;
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  if (!best) return false;
  best.focus();
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

export default function App() {
  const [state, setState] = useState<StoredAppState>(() => loadStoredState());
  const [screen, setScreen] = useState<ScreenId>(() => loadStoredState().settings.startupScreen || 'home');
  const [prevScreen, setPrevScreen] = useState<Exclude<ScreenId, 'player'>>('home');
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [remoteSignal, setRemoteSignal] = useState<{
    action: RemoteAction;
    seq: number;
  } | null>(null);

  const signalSeqRef = useRef(0);
  const lastActionAtRef = useRef<{ action: RemoteAction; ts: number }>({
    action: 'OK',
    ts: 0,
  });

  // Persist state safely to localStorage
  useEffect(() => {
    saveStoredState(state);
  }, [state]);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3600);
  }, []);

  // Flattened active channels across enabled playlists with sequential numbering
  const allChannels = useMemo<Channel[]>(() => {
    const result: Channel[] = [];
    let num = 1;
    for (const pl of state.playlists) {
      if (!pl.enabled) continue;
      const list = state.channelsByPlaylist[pl.id] || [];
      for (const ch of list) {
        result.push({ ...ch, number: num++ });
      }
    }
    return result;
  }, [state.playlists, state.channelsByPlaylist]);

  const activeChannel = useMemo<Channel | null>(() => {
    if (!allChannels.length) return null;
    if (state.activeChannelId) {
      const found = allChannels.find((c) => c.id === state.activeChannelId);
      if (found) return found;
    }
    return allChannels[0];
  }, [allChannels, state.activeChannelId]);

  const favoriteChannels = useMemo(
    () => allChannels.filter((c) => state.favorites.includes(c.id)),
    [allChannels, state.favorites]
  );

  const recentChannels = useMemo(() => {
    const map = new Map(allChannels.map((c) => [c.id, c]));
    return state.recentIds
      .map((id) => map.get(id))
      .filter((c): c is Channel => Boolean(c));
  }, [allChannels, state.recentIds]);

  const navigateTo = useCallback(
    (next: Exclude<ScreenId, 'player'>) => {
      if (screen !== 'player') {
        setPrevScreen(screen);
      }
      setScreen(next);
    },
    [screen]
  );

  const selectChannel = useCallback((channel: Channel, openFullscreen = false) => {
    setState((prev) => {
      const recent = [channel.id, ...prev.recentIds.filter((id) => id !== channel.id)].slice(
        0,
        30
      );
      return {
        ...prev,
        activeChannelId: channel.id,
        recentIds: recent,
      };
    });
    if (openFullscreen) {
      setScreen((curr) => {
        if (curr !== 'player') setPrevScreen(curr);
        return 'player';
      });
    }
  }, []);

  const openFullscreen = useCallback(
    (channel?: Channel) => {
      if (channel) {
        selectChannel(channel, true);
        return;
      }
      if (activeChannel) {
        selectChannel(activeChannel, true);
      }
    },
    [activeChannel, selectChannel]
  );

  const toggleFavorite = useCallback(
    (channelId: string) => {
      setState((prev) => {
        const exists = prev.favorites.includes(channelId);
        const favorites = exists
          ? prev.favorites.filter((id) => id !== channelId)
          : [...prev.favorites, channelId];
        showToast(exists ? 'Sevimlilərdən silindi.' : 'Sevimlilərə əlavə edildi.');
        return { ...prev, favorites };
      });
    },
    [showToast]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  // SINGLE unified remote-control keyboard dispatcher (no duplicate listeners across screens)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const action = normalizeRemoteKey(e);
      if (!action) return;

      // Move focus between visible controls with the TV remote. In text fields,
      // UP/DOWN exits the field into the channel rows; LEFT/RIGHT still edits text.
      if (
        screen !== 'player' &&
        (action === 'UP' || action === 'DOWN' || action === 'LEFT' || action === 'RIGHT') &&
        !(isTypingTarget(e.target) && (action === 'LEFT' || action === 'RIGHT'))
      ) {
        if (moveFocusWithDpad(action)) {
          e.preventDefault();
          return;
        }
      }

      // Let users type normally in inputs, selects, and textareas
      if (isTypingTarget(e.target) && action !== 'BACK') {
        return;
      }

      // Guard against duplicate key events / rapid accidental double channel switching
      const now = Date.now();
      const debounceMs =
        action === 'UP' || action === 'DOWN' || action === 'CH_UP' || action === 'CH_DOWN'
          ? 180
          : action === 'BACK'
            ? 220
            : 60;
      if (
        e.repeat &&
        (action === 'OK' || action === 'BACK' || action === 'FAVORITE' || action === 'ASPECT')
      ) {
        e.preventDefault();
        return;
      }
      // The player/Guide must respond immediately to D-pad presses.
      // Keep debounce protection on other screens only; key-repeat protection
      // above still prevents repeated OK/BACK/FAVORITE/ASPECT activation.
      if (
        screen !== 'player' &&
        lastActionAtRef.current.action === action &&
        now - lastActionAtRef.current.ts < debounceMs
      ) {
        e.preventDefault();
        return;
      }
      lastActionAtRef.current = { action, ts: now };

      // 1. Close modal first on BACK
      if (playlistModalOpen) {
        if (action === 'BACK') {
          e.preventDefault();
          setPlaylistModalOpen(false);
        }
        return;
      }

      // 2. Inside Fullscreen Player: forward single normalized signal to player screen
      if (screen === 'player') {
        if (
          action === 'UP' ||
          action === 'DOWN' ||
          action === 'LEFT' ||
          action === 'RIGHT' ||
          action === 'OK' ||
          action === 'BACK' ||
          action === 'CH_UP' ||
          action === 'CH_DOWN' ||
          action === 'GUIDE' ||
          action === 'CHANNEL_LIST' ||
          action === 'FAVORITE' ||
          action === 'ASPECT' ||
          action === 'MUTE' ||
          action === 'PLAY_PAUSE' ||
          action === 'INFO'
        ) {
          e.preventDefault();
        }
        signalSeqRef.current += 1;
        setRemoteSignal({ action, seq: signalSeqRef.current });
        return;
      }

      // 3. Outside player: quick shortcuts & BACK navigation
      if (action === 'GUIDE') {
        e.preventDefault();
        navigateTo('epg');
      } else if (action === 'CHANNEL_LIST') {
        e.preventDefault();
        navigateTo('channels');
      } else if (action === 'MUTE') {
        e.preventDefault();
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, muted: !prev.settings.muted },
        }));
      } else if (action === 'CH_UP' || action === 'CH_DOWN') {
        e.preventDefault();
        if (!allChannels.length) return;
        const idx = Math.max(
          0,
          allChannels.findIndex((c) => c.id === activeChannel?.id)
        );
        const delta = action === 'CH_UP' ? -1 : 1;
        const next = allChannels[(idx + delta + allChannels.length) % allChannels.length];
        selectChannel(next, false);
      } else if (action === 'BACK' && screen !== 'home') {
        e.preventDefault();
        setScreen('home');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, playlistModalOpen, allChannels, activeChannel, navigateTo, selectChannel]);

  // Fetch text via server-side proxy in browser, or directly inside native Android APK
  const fetchRemoteText = async (url: string): Promise<string> => {
    const isNativeHost = typeof window !== 'undefined' && Boolean(window.AuraPlayNative);
    if (isNativeHost) {
      const directRes = await fetch(url);
      if (!directRes.ok) {
        throw new Error(`Mənbə HTTP ${directRes.status} xətası qaytardı.`);
      }
      return directRes.text();
    }
    const res = await fetch(`/api/fetch-text?url=${encodeURIComponent(url)}`);
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      throw new Error(payload?.error || `Server HTTP ${res.status} xətası qaytardı.`);
    }
    return res.text();
  };

  // Merge several independently maintained public sources per country.
  // Source order is intentional: curated/free-to-air lists first, then broader indexes.
  const loadDefaultCountryPack = async (playlistId: string): Promise<Channel[]> => {
    type CountrySource = { url: string; language?: string; countrySuffix?: string };
    const countries: Array<{ label: string; sources: CountrySource[] }> = [
      {
        label: 'Azərbaycan',
        sources: [
          { url: 'https://raw.githubusercontent.com/byrvr/azeri-iptv/main/playlist-all.m3u' },
          { url: 'https://iptv-org.github.io/iptv/countries/az.m3u' },
          { url: 'https://iptv-org.github.io/iptv/languages/aze.m3u', countrySuffix: 'az' },
          { url: 'https://raw.githubusercontent.com/THEROCKSSS/sorted-iptv/main/playlists/languages/azerbaijani.m3u', language: 'Azerbaijani', countrySuffix: 'az' },
        ],
      },
      {
        label: 'Türkiyə',
        sources: [
          { url: 'https://iptv-org.github.io/iptv/countries/tr.m3u' },
          { url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_turkey.m3u8' },
          { url: 'https://iptv-org.github.io/iptv/languages/tur.m3u', countrySuffix: 'tr' },
          { url: 'https://raw.githubusercontent.com/THEROCKSSS/sorted-iptv/main/playlists/languages/turkish.m3u', language: 'Turkish', countrySuffix: 'tr' },
        ],
      },
      {
        label: 'Rusiya',
        sources: [
          { url: 'https://iptv-org.github.io/iptv/countries/ru.m3u' },
          { url: 'https://iptv-org.github.io/iptv/languages/rus.m3u', countrySuffix: 'ru' },
          { url: 'https://raw.githubusercontent.com/THEROCKSSS/sorted-iptv/main/playlists/languages/russian.m3u', language: 'Russian', countrySuffix: 'ru' },
        ],
      },
    ];
    const existing = state.channelsByPlaylist[playlistId] || [];
    const countryResults = await Promise.all(countries.map(async (country) => {
      const sourceResults = await Promise.all(country.sources.map(async (source) => {
        try {
          const content = await fetchRemoteText(source.url);
          const parsed = parseM3uPlaylist(content, playlistId, { defaultGroup: country.label });
          return parsed.channels
            .filter((channel) => {
              if (!channel.url || /(?:youtube\.com|youtu\.be)/i.test(channel.url)) return false;
              if (source.countrySuffix) {
                const channelId = channel.tvgId.trim().toLocaleLowerCase().split('@')[0];
                if (!channelId.endsWith('.' + source.countrySuffix)) return false;
              }
              if (!source.language) return true;
              const language = channel.group.split('/').pop()?.trim().toLocaleLowerCase();
              return language === source.language.toLocaleLowerCase();
            })
            .map((channel) => ({ ...channel, group: country.label }));
        } catch {
          // Other independent sources for this country can still succeed.
          return [];
        }
      }));
      const merged = sourceResults.flat();
      if (merged.length) return merged;
      // Never replace a country's existing list with an empty result during an outage.
      return existing.filter((channel) =>
        normalizeGroupName(channel.group) === country.label && Boolean(channel.url)
      );
    }));

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const seenUrls = new Set<string>();
    const combined: Channel[] = [];
    for (const channel of countryResults.flat()) {
      const countryKey = channel.group;
      const tvgKey = channel.tvgId.trim().toLocaleLowerCase().split('@')[0];
      const nameKey = channel.name.toLocaleLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[ⓈⓎⒼ]/g, '').replace(/\([^)]*\)/g, '')
        .replace(/[^a-z0-9]/g, '');
      const scopedId = tvgKey ? countryKey + '|' + tvgKey : '';
      const scopedName = nameKey ? countryKey + '|' + nameKey : '';
      const urlKey = channel.url.trim().toLocaleLowerCase();
      if ((scopedId && seenIds.has(scopedId)) || (scopedName && seenNames.has(scopedName)) || seenUrls.has(urlKey)) {
        continue;
      }
      if (scopedId) seenIds.add(scopedId);
      if (scopedName) seenNames.add(scopedName);
      seenUrls.add(urlKey);
      combined.push(channel);
    }

    const result = combined.map((channel, index) => ({
      ...channel,
      number: index + 1,
      playlistId,
    }));
    if (!result.length) {
      throw new Error('Azərbaycan, Türkiyə və Rusiya mənbələrinin heç birindən kanal yüklənmədi.');
    }
    return result;
  };

  // Automatically expand the old 22-channel starter pack on first launch after this update.
  useEffect(() => {
    const starter = state.playlists.find((playlist) => playlist.id === 'builtin_az_tr_ru');
    if (!starter || starter.type !== 'builtin' || starter.sourceVersion === 3) return;

    let cancelled = false;
    void loadDefaultCountryPack(starter.id).then((channels) => {
      if (cancelled) return;
      setState((prev) => ({
        ...prev,
        playlists: prev.playlists.map((playlist) =>
          playlist.id === starter.id
            ? {
                ...playlist,
                sourceUrl: undefined,
                channelCount: channels.length,
                sourceVersion: 3,
                lastUpdated: new Date().toISOString(),
                lastError: null,
              }
            : playlist
        ),
        channelsByPlaylist: {
          ...prev.channelsByPlaylist,
          [starter.id]: channels,
        },
      }));
      showToast(`Ölkə pleylistləri yeniləndi: ${channels.length} kanal.`);
    }).catch((error) => {
      if (cancelled) return;
      const message = error instanceof Error ? error.message : 'Kanal paketi yüklənmədi.';
      showToast(message, 'error');
    });
    return () => {
      cancelled = true;
    };
    // Run once for the persisted starter package; do not reload over user edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Playlist Management Actions
  const handleImportUrl = async (name: string, url: string, defaultGroup?: string) => {
    const content = await fetchRemoteText(url);
    const id = `pl_${Date.now()}`;
    const parsed = parseM3uPlaylist(content, id, { defaultGroup });
    if (parsed.channels.length === 0) {
      throw new Error('Bu M3U ünvanında etibarlı kanal tapılmadı.');
    }
    const newPlaylist: Playlist = {
      id,
      name,
      type: 'url',
      sourceUrl: url,
      defaultGroup,
      enabled: true,
      channelCount: parsed.channels.length,
      lastUpdated: new Date().toISOString(),
      lastError: parsed.warnings.length ? `${parsed.warnings.length} sətir ötürüldü` : null,
    };
    setState((prev) => ({
      ...prev,
      playlists: [...prev.playlists, newPlaylist],
      channelsByPlaylist: {
        ...prev.channelsByPlaylist,
        [id]: parsed.channels,
      },
    }));
    showToast(`"${name}" əlavə edildi (${parsed.channels.length} kanal).`);
  };

  const handleImportFile = async (name: string, content: string, defaultGroup?: string) => {
    const id = `pl_${Date.now()}`;
    const parsed = parseM3uPlaylist(content, id, { defaultGroup });
    if (parsed.channels.length === 0) {
      throw new Error('Seçilən faylda etibarlı kanal tapılmadı.');
    }
    const newPlaylist: Playlist = {
      id,
      name,
      type: 'file',
      defaultGroup,
      enabled: true,
      channelCount: parsed.channels.length,
      lastUpdated: new Date().toISOString(),
      lastError: parsed.warnings.length ? `${parsed.warnings.length} sətir ötürüldü` : null,
    };
    setState((prev) => ({
      ...prev,
      playlists: [...prev.playlists, newPlaylist],
      channelsByPlaylist: {
        ...prev.channelsByPlaylist,
        [id]: parsed.channels,
      },
    }));
    showToast(`"${name}" fayldan yükləndi (${parsed.channels.length} kanal).`);
  };

  const handleImportXtream = async (
    name: string,
    host: string,
    username: string,
    password: string
  ) => {
    const id = `pl_xt_${Date.now()}`;
    const { channels, epgUrl } = await loadXtreamChannels(
      { host, username, password },
      id
    );
    if (!channels.length) {
      throw new Error('Xtream hesabında aktiv canlı kanal tapılmadı.');
    }
    const newPlaylist: Playlist = {
      id,
      name,
      type: 'xtream',
      xtreamHost: host,
      xtreamUser: username,
      xtreamPass: password,
      enabled: true,
      channelCount: channels.length,
      lastUpdated: new Date().toISOString(),
      lastError: null,
    };
    setState((prev) => ({
      ...prev,
      playlists: [...prev.playlists, newPlaylist],
      channelsByPlaylist: {
        ...prev.channelsByPlaylist,
        [id]: channels,
      },
      epg: prev.epg.sourceUrl ? prev.epg : { ...prev.epg, sourceUrl: epgUrl },
    }));
    showToast(`"${name}" qoşuldu (${channels.length} kanal).`);
  };

  const handleRefreshPlaylist = async (playlistId: string) => {
    const pl = state.playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    try {
      let nextChannels: Channel[] = [];
      if (pl.id === 'builtin_az_tr_ru') {
        nextChannels = await loadDefaultCountryPack(pl.id);
      } else if (pl.type === 'xtream' && pl.xtreamHost && pl.xtreamUser && pl.xtreamPass) {
        const res = await loadXtreamChannels(
          {
            host: pl.xtreamHost,
            username: pl.xtreamUser,
            password: pl.xtreamPass,
          },
          pl.id
        );
        nextChannels = res.channels;
      } else if (pl.sourceUrl) {
        const text = await fetchRemoteText(pl.sourceUrl);
        const parsed = parseM3uPlaylist(text, pl.id, {
          defaultGroup: pl.defaultGroup,
        });
        nextChannels = parsed.channels;
      } else {
        throw new Error('Yeniləmək üçün mənbə ünvanı yoxdur.');
      }

      if (nextChannels.length === 0) {
        throw new Error('Yenilənmiş mənbədə kanal tapılmadı — köhnə siyahı saxlanıldı.');
      }

      setState((prev) => ({
        ...prev,
        playlists: prev.playlists.map((item) =>
          item.id === pl.id
            ? {
                ...item,
                channelCount: nextChannels.length,
                ...(pl.id === 'builtin_az_tr_ru' ? { sourceVersion: 3 } : {}),
                lastUpdated: new Date().toISOString(),
                lastError: null,
              }
            : item
        ),
        channelsByPlaylist: {
          ...prev.channelsByPlaylist,
          [pl.id]: nextChannels,
        },
      }));
      showToast(`"${pl.name}" yeniləndi (${nextChannels.length} kanal).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Yenilənmə uğursuz oldu.';
      // Preserve existing channels when refresh fails!
      setState((prev) => ({
        ...prev,
        playlists: prev.playlists.map((item) =>
          item.id === pl.id ? { ...item, lastError: message } : item
        ),
      }));
      showToast(message, 'error');
    }
  };

  const handleTogglePlaylist = (playlistId: string) => {
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? { ...p, enabled: !p.enabled } : p
      ),
    }));
  };

  const handleRenamePlaylist = (playlistId: string, newName: string) => {
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? { ...p, name: newName } : p
      ),
    }));
    showToast('Pleylist adı yeniləndi.');
  };

  const handleDeletePlaylist = (playlistId: string) => {
    setState((prev) => {
      const nextByPlaylist = { ...prev.channelsByPlaylist };
      delete nextByPlaylist[playlistId];
      return {
        ...prev,
        playlists: prev.playlists.filter((p) => p.id !== playlistId),
        channelsByPlaylist: nextByPlaylist,
      };
    });
    showToast('Pleylist silindi.');
  };

  // Real XMLTV EPG Refresh
  const handleRefreshEpg = async (url: string) => {
    try {
      const xml = await fetchRemoteText(url);
      const parsed = parseXmltv(xml);
      setState((prev) => ({
        ...prev,
        epg: {
          sourceUrl: url,
          lastUpdated: new Date().toISOString(),
          lastError: null,
          channels: parsed.channels,
          programmes: parsed.programmes,
        },
        settings: {
          ...prev.settings,
          epgUrl: url,
        },
      }));
      showToast(
        `EPG yeniləndi: ${parsed.channels.length} kanal, ${parsed.programmes.length} proqram.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'EPG məlumatı yüklənə bilmədi.';
      setState((prev) => ({
        ...prev,
        epg: {
          ...prev.epg,
          sourceUrl: url,
          lastError: message,
        },
      }));
      showToast(message, 'error');
    }
  };

  // Real Stream Diagnostic Probe via Express Backend
  const handleProbeChannel = async (channel: Channel): Promise<StreamProbeResult> => {
    const params = new URLSearchParams();
    params.set('url', channel.url);
    if (channel.referer) params.set('referer', channel.referer);
    if (channel.userAgent) params.set('ua', channel.userAgent);
    const res = await fetch(`/api/probe-stream?${params.toString()}`);
    const data = (await res.json()) as StreamProbeResult;

    setState((prev) => {
      const list = prev.channelsByPlaylist[channel.playlistId];
      if (!list) return prev;
      const updated = list.map((ch) =>
        ch.id === channel.id
          ? {
              ...ch,
              availability: data.ok
                ? data.needsProxy
                  ? ('needs-proxy' as const)
                  : ('verified' as const)
                : ('unavailable' as const),
              availabilityNote: data.reason,
              requiresProxy: data.needsProxy,
            }
          : ch
      );
      return {
        ...prev,
        channelsByPlaylist: {
          ...prev.channelsByPlaylist,
          [channel.playlistId]: updated,
        },
      };
    });

    return data;
  };

  const handleResetDefaults = () => {
    const fresh = createInitialState();
    setState(fresh);
    setScreen('home');
    showToast('İlkin kanal paketi bərpa edildi.');
  };

  // Fullscreen Player Mode
  if (screen === 'player') {
    return (
      <>
        <FullscreenPlayerScreen
          channels={allChannels}
          activeChannel={activeChannel}
          favorites={state.favorites}
          epg={state.epg}
          settings={state.settings}
          remoteSignal={remoteSignal}
          onSelectChannel={(ch) => selectChannel(ch, false)}
          onToggleFavorite={toggleFavorite}
          onUpdateSettings={updateSettings}
          onOpenChannelList={() => {
            setPrevScreen('home');
            setScreen('channels');
          }}
          onOpenEpg={() => {
            setPrevScreen('home');
            setScreen('epg');
          }}
          onBack={() => setScreen(prevScreen || 'home')}
        />
        {toast && (
          <div
            role="status"
            className={`fixed top-16 right-6 z-50 rounded-md border px-3.5 py-2 text-xs font-medium shadow-lg ${
              toast.tone === 'error'
                ? 'border-[#69363C] bg-[#3A2326] text-[#FFD7D7]'
                : 'border-[#3D4B5E] bg-[#1E2530] text-[#F1F3F5]'
            }`}
          >
            {toast.text}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#121417] text-[#F1F3F5]">
      <NavDrawer
        activeScreen={screen}
        collapsed={navCollapsed}
        onToggleCollapse={() => setNavCollapsed((c) => !c)}
        onNavigate={navigateTo}
        favoriteCount={favoriteChannels.length}
        recentCount={recentChannels.length}
        playlistCount={state.playlists.length}
      />

      <main className="min-w-0 flex-1 overflow-hidden">
        {screen === 'home' && (
          <HomeScreen
            channels={allChannels}
            activeChannel={activeChannel}
            favorites={state.favorites}
            recentIds={state.recentIds}
            epg={state.epg}
            settings={state.settings}
            onSelectChannel={(ch) => selectChannel(ch, false)}
            onOpenFullscreen={(ch) => openFullscreen(ch)}
            onToggleFavorite={toggleFavorite}
            onToggleMute={() =>
              updateSettings({ muted: !state.settings.muted })
            }
            onOpenChannelList={() => navigateTo('channels')}
            onOpenEpg={() => navigateTo('epg')}
            onOpenPlaylists={() => navigateTo('playlists')}
          />
        )}

        {screen === 'channels' && (
          <ChannelListScreen
            title="Kanal Siyahısı"
            subtitle="Aktiv pleylistlərdən yüklənmiş real kanallar"
            channels={allChannels}
            activeChannelId={activeChannel?.id || null}
            favorites={state.favorites}
            emptyMessage="Aktiv pleylistlərdə uyğun kanal tapılmadı. Yeni M3U pleylisti əlavə edin."
            onSelectAndPlay={(ch, full) => {
              selectChannel(ch, full);
              if (!full) setScreen('home');
            }}
            onToggleFavorite={toggleFavorite}
            onProbeChannel={handleProbeChannel}
          />
        )}

        {screen === 'favorites' && (
          <ChannelListScreen
            title="Sevimlilər"
            subtitle="Sevimlilər siyahısına əlavə etdiyiniz kanallar"
            channels={favoriteChannels}
            activeChannelId={activeChannel?.id || null}
            favorites={state.favorites}
            emptyMessage="Hələ sevimli kanal əlavə etməmisiniz. Kanalın qarşısındakı ürək işarəsini seçin."
            onSelectAndPlay={(ch, full) => {
              selectChannel(ch, full);
              if (!full) setScreen('home');
            }}
            onToggleFavorite={toggleFavorite}
            onProbeChannel={handleProbeChannel}
          />
        )}

        {screen === 'recent' && (
          <ChannelListScreen
            title="Son Baxılanlar"
            subtitle="Ən son açdığınız kanalların tarixçəsi"
            channels={recentChannels}
            activeChannelId={activeChannel?.id || null}
            favorites={state.favorites}
            emptyMessage="Hələ baxılmış kanal tarixçəsi yoxdur."
            onSelectAndPlay={(ch, full) => {
              selectChannel(ch, full);
              if (!full) setScreen('home');
            }}
            onToggleFavorite={toggleFavorite}
            onProbeChannel={handleProbeChannel}
          />
        )}

        {screen === 'epg' && (
          <EpgScreen
            channels={allChannels}
            activeChannelId={activeChannel?.id || null}
            epg={state.epg}
            onRefreshEpg={handleRefreshEpg}
            onSelectChannel={(ch, full) => {
              selectChannel(ch, full);
              if (!full) setScreen('home');
            }}
          />
        )}

        {screen === 'playlists' && (
          <PlaylistsScreen
            playlists={state.playlists}
            onAddClick={() => setPlaylistModalOpen(true)}
            onToggleEnabled={handleTogglePlaylist}
            onRefresh={handleRefreshPlaylist}
            onRename={handleRenamePlaylist}
            onDelete={handleDeletePlaylist}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={state.settings}
            channels={allChannels}
            onUpdateSettings={updateSettings}
            onProbeChannel={handleProbeChannel}
            onResetDefaults={handleResetDefaults}
          />
        )}
      </main>

      {playlistModalOpen && (
        <PlaylistModal
          onClose={() => setPlaylistModalOpen(false)}
          onImportUrl={handleImportUrl}
          onImportFile={handleImportFile}
          onImportXtream={handleImportXtream}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 rounded-md border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.tone === 'error'
              ? 'border-[#69363C] bg-[#3A2326] text-[#FFD7D7]'
              : 'border-[#3D4B5E] bg-[#1E2530] text-[#F1F3F5]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
