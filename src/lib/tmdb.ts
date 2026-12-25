import { proxyFetch } from './xtream';
import { VodItem } from '../types/iptv';

type TmdbResult = {
  id: number;
  name?: string;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  release_date?: string;
  genre_ids?: number[];
  vote_average?: number;
};

const PALETTES: [string, string][] = [
  ['#18263a', '#080d16'],
  ['#2a1916', '#0d0807'],
  ['#1c2921', '#090e0b'],
  ['#292039', '#0d0914'],
];

async function discover(
  apiKey: string,
  media: 'tv' | 'movie',
  originalLanguage: 'tr' | 'ru',
  displayLanguage: 'tr-TR' | 'ru-RU'
): Promise<VodItem[]> {
  const url = new URL(`https://api.themoviedb.org/3/discover/${media}`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', displayLanguage);
  url.searchParams.set('with_original_language', originalLanguage);
  url.searchParams.set('sort_by', 'popularity.desc');
  url.searchParams.set('include_adult', 'false');
  url.searchParams.set('page', '1');

  const response = await proxyFetch(url.toString(), 'json');
  if (!response.ok || !response.body) {
    throw new Error(response.error || 'TMDB kataloqu yüklənmədi.');
  }
  const payload = JSON.parse(response.body) as { results?: TmdbResult[] };
  return (payload.results || []).filter((item) => item.poster_path).map((item, index) => {
    const title = item.name || item.title || 'Adsız';
    const date = item.first_air_date || item.release_date || '';
    const isSeries = media === 'tv';
    return {
      id: `tmdb:${media}:${item.id}`,
      title,
      type: isSeries ? 'series' : 'movie',
      year: date ? Number(date.slice(0, 4)) || undefined : undefined,
      genre: isSeries ? 'Serial' : 'Film',
      categoryId: isSeries ? 'entertainment' : 'movies',
      synopsis: item.overview || 'Təsvir mövcud deyil.',
      posterUrl: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
      posterPalette: PALETTES[index % PALETTES.length],
      sourceName: 'TMDB kataloqu',
      tmdbId: item.id,
      language: originalLanguage.toUpperCase(),
      rating: item.vote_average ? item.vote_average.toFixed(1) : undefined,
    } as VodItem;
  });
}

/** Fetches poster and descriptive metadata only; TMDB does not supply playable video. */
export async function fetchTmdbCatalog(apiKey: string): Promise<VodItem[]> {
  const key = apiKey.trim();
  if (!key) return [];
  const requests = await Promise.all([
    discover(key, 'tv', 'tr', 'tr-TR'),
    discover(key, 'tv', 'ru', 'ru-RU'),
    discover(key, 'movie', 'tr', 'tr-TR'),
    discover(key, 'movie', 'ru', 'ru-RU'),
  ]);
  const unique = new Map<string, VodItem>();
  requests.flat().forEach((item) => unique.set(item.id, item));
  return Array.from(unique.values());
}
