import type { Channel, EpgChannel, EpgProgramme } from '../types/iptv';

function extractAttribute(line: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const quoted = new RegExp(`${escaped}="([^"]*)"`, 'i').exec(line);
  if (quoted) return quoted[1].trim();
  const unquoted = new RegExp(`${escaped}=([^\\s,]+)`, 'i').exec(line);
  return unquoted ? unquoted[1].trim() : '';
}

function makeStableId(playlistId: string, name: string, url: string, index: number): string {
  const seed = `${playlistId}:${name}:${url || index}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return `ch_${playlistId}_${Math.abs(hash).toString(36)}_${index}`;
}

function sanitizeStreamUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function inferChannelCategory(group: string, name: string): string {
  const source = `${group} ${name}`.toLocaleLowerCase('az')
    .replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/ö/g, 'o')
    .replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g');
  if (/(film|kino|cinema|movie|serial|series|drama|action|comedy|thriller)/i.test(source)) return 'Kino';
  if (/(music|muzik|musiqi|radio|hits|pop|rock|jazz|klasik)/i.test(source)) return 'Musiqi';
  if (/(news|xeber|haber|inform|24 saat)/i.test(source)) return 'Xəbərlər';
  if (/(sport|idman|futbol|football|basket|tennis|formula|arena)/i.test(source)) return 'İdman';
  if (/(cartoon|cizgi|kids|child|junior|baby|nick|disney|animat)/i.test(source)) return 'Cizgi filmi';
  if (/(nature|tebiet|wildlife|animal|planet|documentary|docu)/i.test(source)) return 'Təbiət';
  if (/(entertainment|show|variety|lifestyle|magazin)/i.test(source)) return 'Əyləncə';
  return 'Digər kanallar';
}

export function normalizeGroupName(rawGroup: string, fallbackGroup = 'Ümumi'): string {
  const trimmed = rawGroup.trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallbackGroup;

  // Canonical country labels keep M3U spelling/case variants in one group.
  const key = trimmed
    .toLocaleLowerCase('az')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]/g, '');

  if (['azerbaycan', 'azerbaijan', 'az'].includes(key)) return 'Azərbaycan';
  if (['turkiye', 'turkey', 'turkiyeiptv', 'tr'].includes(key)) return 'Türkiyə';
  if (['rusiya', 'russia', 'ru'].includes(key)) return 'Rusiya';
  return trimmed;
}

export interface ParsedM3uResult {
  channels: Channel[];
  warnings: string[];
}

export function parseM3uPlaylist(
  content: string,
  playlistId: string,
  options?: { defaultGroup?: string; startNumber?: number }
): ParsedM3uResult {
  const warnings: string[] = [];
  if (!content || typeof content !== 'string') {
    return { channels: [], warnings: ['Pleylist məzmunu boşdur.'] };
  }

  const sanitized = content.replace(/^\uFEFF/, '');
  const lines = sanitized.split(/\r?\n/);
  const hasHeader = lines.some((l) => l.trim().toUpperCase().startsWith('#EXTM3U'));
  if (!hasHeader) {
    warnings.push('Standart #EXTM3U başlığı tapılmadı; yenə də kanallar yoxlanılır.');
  }

  const channels: Channel[] = [];
  let pendingInfo: {
    name: string;
    tvgId: string;
    tvgName: string;
    logo: string;
    group: string;
    referer?: string;
    userAgent?: string;
    quality?: string;
  } | null = null;
  let pendingReferer: string | undefined;
  let pendingUa: string | undefined;
  let seq = options?.startNumber ?? 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.toUpperCase().startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      const metaPart = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      const rawName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';

      const tvgId = extractAttribute(metaPart, 'tvg-id');
      const tvgName = extractAttribute(metaPart, 'tvg-name');
      const logo = extractAttribute(metaPart, 'tvg-logo');
      const groupTitle = extractAttribute(metaPart, 'group-title');
      const referer = extractAttribute(metaPart, 'http-referrer') || extractAttribute(metaPart, 'http-referer');
      const userAgent = extractAttribute(metaPart, 'http-user-agent');

      const displayName = rawName || tvgName || `Kanal ${seq}`;
      const qualityMatch = displayName.match(/\((\d+p|4K|HD|FHD|SD|UHD)\)/i);

      pendingInfo = {
        name: displayName,
        tvgId,
        tvgName: tvgName || displayName,
        logo: sanitizeStreamUrl(logo),
        group: normalizeGroupName(groupTitle, options?.defaultGroup || 'Ümumi'),
        referer: referer || undefined,
        userAgent: userAgent || undefined,
        quality: qualityMatch ? qualityMatch[1].toUpperCase() : undefined,
      };
      pendingReferer = undefined;
      pendingUa = undefined;
      continue;
    }

    if (line.toUpperCase().startsWith('#EXTVLCOPT:')) {
      const opt = line.slice('#EXTVLCOPT:'.length).trim();
      const lowerOpt = opt.toLowerCase();
      if (lowerOpt.startsWith('http-referrer=') || lowerOpt.startsWith('http-referer=')) {
        pendingReferer = opt.split('=').slice(1).join('=').trim() || undefined;
      } else if (lowerOpt.startsWith('http-user-agent=')) {
        pendingUa = opt.split('=').slice(1).join('=').trim() || undefined;
      }
      continue;
    }

    if (line.toUpperCase().startsWith('#EXTGRP:')) {
      const grp = line.slice('#EXTGRP:'.length).trim();
      if (pendingInfo && grp) {
        pendingInfo.group = normalizeGroupName(grp, options?.defaultGroup || 'Ümumi');
      }
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    const streamUrl = sanitizeStreamUrl(line);
    if (!streamUrl) {
      if (pendingInfo) {
        warnings.push(`"${pendingInfo.name}" kanalı üçün etibarsız URL ötürüldü.`);
        pendingInfo = null;
      }
      continue;
    }

    const info = pendingInfo ?? {
      name: `Kanal ${seq}`,
      tvgId: '',
      tvgName: `Kanal ${seq}`,
      logo: '',
      group: options?.defaultGroup || 'Ümumi',
    };

    const isHttp = streamUrl.startsWith('http://');
    const isGeoBlockedHint = /\[geo-?blocked\]/i.test(info.name);
    const isNot247 = /\[not 24\/7\]/i.test(info.name);

    channels.push({
      id: makeStableId(playlistId, info.name, streamUrl, i),
      playlistId,
      number: seq++,
      name: info.name,
      tvgId: info.tvgId,
      tvgName: info.tvgName,
      logo: info.logo,
      group: info.group,
      category: inferChannelCategory(info.group, info.name),
      url: streamUrl,
      referer: pendingReferer || info.referer,
      userAgent: pendingUa || info.userAgent,
      quality: info.quality,
      availability: isHttp ? 'needs-proxy' : 'unknown',
      availabilityNote: isGeoBlockedHint
        ? 'Geo-məhdudiyyətli axın ola bilər'
        : isNot247
          ? '24/7 yayımlanmaya bilər'
          : isHttp
            ? 'HTTP axın — HTTPS brauzerdə proksi və ya Android ExoPlayer tələb olunur'
            : undefined,
      requiresProxy: isHttp,
    });

    pendingInfo = null;
    pendingReferer = undefined;
    pendingUa = undefined;
  }

  return { channels, warnings };
}

function parseXmltvDate(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.trim();
  const match = cleaned.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4}|Z)?$/
  );
  if (!match) return 0;
  const [, y, mo, d, h, mi, s = '00', tz = '+0000'] = match;
  let offsetStr = 'Z';
  if (tz && tz !== 'Z') {
    offsetStr = `${tz.slice(0, 3)}:${tz.slice(3, 5)}`;
  }
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${offsetStr}`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? 0 : ts;
}

export interface ParsedXmltvResult {
  channels: EpgChannel[];
  programmes: EpgProgramme[];
}

export function parseXmltv(xmlString: string): ParsedXmltvResult {
  if (!xmlString || typeof xmlString !== 'string') {
    return { channels: [], programmes: [] };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('XMLTV faylı düzgün XML formatında deyil.');
  }

  const channels: EpgChannel[] = [];
  const channelNodes = doc.querySelectorAll('channel');
  channelNodes.forEach((node) => {
    const id = node.getAttribute('id')?.trim() || '';
    if (!id) return;
    const displayName =
      node.querySelector('display-name')?.textContent?.trim() || id;
    const icon = sanitizeStreamUrl(
      node.querySelector('icon')?.getAttribute('src') || ''
    );
    channels.push({ id, displayName, icon: icon || undefined });
  });

  const programmes: EpgProgramme[] = [];
  const progNodes = doc.querySelectorAll('programme');
  progNodes.forEach((node, idx) => {
    const channelId = node.getAttribute('channel')?.trim() || '';
    const start = parseXmltvDate(node.getAttribute('start') || '');
    const stop = parseXmltvDate(node.getAttribute('stop') || '');
    if (!channelId || !start || !stop || stop <= start) return;

    const title =
      node.querySelector('title')?.textContent?.trim() || 'Proqram';
    const desc = node.querySelector('desc')?.textContent?.trim() || '';
    const category =
      node.querySelector('category')?.textContent?.trim() || undefined;

    programmes.push({
      id: `${channelId}_${start}_${idx}`,
      channelId,
      start,
      stop,
      title,
      desc,
      category,
    });
  });

  programmes.sort((a, b) => a.start - b.start);
  return { channels, programmes };
}

export function matchChannelToEpgId(
  channel: Channel,
  epgChannels: EpgChannel[]
): string | null {
  if (!epgChannels.length) return null;
  if (channel.tvgId) {
    const exact = epgChannels.find((ec) => ec.id === channel.tvgId);
    if (exact) return exact.id;
    const lower = channel.tvgId.toLowerCase();
    const ci = epgChannels.find((ec) => ec.id.toLowerCase() === lower);
    if (ci) return ci.id;
    const base = lower.split('@')[0];
    const baseMatch = epgChannels.find(
      (ec) => ec.id.toLowerCase().split('@')[0] === base
    );
    if (baseMatch) return baseMatch.id;
  }

  const nameLower = channel.name
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  const byName = epgChannels.find(
    (ec) => ec.displayName.toLowerCase().trim() === nameLower
  );
  return byName ? byName.id : null;
}

export function formatClock(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDurationMinutes(start: number, stop: number): string {
  const mins = Math.max(1, Math.round((stop - start) / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} saat ${m} dəq` : `${h} saat`;
  }
  return `${mins} dəq`;
}
