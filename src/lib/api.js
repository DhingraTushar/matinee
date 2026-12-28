// Where the metadata comes from.
//
// Films: Wikipedia search (restricted to pages with a film infobox) for the
// list, then Wikidata for the boring-but-useful facts (runtime, genres, IMDb).
// I tried the iTunes movie search first but its catalogue is tiny and it
// kept returning nothing for anything older than last year.
//
// Records: the iTunes Search API. No key, CORS-friendly, great artwork.

const WIKI = 'https://en.wikipedia.org/w/api.php'
const SPARQL = 'https://query.wikidata.org/sparql'
const ITUNES = 'https://itunes.apple.com'

async function getJSON(url, { signal, headers } = {}) {
  const res = await fetch(url, { signal, headers })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return res.json()
}

function qs(params) {
  return new URLSearchParams(params).toString()
}

// "Paris, Texas (film)" -> "Paris, Texas", "Parasite (2019 film)" -> "Parasite"
export function cleanFilmTitle(title = '') {
  return title.replace(/\s*\((?:[^()]*\s)?film\)$/i, '').trim()
}

// Wikipedia short descriptions look like "1984 film by Wim Wenders" or
// "2019 South Korean film by Bong Joon Ho". Pull out what we can.
export function parseFilmDescription(desc = '') {
  const year = desc.match(/\b(18|19|20)\d{2}\b/)
  const by = desc.match(/\bby\s+(.+)$/i)
  return {
    year: year ? Number(year[0]) : null,
    creator: by ? by[1].replace(/\s+and\s+/g, ' & ').trim() : '',
  }
}

function stripUtm(url) {
  if (!url) return ''
  return url.split('?')[0]
}

export async function searchFilms(query, { signal } = {}) {
  const q = query.trim()
  if (!q) return []
  const url = `${WIKI}?${qs({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    generator: 'search', gsrsearch: `${q} hastemplate:"Infobox film"`, gsrlimit: '20',
    prop: 'pageimages|pageprops|description', piprop: 'thumbnail', pithumbsize: '500',
    pilicense: 'any', ppprop: 'wikibase_item',
  })}`
  const data = await getJSON(url, { signal })
  const pages = data?.query?.pages ?? []
  return pages
    .filter((p) => p.pageprops?.wikibase_item)
    .sort((a, b) => a.index - b.index)
    .map(filmFromPage)
}

// Several known pages in one request (max 50), keyed by the title asked for.
export async function filmsByPage(titles, { signal } = {}) {
  const url = `${WIKI}?${qs({
    action: 'query', format: 'json', formatversion: '2', origin: '*', redirects: '1',
    titles: titles.join('|'), prop: 'pageimages|pageprops|description', piprop: 'thumbnail',
    pithumbsize: '500', pilimit: '50', pilicense: 'any', ppprop: 'wikibase_item',
  })}`
  const data = await getJSON(url, { signal })
  const moved = Object.fromEntries((data?.query?.redirects ?? []).map((r) => [r.from, r.to]))
  const pages = Object.fromEntries((data?.query?.pages ?? []).filter((p) => p.pageprops?.wikibase_item).map((p) => [p.title, filmFromPage(p)]))
  return Object.fromEntries(titles.map((t) => [t, pages[moved[t] || t]]).filter(([, f]) => f))
}

function filmFromPage(p) {
  const { year, creator } = parseFilmDescription(p.description)
  return {
    section: 'films',
    source: 'wd',
    sourceId: p.pageprops.wikibase_item,
    pageId: p.pageid,
    title: cleanFilmTitle(p.title),
    wikiTitle: p.title,
    // some descriptions leave the year out but the page title has it
    year: year ?? (Number(p.title.match(/\((\d{4})\b[^)]*film\)$/)?.[1]) || null),
    creator,
    blurb: p.description || '',
    cover: stripUtm(p.thumbnail?.source),
    link: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
  }
}

const tidyGenre = (g) => g.replace(/\s+film$/i, '').replace(/^film\s+/i, '').trim()

export async function filmDetails(film, { signal } = {}) {
  const extractUrl = `${WIKI}?${qs({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    // pageids and titles can't both be present, even if one is empty
    ...(film.pageId ? { pageids: String(film.pageId) } : { titles: film.wikiTitle || film.title }),
    prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '5',
  })}`

  const sparql = `SELECT (SAMPLE(?dur) AS ?duration) (MIN(YEAR(?date)) AS ?year)
    (GROUP_CONCAT(DISTINCT ?dirLabel; separator="|") AS ?directors)
    (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres)
    (SAMPLE(?imdb) AS ?imdbId) WHERE {
      BIND(wd:${film.sourceId} AS ?item)
      OPTIONAL { ?item wdt:P2047 ?dur }
      OPTIONAL { ?item wdt:P577 ?date }
      OPTIONAL { ?item wdt:P57 ?dir. ?dir rdfs:label ?dirLabel FILTER(LANG(?dirLabel) = "en") }
      OPTIONAL { ?item wdt:P136 ?g. ?g rdfs:label ?genreLabel FILTER(LANG(?genreLabel) = "en") }
      OPTIONAL { ?item wdt:P345 ?imdb }
    }`

  const [extract, facts] = await Promise.allSettled([
    getJSON(extractUrl, { signal }),
    /^Q\d+$/.test(film.sourceId || '')
      ? getJSON(`${SPARQL}?${qs({ query: sparql, format: 'json' })}`, { signal, headers: { Accept: 'application/sparql-results+json' } })
      : Promise.resolve(null),
  ])

  const out = {}
  if (extract.status === 'fulfilled') {
    const page = extract.value?.query?.pages?.[0]
    if (page?.extract) out.synopsis = page.extract
  }
  if (facts.status === 'fulfilled' && facts.value) {
    const b = facts.value.results?.bindings?.[0] ?? {}
    if (b.duration?.value) out.runtime = Math.round(Number(b.duration.value)) || undefined
    if (b.year?.value && !film.year) out.year = Number(b.year.value)
    if (b.directors?.value) out.creator = b.directors.value.split('|').slice(0, 3).join(' & ')
    if (b.genres?.value) {
      out.genres = [...new Set(b.genres.value.split('|').map(tidyGenre).filter(Boolean))].slice(0, 4)
    }
    if (b.imdbId?.value) out.imdb = `https://www.imdb.com/title/${b.imdbId.value}/`
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  return out
}

// iTunes hands out 100x100 artwork URLs but will happily serve bigger ones.
export function bigArtwork(url, size = 600) {
  if (!url) return ''
  return url.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/i, `/${size}x${size}bb.$2`)
}

export function cleanAlbumTitle(title = '') {
  return title
    .replace(/\s*[([][^)\]]*\b(?:remaster(?:ed)?|original motion picture soundtrack|deluxe|expanded|anniversary|bonus)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:Single|EP)$/i, '')
    .trim()
}

function albumFromItunes(r) {
  return {
    section: 'records',
    source: 'it',
    sourceId: String(r.collectionId),
    title: cleanAlbumTitle(r.collectionName),
    fullTitle: r.collectionName,
    creator: r.artistName,
    year: r.releaseDate ? new Date(r.releaseDate).getUTCFullYear() : null,
    genres: r.primaryGenreName ? [r.primaryGenreName] : [],
    cover: bigArtwork(r.artworkUrl100),
    tracks: r.trackCount || undefined,
    link: r.collectionViewUrl ? r.collectionViewUrl.split('?')[0] : '',
    blurb: [r.collectionType === 'Album' && r.trackCount < 7 ? 'EP' : null, r.trackCount ? `${r.trackCount} tracks` : null].filter(Boolean).join(' · '),
  }
}

export async function searchAlbums(query, { signal, country = 'us' } = {}) {
  const q = query.trim()
  if (!q) return []
  const data = await getJSON(`${ITUNES}/search?${qs({ term: q, entity: 'album', limit: '30', country })}`, { signal })
  const seen = new Set()
  return (data.results ?? [])
    .filter((r) => r.collectionId && r.collectionName)
    .map(albumFromItunes)
    // the store lists clean + explicit editions separately; keep the first
    .filter((a) => {
      const key = `${a.creator}::${a.title}`.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export async function albumsById(ids, { signal } = {}) {
  const data = await getJSON(`${ITUNES}/lookup?${qs({ id: ids.join(','), country: 'us' })}`, { signal })
  return Object.fromEntries((data.results ?? []).filter((r) => r.collectionId && r.collectionName).map((r) => [String(r.collectionId), albumFromItunes(r)]))
}

export async function albumDetails(album, { signal, country = 'us' } = {}) {
  const data = await getJSON(`${ITUNES}/lookup?${qs({ id: album.sourceId, entity: 'song', country })}`, { signal })
  const songs = (data.results ?? []).filter((r) => r.wrapperType === 'track')
  const tracklist = songs
    .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber))
    .map((s) => ({ n: s.trackNumber, disc: s.discNumber, title: s.trackName, ms: s.trackTimeMillis || 0 }))
  const totalMs = tracklist.reduce((sum, t) => sum + t.ms, 0)
  const out = { tracklist }
  if (totalMs) out.runtime = Math.round(totalMs / 60000)
  if (tracklist.length) out.tracks = tracklist.length
  return out
}

export function search(section, query, opts) {
  return section === 'films' ? searchFilms(query, opts) : searchAlbums(query, opts)
}

export function details(item, opts) {
  if (item.source === 'wd') return filmDetails(item, opts)
  if (item.source === 'it') return albumDetails(item, opts)
  return Promise.resolve({})
}
