/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  INITIAL_RECORDINGS,
  SAMPLE_CHANNELS,
  SAMPLE_PLAYLISTS,
  SAMPLE_VOD_ITEMS,
} from './lib/defaults';
import { parseM3uPlaylist, parseXmltv } from './lib/parsers';
import { fetchTmdbCatalog } from './lib/tmdb';
import {
  clearAppStorage,
  exportBackupFile,
  storage,
} from './lib/storage';
import { connectXtreamAccount, proxyFetch } from './lib/xtream';
import {
  AppSettings,
  BackupPayload,
  CategoryId,
  Channel,
  EpgProgramme,
  Playlist,
  RecordingEntry,
  ScreenId,
  VodItem,
  XtreamAccount,
} from './types/iptv';
import { HomeScreen } from './screens/HomeScreen';
import { EpgScreen } from './screens/EpgScreen';
import { ChannelListScreen } from './screens/ChannelListScreen';
import { FullscreenPlayerScreen } from './screens/FullscreenPlayerScreen';
import { AddPlaylistScreen } from './screens/AddPlaylistScreen';
import { PlaylistsScreen } from './screens/PlaylistsScreen';
import { XtreamScreen } from './screens/XtreamScreen';
import { RecordingsScreen } from './screens/RecordingsScreen';
import { TimeshiftScreen } from './screens/TimeshiftScreen';
import { MultiviewScreen } from './screens/MultiviewScreen';
import { VodScreen } from './screens/VodScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { NavDrawer } from './components/NavDrawer';

function getClockString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [history, setHistory] = useState<ScreenId[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryId>('all');

  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const stored = storage.getPlaylists(SAMPLE_PLAYLISTS);
    // Migrate existing installs by adding maintained Azerbaijani, Russian and Turkish playlists once.
    const missing = SAMPLE_PLAYLISTS.filter(
      (candidate) =>
        ['iptv_org_az', 'iptv_org_ru', 'turkiye_daily_free'].includes(candidate.id) &&
        !stored.some((playlist) => playlist.id === candidate.id)
    );
    return missing.length ? [...stored, ...missing] : stored;
  });
  const [allChannels, setAllChannels] = useState<Channel[]>(() =>
    storage.getChannels(SAMPLE_CHANNELS)
  );
  const [xtreamAccounts, setXtreamAccounts] = useState<XtreamAccount[]>(() =>
    storage.getXtream([])
  );
  const [epgProgrammes, setEpgProgrammes] = useState<EpgProgramme[]>(() =>
    storage.getEpg([])
  );
  const [vodItems, setVodItems] = useState<VodItem[]>(() =>
    storage.getVod(SAMPLE_VOD_ITEMS)
  );
  const [favorites, setFavorites] = useState<string[]>(() => storage.getFavorites());
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() => storage.getWatchlist());
  const [recentChannelIds, setRecentChannelIds] = useState<string[]>(() => storage.getRecent());
  const [recordings, setRecordings] = useState<RecordingEntry[]>(() =>
    storage.getRecordings(INITIAL_RECORDINGS)
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    storage.getSettings(DEFAULT_SETTINGS)
  );

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    () => storage.getChannels(SAMPLE_CHANNELS)[0]?.id || null
  );
  const [initialVodItem, setInitialVodItem] = useState<VodItem | null>(null);
  const [clockText, setClockText] = useState<string>(getClockString);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const refreshingPlaylistIdsRef = useRef<Set<string>>(new Set());
  const [epgLoading, setEpgLoading] = useState(false);
  const [epgError, setEpgError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Persist changes to localStorage
  useEffect(() => storage.setPlaylists(playlists), [playlists]);
  useEffect(() => storage.setChannels(allChannels), [allChannels]);
  useEffect(() => storage.setXtream(xtreamAccounts), [xtreamAccounts]);
  useEffect(() => storage.setEpg(epgProgrammes), [epgProgrammes]);
  useEffect(() => storage.setVod(vodItems), [vodItems]);
  useEffect(() => storage.setFavorites(favorites), [favorites]);
  useEffect(() => storage.setWatchlist(watchlistIds), [watchlistIds]);
  useEffect(() => storage.setRecent(recentChannelIds), [recentChannelIds]);
  useEffect(() => storage.setRecordings(recordings), [recordings]);
  useEffect(() => storage.setSettings(settings), [settings]);

  // Clock updater
  useEffect(() => {
    const id = window.setInterval(() => setClockText(getClockString()), 20000);
    return () => window.clearInterval(id);
  }, []);

  // Handle direct QR import link parameter (?action=add-playlist)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'add-playlist') {
      setScreen('add-playlist');
    }
  }, []);

  // Active enabled channels only
  const enabledChannels = useMemo(() => {
    const enabledSet = new Set(playlists.filter((p) => p.enabled).map((p) => p.id));
    return allChannels.filter((ch) => enabledSet.has(ch.playlistId));
  }, [playlists, allChannels]);

  const hasRealPlaylist = useMemo(
    () => playlists.some((p) => !p.isSample && p.enabled),
    [playlists]
  );

  const selectedChannel = useMemo(
    () =>
      enabledChannels.find((c) => c.id === selectedChannelId) ||
      enabledChannels[0] ||
      null,
    [enabledChannels, selectedChannelId]
  );

  const navigate = useCallback(
    (next: ScreenId) => {
      if (next === screen) return;
      setHistory((prev) => [...prev.slice(-15), screen]);
      if (next !== 'vod') setInitialVodItem(null);
      setScreen(next);
    },
    [screen]
  );

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) {
        setScreen('home');
        return [];
      }
      const next = prev[prev.length - 1];
      setScreen(next);
      return prev.slice(0, -1);
    });
  }, []);

  // Global BACK and M (Menu) remote handling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen === 'player') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMenuOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (menuOpen) {
          e.preventDefault();
          setMenuOpen(false);
        } else if (screen !== 'home') {
          e.preventDefault();
          goBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, goBack, menuOpen]);

  const recordRecent = useCallback((channelId: string) => {
    setRecentChannelIds((prev) => [channelId, ...prev.filter((id) => id !== channelId)].slice(0, 12));
  }, []);

  const handleOpenChannel = useCallback(
    (ch: Channel, fullscreen = false) => {
      setSelectedChannelId(ch.id);
      recordRecent(ch.id);
      navigate(fullscreen ? 'player' : 'channels');
    },
    [navigate, recordRecent]
  );

  const handleToggleFavorite = useCallback((channelId: string) => {
    setFavorites((prev) =>
      prev.includes(channelId) ? prev.filter((id) => id !== channelId) : [...prev, channelId]
    );
  }, []);

  const handleToggleWatchlist = useCallback((vodId: string) => {
    setWatchlistIds((prev) =>
      prev.includes(vodId) ? prev.filter((id) => id !== vodId) : [...prev, vodId]
    );
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRefreshEpg = useCallback(
    async (explicitUrl?: string) => {
      const targetUrl = (explicitUrl ?? settings.epgUrl).trim();
      if (!targetUrl) {
        setEpgError('EPG (XMLTV) ünvanı daxil edilməyib.');
        showToast('EPG URL təyin edilməyib.');
        return;
      }
      setEpgLoading(true);
      setEpgError(null);
      try {
        const res = await proxyFetch(targetUrl, 'text');
        if (!res.ok || !res.body) {
          throw new Error(res.error || 'XMLTV faylı yüklənmədi.');
        }
        const parsed = parseXmltv(res.body, allChannels);
        setEpgProgrammes(parsed.programmes);
        const nowStr = new Date().toLocaleString('az-AZ');
        setSettings((prev) => ({ ...prev, epgUrl: targetUrl, epgLastUpdated: nowStr }));
        showToast(`EPG yeniləndi: ${parsed.programmes.length} proqram.`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'XMLTV oxunma xətası.';
        setEpgError(msg);
        showToast(`EPG xətası: ${msg}`);
      } finally {
        setEpgLoading(false);
      }
    },
    [allChannels, settings.epgUrl, showToast]
  );

  const handleAddParsedPlaylist = useCallback(
    (playlist: Playlist, channels: Channel[], detectedEpgUrl?: string) => {
      setPlaylists((prev) => {
        // Keep existing real playlists; place new real playlist cleanly
        return [...prev, playlist];
      });
      setAllChannels((prev) => [...prev, ...channels]);
      if (channels[0]) setSelectedChannelId(channels[0].id);
      if (detectedEpgUrl && !settings.epgUrl) {
        setSettings((prev) => ({ ...prev, epgUrl: detectedEpgUrl }));
      }
      showToast(`${playlist.name}: ${channels.length} kanal əlavə edildi.`);
    },
    [settings.epgUrl, showToast]
  );

  const handleRefreshPlaylist = useCallback(
    async (id: string) => {
      const target = playlists.find((p) => p.id === id);
      if (!target) return;
      // Prevent overlapping refreshes of the same playlist while allowing different playlists to refresh together.
      if (refreshingPlaylistIdsRef.current.has(id)) return;
      if (target.isSample || target.type === 'm3u_file') {
        showToast('Yalnız URL və ya Xtream playlistləri onlayn yenilənə bilər.');
        return;
      }

      refreshingPlaylistIdsRef.current.add(id);
      setRefreshingId(id);
      try {
        if (target.type === 'm3u_url' && target.url) {
          const res = await proxyFetch(target.url, 'text');
          if (!res.ok || !res.body) {
            throw new Error(res.error || 'Playlist endirilmədi.');
          }
          const parsed = parseM3uPlaylist(res.body, target.id, 1);
          if (parsed.channels.length === 0) {
            throw new Error('Cavabda etibarlı kanal tapılmadı — mövcud siyahı qorunub saxlanıldı.');
          }
          // Replace only on success; never wipe working playlist on failure
          setAllChannels((prev) => [
            ...prev.filter((c) => c.playlistId !== target.id),
            ...parsed.channels,
          ]);
          setPlaylists((prev) =>
            prev.map((p) =>
              p.id === target.id
                ? {
                    ...p,
                    channelCount: parsed.channels.length,
                    lastUpdated: new Date().toLocaleString('az-AZ'),
                    lastError: null,
                  }
                : p
            )
          );
          showToast(`${target.name} yeniləndi (${parsed.channels.length} kanal).`);
        } else if (target.type === 'xtream' && target.xtreamAccountId) {
          const acc = xtreamAccounts.find((a) => a.id === target.xtreamAccountId);
          if (!acc) throw new Error('Əlaqəli Xtream hesabı tapılmadı.');
          const res = await connectXtreamAccount({
            accountId: acc.id,
            serverUrl: acc.serverUrl,
            username: acc.username,
            password: acc.password,
          });
          setAllChannels((prev) => [
            ...prev.filter((c) => c.playlistId !== target.id),
            ...res.channels,
          ]);
          setVodItems((prev) => [
            ...prev.filter((v) => !v.id.startsWith(`xtream_${acc.id}:`)),
            ...res.vodItems,
          ]);
          setPlaylists((prev) =>
            prev.map((p) =>
              p.id === target.id
                ? {
                    ...p,
                    channelCount: res.liveCount,
                    lastUpdated: new Date().toLocaleString('az-AZ'),
                    lastError: null,
                  }
                : p
            )
          );
          showToast(`${target.name} yeniləndi (${res.liveCount} kanal).`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Yeniləmə xətası.';
        setPlaylists((prev) =>
          prev.map((p) => (p.id === target.id ? { ...p, lastError: msg } : p))
        );
        showToast(`Xəta (${target.name}): ${msg}`);
      } finally {
        refreshingPlaylistIdsRef.current.delete(id);
        setRefreshingId((current) => {
          if (current !== id) return current;
          const stillRefreshing = Array.from(refreshingPlaylistIdsRef.current);
          return stillRefreshing.length ? stillRefreshing[stillRefreshing.length - 1] : null;
        });
      }
    },
    [playlists, xtreamAccounts, showToast]
  );

  // Refresh Turkish and Russian movie/series metadata at startup and every 24 hours.
  // TMDB supplies posters and metadata only; it does not provide playable video streams.
  useEffect(() => {
    const apiKey = settings.tmdbApiKey?.trim();
    if (!apiKey) return;
    let cancelled = false;
    const refreshCatalog = async () => {
      try {
        const catalog = await fetchTmdbCatalog(apiKey);
        if (!cancelled && catalog.length) {
          setVodItems((prev) => [
            ...catalog,
            ...prev.filter((item) => !item.id.startsWith('tmdb:')),
          ]);
        }
      } catch (error) {
        console.warn('TMDB catalog refresh failed:', error);
      }
    };
    void refreshCatalog();
    const timer = window.setInterval(() => void refreshCatalog(), 24 * 60 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [settings.tmdbApiKey]);

  // Refresh maintained Azerbaijani, Russian and Turkish public playlists at startup and every 24 hours.
  // A failed refresh leaves the previously loaded channel list intact.
  useEffect(() => {
    if (!settings.autoRefreshEnabled) return;
    const maintainedIds = ['iptv_org_az', 'iptv_org_ru', 'turkiye_daily_free'];
    const maintainedPlaylists = playlists.filter(
      (playlist) => maintainedIds.includes(playlist.id) && playlist.enabled && playlist.type === 'm3u_url'
    );
    if (!maintainedPlaylists.length) return;
    const firstRefresh = window.setTimeout(() => {
      maintainedPlaylists.forEach((playlist) => void handleRefreshPlaylist(playlist.id));
    }, 1500);
    const dailyRefresh = window.setInterval(() => {
      maintainedPlaylists.forEach((playlist) => void handleRefreshPlaylist(playlist.id));
    }, 24 * 60 * 60 * 1000);
    return () => {
      window.clearTimeout(firstRefresh);
      window.clearInterval(dailyRefresh);
    };
  }, []);

  const handleRenamePlaylist = useCallback((id: string, newName: string) => {
    setPlaylists((prev) => prev.map((p) => (p.id === id ? { ...p, name: newName } : p)));
  }, []);

  const handleDeletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    setAllChannels((prev) => prev.filter((c) => c.playlistId !== id));
    showToast('Playlist silindi.');
  }, [showToast]);

  const handleTogglePlaylist = useCallback((id: string) => {
    setPlaylists((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  }, []);

  const handleXtreamConnected = useCallback(
    (account: XtreamAccount, channels: Channel[], newVodItems: VodItem[]) => {
      setXtreamAccounts((prev) => [...prev, account]);
      const linkedPlaylist: Playlist = {
        id: `xtream_${account.id}`,
        name: `Xtream: ${account.name}`,
        type: 'xtream',
        enabled: true,
        channelCount: channels.length,
        lastUpdated: account.lastUpdated,
        autoRefreshHours: 12,
        xtreamAccountId: account.id,
      };
      setPlaylists((prev) => [...prev, linkedPlaylist]);
      setAllChannels((prev) => [...prev, ...channels]);
      if (newVodItems.length > 0) {
        setVodItems((prev) => [
          ...newVodItems,
          ...prev.filter((v) => !v.isConfiguredDemo),
        ]);
      }
      if (channels[0]) setSelectedChannelId(channels[0].id);
      showToast(`Xtream qoşuldu: ${channels.length} canlı kanal.`);
    },
    [showToast]
  );

  const handleDeleteXtreamAccount = useCallback(
    (accountId: string) => {
      setXtreamAccounts((prev) => prev.filter((a) => a.id !== accountId));
      setPlaylists((prev) => prev.filter((p) => p.xtreamAccountId !== accountId));
      setAllChannels((prev) => prev.filter((c) => c.playlistId !== `xtream_${accountId}`));
      setVodItems((prev) => {
        const remaining = prev.filter((v) => !v.id.startsWith(`xtream_${accountId}:`));
        return remaining.length ? remaining : SAMPLE_VOD_ITEMS;
      });
      showToast('Xtream hesabı silindi.');
    },
    [showToast]
  );

  const handleExportBackup = useCallback(() => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      playlists,
      channels: allChannels,
      xtreamAccounts: xtreamAccounts.map(({ password: _pw, ...rest }) => rest),
      favorites,
      settings,
      watchlistIds,
      recentlyWatchedIds: recentChannelIds,
    };
    exportBackupFile(payload);
    showToast('Backup faylı yükləndi.');
  }, [playlists, allChannels, xtreamAccounts, favorites, settings, watchlistIds, recentChannelIds, showToast]);

  const handleImportBackup = useCallback(
    (payload: BackupPayload) => {
      setPlaylists(payload.playlists);
      setAllChannels(payload.channels);
      if (Array.isArray(payload.favorites)) setFavorites(payload.favorites);
      if (payload.settings) setSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
      if (Array.isArray(payload.watchlistIds)) setWatchlistIds(payload.watchlistIds);
      if (Array.isArray(payload.recentlyWatchedIds)) setRecentChannelIds(payload.recentlyWatchedIds);
      showToast('Backup uğurla bərpa edildi.');
    },
    [showToast]
  );

  const handleClearAllData = useCallback(() => {
    clearAppStorage();
    setPlaylists(SAMPLE_PLAYLISTS);
    setAllChannels(SAMPLE_CHANNELS);
    setXtreamAccounts([]);
    setEpgProgrammes([]);
    setVodItems(SAMPLE_VOD_ITEMS);
    setFavorites([]);
    setWatchlistIds([]);
    setRecentChannelIds([]);
    setRecordings(INITIAL_RECORDINGS);
    setSettings(DEFAULT_SETTINGS);
    setSelectedChannelId(SAMPLE_CHANNELS[0]?.id || null);
    showToast('Yerli yaddaş sıfırlandı.');
  }, [showToast]);

  const handleStartQuickRecord = useCallback(
    (ch: Channel) => {
      if (!ch.streamUrl) {
        const entry: RecordingEntry = {
          id: `rec_${Date.now()}`,
          channelId: ch.id,
          channelName: ch.name,
          title: ch.name,
          status: 'failed',
          startTime: Date.now(),
          endTime: Date.now(),
          progressPercent: 0,
          errorMessage: 'Yayım ünvanı yoxdur — real yazı başladılmadı.',
        };
        setRecordings((prev) => [entry, ...prev]);
        return;
      }
      const entry: RecordingEntry = {
        id: `rec_${Date.now()}`,
        channelId: ch.id,
        channelName: ch.name,
        title: `${ch.name} — Yazı`,
        status: 'scheduled',
        startTime: Date.now(),
        endTime: Date.now() + 60 * 60 * 1000,
        progressPercent: 0,
        errorMessage:
          'Qeyd: Brauzer mühitində IPTV yazısı yalnız CORS icazəli və DRM-siz yayımlarda dəstəklənir.',
      };
      setRecordings((prev) => [entry, ...prev]);
    },
    []
  );

  const fontClass = settings.fontScale === 'large' ? 'text-[106%]' : '';

  return (
    <div className={`h-screen w-screen overflow-hidden bg-[#050505] text-white ${fontClass}`}>
      {screen === 'home' && (
        <HomeScreen
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          channels={enabledChannels}
          vodItems={vodItems}
          clockText={clockText}
          showClock={settings.showClock}
          onOpenChannel={handleOpenChannel}
          onOpenVod={(item) => {
            setInitialVodItem(item);
            navigate('vod');
          }}
          hasRealPlaylist={hasRealPlaylist}
        />
      )}

      {screen === 'epg' && (
        <EpgScreen
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          channels={enabledChannels}
          programmes={epgProgrammes}
          epgUrl={settings.epgUrl}
          epgLastUpdated={settings.epgLastUpdated}
          epgLoading={epgLoading}
          epgError={epgError}
          onRefreshEpg={handleRefreshEpg}
          onOpenChannel={handleOpenChannel}
          clockText={clockText}
        />
      )}

      {screen === 'channels' && (
        <ChannelListScreen
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          channels={enabledChannels}
          programmes={epgProgrammes}
          selectedChannel={selectedChannel}
          onSelectChannel={(ch) => setSelectedChannelId(ch.id)}
          onOpenFullscreen={(ch) => handleOpenChannel(ch, true)}
          previewDelayMs={settings.previewDelayMs}
          clockText={clockText}
          showClock={settings.showClock}
        />
      )}

      {screen === 'player' && (
        <FullscreenPlayerScreen
          channel={selectedChannel}
          channels={enabledChannels}
          programmes={epgProgrammes}
          isFavorite={selectedChannel ? favorites.includes(selectedChannel.id) : false}
          aspectRatio={settings.defaultAspectRatio}
          onChangeAspectRatio={(mode) => handleUpdateSettings({ defaultAspectRatio: mode })}
          onToggleFavorite={handleToggleFavorite}
          onSwitchChannel={(ch) => {
            setSelectedChannelId(ch.id);
            recordRecent(ch.id);
          }}
          onBack={goBack}
          onNavigate={navigate}
          onStartQuickRecord={handleStartQuickRecord}
        />
      )}

      {screen === 'add-playlist' && (
        <AddPlaylistScreen
          existingPlaylists={playlists}
          onNavigate={navigate}
          onAddParsedPlaylist={handleAddParsedPlaylist}
          nextChannelNumber={allChannels.length + 1}
        />
      )}

      {screen === 'playlists' && (
        <PlaylistsScreen
          playlists={playlists}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          onRefreshPlaylist={handleRefreshPlaylist}
          onRenamePlaylist={handleRenamePlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          onTogglePlaylist={handleTogglePlaylist}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          refreshingId={refreshingId}
        />
      )}

      {screen === 'xtream' && (
        <XtreamScreen
          accounts={xtreamAccounts}
          onNavigate={navigate}
          onAccountConnected={handleXtreamConnected}
          onDeleteAccount={handleDeleteXtreamAccount}
        />
      )}

      {screen === 'recordings' && (
        <RecordingsScreen
          recordings={recordings}
          channels={enabledChannels}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          onStopRecording={(id) =>
            setRecordings((prev) =>
              prev.map((r) => (r.id === id ? { ...r, status: 'completed' } : r))
            )
          }
          onDeleteRecording={(id) =>
            setRecordings((prev) => prev.filter((r) => r.id !== id))
          }
          onScheduleRecording={(entry) => setRecordings((prev) => [entry, ...prev])}
        />
      )}

      {screen === 'timeshift' && (
        <TimeshiftScreen
          channel={selectedChannel}
          onNavigate={navigate}
          onBack={goBack}
        />
      )}

      {screen === 'multiview' && (
        <MultiviewScreen
          channels={enabledChannels}
          onNavigate={navigate}
          onExpandChannel={(ch) => handleOpenChannel(ch, true)}
        />
      )}

      {screen === 'vod' && (
        <VodScreen
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          vodItems={vodItems}
          watchlistIds={watchlistIds}
          onToggleWatchlist={handleToggleWatchlist}
          vodSources={settings.vodSources}
          xtreamAccounts={xtreamAccounts}
          tmdbApiKey={settings.tmdbApiKey || ''}
          initialSelectedVod={initialVodItem}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onNavigate={navigate}
          onOpenMenu={() => setMenuOpen(true)}
          onExportBackup={handleExportBackup}
          onClearAllData={handleClearAllData}
          onRefreshEpg={handleRefreshEpg}
          clockText={clockText}
        />
      )}

      <NavDrawer
        open={menuOpen}
        activeScreen={screen}
        onClose={() => setMenuOpen(false)}
        onNavigate={navigate}
      />

      {/* Brief action feedback toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-[6px] bg-[#171717] border border-[#0878F9] text-[13.5px] text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
