import type { ItemType, Language, SearchResult } from '../shared/types'

async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'my-journal', ...headers },
    signal: AbortSignal.timeout(15_000)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

function tmdb(path: string, key: string, params: Record<string, string>) {
  // TMDB gives both a short API key and a long "read access token"; accept either.
  const bearer = key.startsWith('eyJ')
  const query = new URLSearchParams(bearer ? params : { ...params, api_key: key })
  return getJson(`https://api.themoviedb.org/3/${path}?${query}`, bearer ? { Authorization: `Bearer ${key}` } : {})
}

async function movies(query: string, language: Language, key: string): Promise<SearchResult[]> {
  if (!key) throw new Error('NO_TMDB_KEY')
  const locale = language === 'fr' ? 'fr-FR' : 'en-US'
  const [found, movieGenres, tvGenres] = await Promise.all([
    tmdb('search/multi', key, { query, language: locale }),
    tmdb('genre/movie/list', key, { language: locale }),
    tmdb('genre/tv/list', key, { language: locale })
  ])
  const genres = new Map<number, string>([...movieGenres.genres, ...tvGenres.genres].map((g: any) => [g.id, g.name]))
  // "multi" also returns people, which are not something to watch.
  const watchable = found.results.filter((m: any) => m.media_type === 'movie' || m.media_type === 'tv')
  return watchable.slice(0, 8).map((m: any) => ({
    format: m.media_type === 'tv' ? 'series' : 'movie',
    title: m.title ?? m.name,
    creator: '',
    cover: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
    genre: (m.genre_ids ?? []).map((id: number) => genres.get(id)).filter(Boolean).join(', '),
    date: m.release_date ?? m.first_air_date ?? '',
    description: m.overview ?? ''
  }))
}

async function books(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    limit: '8',
    fields: 'key,title,author_name,first_publish_year,cover_i,subject'
  })
  const found = await getJson(`https://openlibrary.org/search.json?${params}`)
  return found.docs.map((b: any) => ({
    title: b.title,
    creator: b.author_name?.join(', ') ?? '',
    cover: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : '',
    genre: b.subject?.[0] ?? '',
    date: b.first_publish_year ? String(b.first_publish_year) : '',
    description: '',
    ref: b.key
  }))
}

async function songs(query: string, language: Language): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: '8',
    country: language === 'fr' ? 'FR' : 'US'
  })
  const found = await getJson(`https://itunes.apple.com/search?${params}`)
  return found.results.map((s: any) => ({
    title: s.trackName,
    creator: s.artistName ?? '',
    cover: s.artworkUrl100?.replace('100x100', '600x600') ?? '',
    genre: s.primaryGenreName ?? '',
    date: s.releaseDate?.slice(0, 10) ?? '',
    description: ''
  }))
}

export function search(type: ItemType, query: string, language: Language, tmdbKey: string) {
  if (type === 'movie') return movies(query, language, tmdbKey)
  if (type === 'book') return books(query)
  return songs(query, language)
}

export async function details(type: ItemType, result: SearchResult): Promise<SearchResult> {
  if (type !== 'book' || !result.ref || !/^\/works\/OL\d+W$/.test(result.ref)) return result
  const work = await getJson(`https://openlibrary.org${result.ref}.json`)
  const description = typeof work.description === 'string' ? work.description : work.description?.value
  return { ...result, description: description ?? '' }
}
