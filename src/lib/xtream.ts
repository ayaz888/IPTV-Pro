import type { Channel } from '../types/iptv';

export interface XtreamCredentials {
  host: string;
  username: string;
  password: string;
}

interface XtreamCategory {
  category_id: string;
  category_name: string;
}

interface XtreamStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  epg_channel_id?: string;
  category_id?: string;
  num?: number;
}

function normalizeHost(host: string): string {
  const trimmed = host.trim().replace(/\/+$/, '');
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

async function fetchJsonViaProxy<T>(url: string): Promise<T> {
  const isNativeHost = typeof window !== 'undefined' && Boolean(window.AuraPlayNative);
  const res = isNativeHost
    ? await fetch(url)
    : await fetch(`/api/fetch-text?url=${encodeURIComponent(url)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      body?.error || `Xtream serveri HTTP ${res.status} xətası qaytardı.`
    );
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Xtream API cavabı düzgün JSON formatında deyil.');
  }
}

export async function loadXtreamChannels(
  creds: XtreamCredentials,
  playlistId: string
): Promise<{ channels: Channel[]; epgUrl: string }> {
  const host = normalizeHost(creds.host);
  const authQuery = `username=${encodeURIComponent(creds.username)}&password=${encodeURIComponent(creds.password)}`;

  // 1. Validate account info
  const infoUrl = `${host}/player_api.php?${authQuery}`;
  const info = await fetchJsonViaProxy<{ user_info?: { auth?: number; status?: string } }>(
    infoUrl
  );
  if (!info?.user_info || info.user_info.auth === 0) {
    throw new Error('Xtream Codes giriş məlumatları yanlışdır və ya hesab aktiv deyil.');
  }

  // 2. Fetch live categories and streams
  const [categories, streams] = await Promise.all([
    fetchJsonViaProxy<XtreamCategory[]>(
      `${host}/player_api.php?${authQuery}&action=get_live_categories`
    ).catch(() => []),
    fetchJsonViaProxy<XtreamStream[]>(
      `${host}/player_api.php?${authQuery}&action=get_live_streams`
    ),
  ]);

  const catMap = new Map<string, string>();
  for (const c of Array.isArray(categories) ? categories : []) {
    catMap.set(String(c.category_id), c.category_name || 'Ümumi');
  }

  const channels: Channel[] = (Array.isArray(streams) ? streams : []).map(
    (s, idx) => {
      const streamUrl = `${host}/live/${encodeURIComponent(creds.username)}/${encodeURIComponent(creds.password)}/${s.stream_id}.m3u8`;
      return {
        id: `xt_${playlistId}_${s.stream_id}`,
        playlistId,
        number: s.num || idx + 1,
        name: s.name || `Kanal ${s.stream_id}`,
        tvgId: s.epg_channel_id || '',
        tvgName: s.name || '',
        logo: s.stream_icon || '',
        group: catMap.get(String(s.category_id || '')) || 'Canlı TV',
        url: streamUrl,
        availability: streamUrl.startsWith('http://') ? 'needs-proxy' : 'unknown',
        requiresProxy: streamUrl.startsWith('http://'),
      };
    }
  );

  const epgUrl = `${host}/xmltv.php?${authQuery}`;
  return { channels, epgUrl };
}
