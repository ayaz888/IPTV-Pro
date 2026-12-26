export type ScreenId =
  | 'home'
  | 'channels'
  | 'epg'
  | 'favorites'
  | 'recent'
  | 'playlists'
  | 'settings'
  | 'player';

export type AspectRatioMode = 'contain' | 'cover' | 'fill' | '16:9' | '4:3';

export type PlaybackEngineMode = 'auto' | 'direct' | 'proxy' | 'native';

export type ChannelAvailability =
  | 'verified'
  | 'needs-proxy'
  | 'unavailable'
  | 'unknown';

export interface Channel {
  id: string;
  playlistId: string;
  number: number;
  name: string;
  tvgId: string;
  tvgName: string;
  logo: string;
  group: string;
  /** Automatically inferred TV genre, independent from the country/playlist group. */
  category?: string;
  url: string;
  referer?: string;
  userAgent?: string;
  quality?: string;
  availability: ChannelAvailability;
  availabilityNote?: string;
  requiresProxy?: boolean;
}

export type PlaylistSourceType = 'url' | 'file' | 'xtream' | 'builtin';

export interface Playlist {
  id: string;
  name: string;
  type: PlaylistSourceType;
  sourceUrl?: string;
  xtreamHost?: string;
  xtreamUser?: string;
  xtreamPass?: string;
  enabled: boolean;
  channelCount: number;
  lastUpdated: string | null;
  lastError: string | null;
  defaultGroup?: string;
  isDefault?: boolean;
  /** Version of the built-in multi-source channel pack already applied. */
  sourceVersion?: number;
}

export interface EpgChannel {
  id: string;
  displayName: string;
  icon?: string;
}

export interface EpgProgramme {
  id: string;
  channelId: string;
  start: number; // epoch ms
  stop: number; // epoch ms
  title: string;
  desc: string;
  category?: string;
}

export interface EpgData {
  sourceUrl: string;
  lastUpdated: string | null;
  lastError: string | null;
  channels: EpgChannel[];
  programmes: EpgProgramme[];
}

export interface TrackOption {
  id: number;
  label: string;
  lang?: string;
  active: boolean;
}

export interface StreamProbeResult {
  ok: boolean;
  url: string;
  finalUrl: string;
  status: number;
  cors: string | null;
  contentType: string;
  isHttpCleartext: boolean;
  needsProxy: boolean;
  manifestValid: boolean;
  segmentStatus: number | null;
  segmentContentType?: string;
  segmentCors?: string | null;
  codecs?: string | null;
  resolution?: string | null;
  latencyMs: number;
  reason: string;
}

export interface AppSettings {
  playbackEngine: PlaybackEngineMode;
  aspectRatio: AspectRatioMode;
  autoFallbackToProxy: boolean;
  showOsdOnSwitch: boolean;
  epgUrl: string;
  muted: boolean;
  volume: number;
  startupScreen: Exclude<ScreenId, 'player'>;
}

export interface StoredAppState {
  version: number;
  playlists: Playlist[];
  channelsByPlaylist: Record<string, Channel[]>;
  favorites: string[];
  recentIds: string[];
  activeChannelId: string | null;
  epg: EpgData;
  settings: AppSettings;
}
