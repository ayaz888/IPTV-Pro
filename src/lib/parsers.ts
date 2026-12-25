import { CategoryId, Channel, EpgProgramme } from '../types/iptv';

/**
 * Map free-form M3U group-title / channel name into AuraPlay's 8 fixed categories
 */
export function inferCategory(group: string, name: string): CategoryId {
  const hay = `${group} ${name}`.toLowerCase();

  if (/(kino|film|movie|cinema|dizi|series|serial|hd film|кино|фильм|сериал|tv1000|dom kino|кинопремьера|kinopremyera)/i.test(hay)) {
    return 'movies';
  }
  if (/(xəbər|xeber|news|haber|novosti|новост|info|real tv|baku tv|tv24|cnn|bbc|euronews|вести|рбк)/i.test(hay)) {
    return 'news';
  }
  if (/(idman|sport|futbol|match|bein|tivibu|s sport|cbc sport|idman tv|матч|спорт|ufc|nba)/i.test(hay)) {
    return 'sports';
  }
  if (/(musiqi|music|muz|müzik|muzik|mtv|муз|клип|radio|hit|pop|rock)/i.test(hay)) {
    return 'music';
  }
  if (/(cizgi|cartoon|kids|uşaq|usaq|çocuk|cocuk|disney|nick|boomerang|мульт|детск|карусель)/i.test(hay)) {
    return 'cartoons';
  }
  if (/(əyləncə|eylence|entertain|show|comedy|şou|sou|eğlence|eglence|razvlech|тнт|стс|пятница|юмор)/i.test(hay)) {
    return 'entertainment';
  }
  return 'other';
}

export function inferLanguage(group: string, name: string): 'AZ' | 'TR' | 'RU' | 'INT' {
  const hay = `${group} ${name}`.toLowerCase();
  if (/(^|\W)(az|aze|azer|azərbaycan|azerbaycan|baku|bakı|itv|aztv|arb|xezer|xəzər|atv|space|lider|real tv|cbc)(\W|$)/i.test(hay)) {
    return 'AZ';
  }
  if (/(^|\W)(tr|tur|türk|turk|trt|kanald|kanal d|star tv|show tv|atv tr|fox|now|habertürk|ntv|bein|exxen)(\W|$)/i.test(hay)) {
    return 'TR';
  }
  if (/(^|\W)(ru|rus|rossiya|россия|первый|нтв|тнт|стс|рен|звезда|матч|кино|новости|мир|рус)(\W|$)|[а-яё]/i.test(hay)) {
    return 'RU';
  }
  return 'INT';
}

export function inferQuality(name: string): 'HD' | 'FHD' | '4K' | 'SD' | undefined {
  if (/\b(4k|uhd|2160p)\b/i.test(name)) return '4K';
  if (/\b(fhd|full\s*hd|1080p)\b/i.test(name)) return 'FHD';
  if (/\b(hd|720p)\b/i.test(name)) return 'HD';
  if (/\b(sd|480p)\b/i.test(name)) return 'SD';
  return undefined;
}

function parseExtInfAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrText)) !== null) {
    attrs[match[1].toLowerCase()] = match[2].trim();
  }
  return attrs;
}

export interface M3uParseResult {
  channels: Channel[];
  epgUrl?: string;
  skippedEntries: number;
  duplicateCount: number;
}

/**
 * Robust M3U / M3U8 playlist parser.
 * Recovers gracefully from malformed entries and avoids ID collisions across playlists.
 */
export function parseM3uPlaylist(
  content: string,
  playlistId: string,
  startingNumber = 1
): M3uParseResult {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  const channels: Channel[] = [];
  const seenUrls = new Set<string>();
  let epgUrl: string | undefined;
  let skippedEntries = 0;
  let duplicateCount = 0;

  let pendingMeta: {
    name: string;
    logo?: string;
    group: string;
    tvgId?: string;
    catchupSupported: boolean;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;

    if (raw.startsWith('#EXTM3U')) {
      const attrs = parseExtInfAttributes(raw);
      epgUrl = attrs['url-tvg'] || attrs['x-tvg-url'] || undefined;
      continue;
    }

    if (raw.startsWith('#EXTINF:')) {
      const commaIdx = raw.lastIndexOf(',');
      const attrPart = commaIdx >= 0 ? raw.slice(8, commaIdx) : raw.slice(8);
      const displayName = commaIdx >= 0 ? raw.slice(commaIdx + 1).trim() : '';
      const attrs = parseExtInfAttributes(attrPart);
      const group = attrs['group-title'] || 'Digər kanallar';
      const name = displayName || attrs['tvg-name'] || attrs['tvg-id'] || `Kanal ${channels.length + 1}`;
      pendingMeta = {
        name,
        logo: attrs['tvg-logo'] || undefined,
        group,
        tvgId: attrs['tvg-id'] || undefined,
        catchupSupported: Boolean(
          attrs['catchup'] || attrs['catchup-source'] || attrs['catchup-days']
        ),
      };
      continue;
    }

    if (raw.startsWith('#EXTGRP:') && pendingMeta) {
      pendingMeta.group = raw.slice(8).trim() || pendingMeta.group;
      continue;
    }

    if (raw.startsWith('#')) {
      continue;
    }

    // Treat as stream URL
    const isHttp = /^https?:\/\//i.test(raw);
    if (!isHttp) {
      skippedEntries++;
      pendingMeta = null;
      continue;
    }

    if (seenUrls.has(raw)) {
      duplicateCount++;
      pendingMeta = null;
      continue;
    }
    seenUrls.add(raw);

    const meta = pendingMeta ?? {
      name: `Kanal ${channels.length + 1}`,
      group: 'Digər kanallar',
      catchupSupported: false,
    };

    const channelIndex = channels.length;
    const id = `${playlistId}:${channelIndex}`;
    const shortText = meta.name
      .replace(/[^a-zA-Z0-9ƏəÖöÜüĞğİıŞşÇçА-Яа-яЁё ]/g, '')
      .trim()
      .slice(0, 4)
      .toUpperCase();

    channels.push({
      id,
      playlistId,
      number: startingNumber + channelIndex,
      name: meta.name,
      logo: meta.logo,
      logoText: shortText || 'TV',
      group: meta.group,
      categoryId: inferCategory(meta.group, meta.name),
      streamUrl: raw,
      tvgId: meta.tvgId,
      language: inferLanguage(meta.group, meta.name),
      catchupSupported: meta.catchupSupported,
      quality: inferQuality(meta.name),
    });

    pendingMeta = null;
  }

  return { channels, epgUrl, skippedEntries, duplicateCount };
}

/**
 * Parse XMLTV timestamp format: YYYYMMDDHHMMSS +0400 (or Z / omitted offset)
 */
export function parseXmltvDate(value: string): number | null {
  const cleaned = value.trim();
  const match = cleaned.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}|Z))?/
  );
  if (!match) return null;
  const [, y, m, d, hh, mm, ss, tz] = match;
  let iso = `${y}-${m}-${d}T${hh}:${mm}:${ss}`;
  if (!tz || tz === 'Z') {
    iso += 'Z';
  } else {
    iso += `${tz.slice(0, 3)}:${tz.slice(3)}`;
  }
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}

export interface XmltvParseResult {
  programmes: EpgProgramme[];
  channelNameMap: Record<string, string>;
}

/**
 * Real XMLTV parser using DOMParser. Matches programmes to loaded channels by tvg-id or name.
 */
export function parseXmltv(xmlString: string, channels: Channel[]): XmltvParseResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('XMLTV faylı düzgün XML formatında deyil.');
  }

  const channelNameMap: Record<string, string> = {};
  doc.querySelectorAll('channel').forEach((node) => {
    const id = node.getAttribute('id') || '';
    const name = node.querySelector('display-name')?.textContent?.trim() || '';
    if (id && name) channelNameMap[id] = name;
  });

  // Build quick lookup tables
  const byTvgId = new Map<string, Channel[]>();
  const byNormName = new Map<string, Channel[]>();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9əöüğışçа-яё]+/gi, '');

  for (const ch of channels) {
    if (ch.tvgId) {
      const key = ch.tvgId.toLowerCase();
      byTvgId.set(key, [...(byTvgId.get(key) || []), ch]);
    }
    const nk = norm(ch.name);
    if (nk) {
      byNormName.set(nk, [...(byNormName.get(nk) || []), ch]);
    }
  }

  const programmes: EpgProgramme[] = [];
  let idx = 0;

  doc.querySelectorAll('programme').forEach((node) => {
    const tvgId = (node.getAttribute('channel') || '').trim();
    const startStr = node.getAttribute('start') || '';
    const stopStr = node.getAttribute('stop') || '';
    const start = parseXmltvDate(startStr);
    const end = parseXmltvDate(stopStr);
    if (!tvgId || start === null || end === null || end <= start) return;

    const title = node.querySelector('title')?.textContent?.trim() || '';
    if (!title) return;
    const description = node.querySelector('desc')?.textContent?.trim() || undefined;
    const category = node.querySelector('category')?.textContent?.trim() || undefined;

    let matched = byTvgId.get(tvgId.toLowerCase()) || [];
    if (!matched.length && channelNameMap[tvgId]) {
      matched = byNormName.get(norm(channelNameMap[tvgId])) || [];
    }
    if (!matched.length) {
      matched = byNormName.get(norm(tvgId)) || [];
    }

    for (const ch of matched) {
      programmes.push({
        id: `${ch.id}:${start}:${idx++}`,
        channelId: ch.id,
        tvgId,
        title,
        description,
        start,
        end,
        category,
      });
    }
  });

  programmes.sort((a, b) => a.start - b.start);
  return { programmes, channelNameMap };
}
