import {
  AppSettings,
  CategoryDef,
  Channel,
  Playlist,
  RecordingEntry,
  VodItem,
} from '../types/iptv';
import azM3u from './azerbaijan.m3u?raw';
import { parseM3uPlaylist } from './parsers';

/** Exact 8 sidebar categories in required order */
export const CATEGORIES: CategoryDef[] = [
  { id: 'all', label: 'Bütün kanallar' },
  { id: 'movies', label: 'Kino' },
  { id: 'news', label: 'Xəbərlər' },
  { id: 'sports', label: 'İdman' },
  { id: 'music', label: 'Musiqi' },
  { id: 'cartoons', label: 'Cizgi filmləri' },
  { id: 'entertainment', label: 'Əyləncə' },
  { id: 'other', label: 'Digər kanallar' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  autoRefreshEnabled: true,
  autoRefreshIntervalHours: 12,
  epgUrl: '',
  epgLastUpdated: null,
  previewDelayMs: 600,
  defaultAspectRatio: 'fit',
  decoderPreference: 'auto',
  bufferSize: 'balanced',
  showChannelNumbers: true,
  showClock: true,
  compactRows: false,
  fontScale: 'normal',
  autoPlayLastChannel: false,
  languageFilter: 'all',
  vodSources: [
    {
      id: 'tvdiziler',
      name: 'TVDiziler',
      url: '',
      configured: false,
      note: 'Təsdiqlənmiş rəsmi ünvanı Parametrlər bölməsindən daxil edin.',
    },
    {
      id: 'filmmakinesi',
      name: 'FilmMakinəsi',
      url: '',
      configured: false,
      note: 'Təsdiqlənmiş rəsmi ünvanı Parametrlər bölməsindən daxil edin.',
    },
    {
      id: 'kinogo',
      name: 'Kinogo',
      url: '',
      configured: false,
      note: 'Ünvan təyin edilməyib — doğrulandıqdan sonra əlavə edilə bilər.',
    },
  ],
};

/**
 * First-install channel pack: candidate public HLS endpoints bundled with the app.
 * Reachability varies by broadcaster, region, and ISP; playback is not guaranteed.
 */
const INITIAL_AZ_PLAYLIST_ID = 'sample_az';
const INITIAL_AZ_CHANNELS: Channel[] = parseM3uPlaylist(
  azM3u,
  INITIAL_AZ_PLAYLIST_ID
).channels;

export const SAMPLE_PLAYLISTS: Playlist[] = [
  {
    id: INITIAL_AZ_PLAYLIST_ID,
    name: 'Azərbaycan kanalları',
    type: 'sample',
    enabled: true,
    channelCount: INITIAL_AZ_CHANNELS.length,
    lastUpdated: new Date().toLocaleString('az-AZ'),
    autoRefreshHours: 24,
    isSample: true,
  },
];

export const SAMPLE_CHANNELS: Channel[] = INITIAL_AZ_CHANNELS;

/**
 * Original placeholder catalog metadata for VOD screen layout when no Xtream VOD library is loaded.
 * Uses clean typographic poster panels and does not claim unlicensed playback.
 */
export const SAMPLE_VOD_ITEMS: VodItem[] = [
  {
    id: 'sample_vod_1',
    title: 'Xəzər Sərhədi',
    type: 'movie',
    year: 2025,
    genre: 'Dram · Kino',
    categoryId: 'movies',
    duration: '1 sa 58 dəq',
    synopsis: 'Xtream Codes və ya M3U VOD mənbəyini qoşduqda öz film kitabxananız burada göstəriləcək.',
    posterPalette: ['#17273b', '#090f17'],
    sourceName: 'Nümunə Kataloq',
    language: 'AZ',
    isConfiguredDemo: true,
  },
  {
    id: 'sample_vod_2',
    title: 'Gecə Ekspresi',
    type: 'movie',
    year: 2024,
    genre: 'Triller · Kino',
    categoryId: 'movies',
    duration: '2 sa 04 dəq',
    synopsis: 'Şəxsi IPTV kitabxananızdakı filmlər üçün poster, təsvir və davam etmə dəstəyi.',
    posterPalette: ['#2c1c16', '#0e0907'],
    sourceName: 'Nümunə Kataloq',
    language: 'TR',
    isConfiguredDemo: true,
  },
  {
    id: 'sample_vod_3',
    title: 'Bakı Axşamları',
    type: 'series',
    year: 2025,
    genre: 'Serial · Əyləncə',
    categoryId: 'entertainment',
    synopsis: 'Seriallar üçün mövsüm və seriya seçimi, izləmə siyahısı və sonuncu baxış yeri.',
    posterPalette: ['#1c2920', '#0a0f0c'],
    sourceName: 'Nümunə Kataloq',
    language: 'AZ',
    isConfiguredDemo: true,
    episodes: [
      { id: 'ep1', season: 1, episode: 1, title: '1-ci bölüm — Başlanğıc', duration: '44 dəq' },
      { id: 'ep2', season: 1, episode: 2, title: '2-ci bölüm — Yol ayrıcı', duration: '46 dəq' },
      { id: 'ep3', season: 1, episode: 3, title: '3-cü bölüm — Qayıdış', duration: '42 dəq' },
    ],
  },
  {
    id: 'sample_vod_4',
    title: 'Kainatın Səsi',
    type: 'movie',
    year: 2024,
    genre: 'Sənədli · Kino',
    categoryId: 'other',
    duration: '1 sa 32 dəq',
    synopsis: 'Quraşdırılmış film mənbələri: TVDiziler, FilmMakinəsi və Kinogo (ünvan təyin edilməyib).',
    posterPalette: ['#221b30', '#0c0912'],
    sourceName: 'Nümunə Kataloq',
    language: 'RU',
    isConfiguredDemo: true,
  },
  {
    id: 'sample_vod_5',
    title: 'Ulduz Komandası',
    type: 'series',
    year: 2025,
    genre: 'Cizgi · Ailə',
    categoryId: 'cartoons',
    synopsis: 'Uşaq və ailə məzmunu üçün rahat böyük şriftli TV kataloq görünüşü.',
    posterPalette: ['#14282e', '#080f12'],
    sourceName: 'Nümunə Kataloq',
    language: 'TR',
    isConfiguredDemo: true,
    episodes: [
      { id: 'ce1', season: 1, episode: 1, title: '1-ci bölüm — İlk səyahət', duration: '24 dəq' },
      { id: 'ce2', season: 1, episode: 2, title: '2-ci bölüm — Yeni dost', duration: '23 dəq' },
    ],
  },
];

export const INITIAL_RECORDINGS: RecordingEntry[] = [];
