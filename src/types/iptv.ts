export type ScreenId =
  | 'home'
  | 'epg'
  | 'channels'
  | 'player'
  | 'add-playlist'
  | 'playlists'
  | 'xtream'
  | 'recordings'
  | 'timeshift'
  | 'multiview'
  | 'vod'
  | 'settings';

export type CategoryId =
  | 'all'
  | 'movies'
  | 'news'
  | 'sports'
  | 'music'
  | 'cartoons'
  | 'entertainment'
  | 'other';

export interface CategoryDef {
  id: CategoryId;
  label: string;
}

export type PlaylistType = 'm3u_url' | 'm3u_file' | 'xtream' | 'sample';

export interface Playlist {
  id: string;
  name: string;
  type: PlaylistType;
  url?: string;
  epgUrl?: string;
  enabled: boolean;
  channelCount: number;
  lastUpdated: string | null;
  autoRefreshHours: number; // 0 = off
  lastError?: string | null;
  xtreamAccountId?: string;
  isSample?: boolean;
}

export interface XtreamAccount {
  id: string;
  name: string;
  serverUrl: string;
  username: string;
  /** Stored only locally for authorized connection; never printed in logs */
  password: string;
  enabled: boolean;
  status: 'connected' | 'error' | 'idle';
  lastError?: string | null;
  liveCount: number;
  vodCount: number;
  seriesCount: number;
  lastUpdated: string | null;
  expirationDate?: string | null;
}

export interface Channel {
  /** Collision-safe ID: `${playlistId}:${localKey}` */
  id: string;
  playlistId: string;
  number: number;
  name: string;
  logo?: string;
  logoBg?: string;
  logoText?: string;
  group: string;
  categoryId: CategoryId;
  streamUrl: string;
  tvgId?: string;
  language?: 'AZ' | 'TR' | 'RU' | 'INT';
  catchupSupported?: boolean;
  isFavorite?: boolean;
  quality?: 'HD' | 'FHD' | '4K' | 'SD';
}

export interface EpgProgramme {
  id: string;
  channelId: string;
  tvgId: string;
  title: string;
  description?: string;
  start: number; // epoch ms
  end: number;   // epoch ms
  category?: string;
}

export interface VodEpisode {
  id: string;
  season: number;
  episode: number;
  title: string;
  duration?: string;
  streamUrl?: string;
  synopsis?: string;
  stillUrl?: string;
}

export interface VodItem {
  id: string;
  title: string;
  type: 'movie' | 'series';
  year?: number;
  genre: string;
  categoryId: CategoryId;
  duration?: string;
  rating?: string;
  synopsis: string;
  posterUrl?: string;
  posterPalette: [string, string];
  streamUrl?: string;
  sourceName: string;
  language?: string;
  inWatchlist?: boolean;
  progressPercent?: number;
  episodes?: VodEpisode[];
  isConfiguredDemo?: boolean;
  tmdbId?: number;
  xtreamSeriesId?: string;
  xtreamAccountId?: string;
}

export interface VodSourceConfig {
  id: string;
  name: string;
  url: string;
  configured: boolean;
  note: string;
}

export interface RecordingEntry {
  id: string;
  channelId?: string;
  channelName: string;
  title: string;
  status: 'recording' | 'scheduled' | 'completed' | 'failed';
  startTime: number;
  endTime: number;
  progressPercent: number;
  sizeBytes?: number;
  errorMessage?: string;
  blobUrl?: string;
}

export type AspectRatioMode = 'fit' | 'fill' | '16:9' | '4:3';
export type MultiviewLayout = '1+1' | '2+1' | '1+2';

export interface AppSettings {
  autoRefreshEnabled: boolean;
  autoRefreshIntervalHours: number;
  epgUrl: string;
  epgLastUpdated: string | null;
  previewDelayMs: number;
  defaultAspectRatio: AspectRatioMode;
  decoderPreference: 'auto' | 'hardware' | 'software';
  bufferSize: 'low' | 'balanced' | 'high';
  showChannelNumbers: boolean;
  showClock: boolean;
  compactRows: boolean;
  fontScale: 'normal' | 'large';
  autoPlayLastChannel: boolean;
  languageFilter: 'all' | 'AZ' | 'TR' | 'RU';
  vodSources: VodSourceConfig[];
  tmdbApiKey: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  playlists: Playlist[];
  channels: Channel[];
  xtreamAccounts: Omit<XtreamAccount, 'password'>[];
  favorites: string[];
  settings: AppSettings;
  watchlistIds: string[];
  recentlyWatchedIds: string[];
}
