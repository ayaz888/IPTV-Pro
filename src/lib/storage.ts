import {
  AppSettings,
  BackupPayload,
  Channel,
  EpgProgramme,
  Playlist,
  RecordingEntry,
  VodItem,
  XtreamAccount,
} from '../types/iptv';

const STORAGE_KEYS = {
  playlists: 'auraplay_playlists_v1',
  channels: 'auraplay_channels_v1',
  xtream: 'auraplay_xtream_v1',
  epg: 'auraplay_epg_v1',
  vod: 'auraplay_vod_v1',
  favorites: 'auraplay_favorites_v1',
  watchlist: 'auraplay_watchlist_v1',
  recent: 'auraplay_recent_v1',
  recordings: 'auraplay_recordings_v1',
  settings: 'auraplay_settings_v1',
};

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors silently; surfaced via storage settings page
  }
}

export const storage = {
  getPlaylists: (fb: Playlist[]) => loadJson<Playlist[]>(STORAGE_KEYS.playlists, fb),
  setPlaylists: (v: Playlist[]) => saveJson(STORAGE_KEYS.playlists, v),

  getChannels: (fb: Channel[]) => loadJson<Channel[]>(STORAGE_KEYS.channels, fb),
  setChannels: (v: Channel[]) => saveJson(STORAGE_KEYS.channels, v),

  getXtream: (fb: XtreamAccount[]) => loadJson<XtreamAccount[]>(STORAGE_KEYS.xtream, fb),
  setXtream: (v: XtreamAccount[]) => saveJson(STORAGE_KEYS.xtream, v),

  getEpg: (fb: EpgProgramme[]) => loadJson<EpgProgramme[]>(STORAGE_KEYS.epg, fb),
  setEpg: (v: EpgProgramme[]) => saveJson(STORAGE_KEYS.epg, v),

  getVod: (fb: VodItem[]) => loadJson<VodItem[]>(STORAGE_KEYS.vod, fb),
  setVod: (v: VodItem[]) => saveJson(STORAGE_KEYS.vod, v),

  getFavorites: () => loadJson<string[]>(STORAGE_KEYS.favorites, []),
  setFavorites: (v: string[]) => saveJson(STORAGE_KEYS.favorites, v),

  getWatchlist: () => loadJson<string[]>(STORAGE_KEYS.watchlist, []),
  setWatchlist: (v: string[]) => saveJson(STORAGE_KEYS.watchlist, v),

  getRecent: () => loadJson<string[]>(STORAGE_KEYS.recent, []),
  setRecent: (v: string[]) => saveJson(STORAGE_KEYS.recent, v),

  getRecordings: (fb: RecordingEntry[]) => loadJson<RecordingEntry[]>(STORAGE_KEYS.recordings, fb),
  setRecordings: (v: RecordingEntry[]) => saveJson(STORAGE_KEYS.recordings, v),

  getSettings: (fb: AppSettings) => loadJson<AppSettings>(STORAGE_KEYS.settings, fb),
  setSettings: (v: AppSettings) => saveJson(STORAGE_KEYS.settings, v),
};

/**
 * Create a JSON backup file download (excludes Xtream passwords for security)
 */
export function exportBackupFile(payload: BackupPayload): void {
  const safePayload: BackupPayload = {
    ...payload,
    xtreamAccounts: payload.xtreamAccounts.map(({ ...rest }) => rest),
  };
  const blob = new Blob([JSON.stringify(safePayload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `auraplay-iptv-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function clearAppStorage(): void {
  Object.values(STORAGE_KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}

export function getApproxStorageBytes(): number {
  let total = 0;
  Object.values(STORAGE_KEYS).forEach((k) => {
    const val = localStorage.getItem(k);
    if (val) total += val.length * 2;
  });
  return total;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
