import type { AppSettings, StoredAppState } from '../types/iptv';
import { DEFAULT_CHANNELS, DEFAULT_PLAYLIST_ID, DEFAULT_PLAYLISTS } from './defaultData';

const STORAGE_KEY = 'auraplay_iptv_state_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  playbackEngine: 'auto',
  aspectRatio: 'contain',
  autoFallbackToProxy: true,
  showOsdOnSwitch: true,
  epgUrl: '',
  muted: false,
  volume: 1,
  startupScreen: 'home',
};

export function createInitialState(): StoredAppState {
  return {
    version: 2,
    playlists: [...DEFAULT_PLAYLISTS],
    channelsByPlaylist: {
      [DEFAULT_PLAYLIST_ID]: [...DEFAULT_CHANNELS],
    },
    favorites: ['az_aztv', 'az_cbcsport', 'tr_trt1'],
    recentIds: [],
    activeChannelId: 'az_aztv',
    epg: {
      sourceUrl: '',
      lastUpdated: null,
      lastError: null,
      channels: [],
      programmes: [],
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadStoredState(): StoredAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<StoredAppState>;
    if (!parsed || typeof parsed !== 'object') return createInitialState();

    const playlists = Array.isArray(parsed.playlists) && parsed.playlists.length > 0
      ? parsed.playlists
      : [...DEFAULT_PLAYLISTS];
    const channelsByPlaylist =
      parsed.channelsByPlaylist && typeof parsed.channelsByPlaylist === 'object'
        ? parsed.channelsByPlaylist
        : { [DEFAULT_PLAYLIST_ID]: [...DEFAULT_CHANNELS] };

    return {
      version: 2,
      playlists,
      channelsByPlaylist,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
      activeChannelId:
        typeof parsed.activeChannelId === 'string' ? parsed.activeChannelId : null,
      epg: {
        sourceUrl: parsed.epg?.sourceUrl || '',
        lastUpdated: parsed.epg?.lastUpdated || null,
        lastError: parsed.epg?.lastError || null,
        channels: Array.isArray(parsed.epg?.channels) ? parsed.epg.channels : [],
        programmes: Array.isArray(parsed.epg?.programmes) ? parsed.epg.programmes : [],
      },
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return createInitialState();
  }
}

export function saveStoredState(state: StoredAppState): void {
  try {
    // Cap persisted EPG programmes to keep localStorage fast on Android TV WebView
    const trimmedProgrammes = state.epg.programmes.slice(0, 6000);
    const toStore: StoredAppState = {
      ...state,
      epg: {
        ...state.epg,
        programmes: trimmedProgrammes,
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // If quota exceeded, persist everything except bulky EPG programmes
    try {
      const lite: StoredAppState = {
        ...state,
        epg: {
          ...state.epg,
          programmes: [],
        },
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lite));
    } catch {
      // ignore storage failure
    }
  }
}
