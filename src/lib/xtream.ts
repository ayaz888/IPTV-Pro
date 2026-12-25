import { Channel, VodItem } from '../types/iptv';
import { inferCategory, inferLanguage, inferQuality } from './parsers';

export interface ProxyFetchResponse {
  ok: boolean;
  status?: number;
  contentType?: string;
  body?: string;
  error?: string;
}

export async function proxyFetch(
  url: string,
  mode: 'text' | 'json' | 'head' = 'text'
): Promise<ProxyFetchResponse> {
  const res = await fetch('/api/proxy-fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, mode }),
  });
  if (!res.ok) {
    return { ok: false, error: `Proksi server xətası: HTTP ${res.status}` };
  }
  return (await res.json()) as ProxyFetchResponse;
}

export function normalizeServerUrl(url: string): string {
  let trimmed = url.trim().replace(/\/+$/, '');
  if (trimmed && !/^https?:\/\//i.test(trimmed)) {
    trimmed = `http://${trimmed}`;
  }
  return trimmed;
}

export interface XtreamConnectResult {
  channels: Channel[];
  vodItems: VodItem[];
  liveCount: number;
  vodCount: number;
  seriesCount: number;
  expirationDate?: string | null;
}

const POSTER_PALETTES: [string, string][] = [
  ['#162236', '#0a0f18'],
  ['#2b1a14', '#100a08'],
  ['#1b241c', '#0b0f0c'],
  ['#24192d', '#0e0a12'],
  ['#15272e', '#091014'],
];

/**
 * Connect to an authorized Xtream Codes server via player_api.php.
 * Never logs passwords to console.
 */
export async function connectXtreamAccount(params: {
  accountId: string;
  serverUrl: string;
  username: string;
  password: string;
}): Promise<XtreamConnectResult> {
  const base = normalizeServerUrl(params.serverUrl);
  const authQuery = `username=${encodeURIComponent(params.username)}&password=${encodeURIComponent(
    params.password
  )}`;
  const authUrl = `${base}/player_api.php?${authQuery}`;

  const authRes = await proxyFetch(authUrl, 'json');
  if (!authRes.ok || !authRes.body) {
    throw new Error(authRes.error || 'Xtream serverinə qoşulmaq alınmadı.');
  }

  let authJson: {
    user_info?: {
      auth?: number;
      status?: string;
      exp_date?: string | number | null;
      message?: string;
    };
  };

  try {
    authJson = JSON.parse(authRes.body);
  } catch {
    throw new Error('Server etibarlı Xtream JSON cavabı qaytarmadı.');
  }

  if (!authJson.user_info || Number(authJson.user_info.auth) !== 1) {
    throw new Error('İstifadəçi adı və ya şifrə yanlışdır (auth uğursuz).');
  }

  const expRaw = authJson.user_info.exp_date;
  const expirationDate =
    expRaw && Number(expRaw) > 0
      ? new Date(Number(expRaw) * 1000).toLocaleDateString('az-AZ')
      : null;

  // Fetch categories and streams in parallel
  const [liveCatRes, liveRes, vodCatRes, vodRes, seriesRes] = await Promise.all([
    proxyFetch(`${base}/player_api.php?${authQuery}&action=get_live_categories`, 'json'),
    proxyFetch(`${base}/player_api.php?${authQuery}&action=get_live_streams`, 'json'),
    proxyFetch(`${base}/player_api.php?${authQuery}&action=get_vod_categories`, 'json'),
    proxyFetch(`${base}/player_api.php?${authQuery}&action=get_vod_streams`, 'json'),
    proxyFetch(`${base}/player_api.php?${authQuery}&action=get_series`, 'json'),
  ]);

  const safeParseArray = (raw?: string): Record<string, unknown>[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const liveCatMap = new Map<string, string>();
  for (const cat of safeParseArray(liveCatRes.body)) {
    liveCatMap.set(String(cat.category_id), String(cat.category_name || 'Digər kanallar'));
  }

  const vodCatMap = new Map<string, string>();
  for (const cat of safeParseArray(vodCatRes.body)) {
    vodCatMap.set(String(cat.category_id), String(cat.category_name || 'Kino'));
  }

  const liveRaw = safeParseArray(liveRes.body);
  const channels: Channel[] = liveRaw.map((item, idx) => {
    const name = String(item.name || `Kanal ${idx + 1}`);
    const streamId = String(item.stream_id || idx);
    const group = liveCatMap.get(String(item.category_id)) || 'Digər kanallar';
    const streamUrl = `${base}/live/${encodeURIComponent(params.username)}/${encodeURIComponent(
      params.password
    )}/${streamId}.m3u8`;
    return {
      id: `xtream_${params.accountId}:live:${streamId}`,
      playlistId: `xtream_${params.accountId}`,
      number: idx + 1,
      name,
      logo: typeof item.stream_icon === 'string' ? item.stream_icon : undefined,
      logoText: name.slice(0, 4).toUpperCase(),
      group,
      categoryId: inferCategory(group, name),
      streamUrl,
      tvgId: typeof item.epg_channel_id === 'string' ? item.epg_channel_id : undefined,
      language: inferLanguage(group, name),
      catchupSupported: Number(item.tv_archive || 0) === 1,
      quality: inferQuality(name),
    };
  });

  const vodRaw = safeParseArray(vodRes.body).slice(0, 120);
  const vodItems: VodItem[] = vodRaw.map((item, idx) => {
    const title = String(item.name || `Film ${idx + 1}`);
    const streamId = String(item.stream_id || idx);
    const ext = String(item.container_extension || 'mp4');
    const genre = vodCatMap.get(String(item.category_id)) || 'Kino';
    return {
      id: `xtream_${params.accountId}:vod:${streamId}`,
      title,
      type: 'movie',
      genre,
      categoryId: 'movies',
      rating: item.rating ? String(item.rating) : undefined,
      synopsis: 'Xtream Codes kitabxanasından əlavə edilmiş film.',
      posterUrl: typeof item.stream_icon === 'string' ? item.stream_icon : undefined,
      posterPalette: POSTER_PALETTES[idx % POSTER_PALETTES.length],
      streamUrl: `${base}/movie/${encodeURIComponent(params.username)}/${encodeURIComponent(
        params.password
      )}/${streamId}.${ext}`,
      sourceName: 'Xtream Codes',
    };
  });

  const seriesRaw = safeParseArray(seriesRes.body).slice(0, 80);
  for (let i = 0; i < seriesRaw.length; i++) {
    const s = seriesRaw[i];
    const title = String(s.name || `Serial ${i + 1}`);
    vodItems.push({
      id: `xtream_${params.accountId}:series:${String(s.series_id || i)}`,
      title,
      type: 'series',
      genre: typeof s.genre === 'string' && s.genre ? s.genre : 'Serial',
      categoryId: 'movies',
      rating: s.rating ? String(s.rating) : undefined,
      synopsis: typeof s.plot === 'string' && s.plot ? s.plot : 'Xtream Codes serial məlumatı.',
      posterUrl: typeof s.cover === 'string' ? s.cover : undefined,
      posterPalette: POSTER_PALETTES[(i + 2) % POSTER_PALETTES.length],
      sourceName: 'Xtream Codes',
      xtreamSeriesId: String(s.series_id || i),
      xtreamAccountId: params.accountId,
      isConfiguredDemo: false,
    });
  }

  return {
    channels,
    vodItems,
    liveCount: channels.length,
    vodCount: vodRaw.length,
    seriesCount: seriesRaw.length,
    expirationDate,
  };
}


/** Load episode streams only from the user's configured Xtream subscription. */
export async function fetchXtreamSeriesEpisodes(params: {
  serverUrl: string; username: string; password: string; seriesId: string;
}): Promise<import('../types/iptv').VodEpisode[]> {
  const base = normalizeServerUrl(params.serverUrl);
  const query = `username=${encodeURIComponent(params.username)}&password=${encodeURIComponent(params.password)}&action=get_series_info&series_id=${encodeURIComponent(params.seriesId)}`;
  const response = await proxyFetch(`${base}/player_api.php?${query}`, 'json');
  if (!response.ok || !response.body) throw new Error(response.error || 'Seriya bölümləri yüklənmədi.');
  const payload = JSON.parse(response.body) as { episodes?: Record<string, Array<Record<string, unknown>>> };
  const result: import('../types/iptv').VodEpisode[] = [];
  for (const [seasonKey, list] of Object.entries(payload.episodes || {})) {
    const season = Number(seasonKey) || 1;
    for (const [index, ep] of list.entries()) {
      const id = String(ep.id || '');
      if (!id) continue;
      const ext = String(ep.container_extension || 'mp4');
      result.push({
        id: `xtream-episode:${params.seriesId}:${id}`,
        season, episode: Number(ep.episode_num) || index + 1,
        title: String(ep.title || ep.name || `Seriya ${index + 1}`),
        duration: ep.duration ? String(ep.duration) : undefined,
        streamUrl: `${base}/series/${encodeURIComponent(params.username)}/${encodeURIComponent(params.password)}/${id}.${ext}`,
      });
    }
  }
  return result.sort((a,b) => a.season - b.season || a.episode - b.episode);
}
