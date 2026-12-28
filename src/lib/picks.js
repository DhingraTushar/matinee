import { useEffect, useState } from 'react'
import { albumsById, filmsByPage } from './api.js'

// Hand-picked rows for the home page, so it's a place to browse on day one.
// Films are Wikipedia page titles, records are iTunes album ids. One request
// per section, then kept for a week.
export const RAILS = {
  films: [
    { title: 'Slow burns', ids: ['Paris, Texas (film)', 'In the Mood for Love', 'Aftersun (film)', 'Past Lives (film)', 'Portrait of a Lady on Fire', 'Stalker (1979 film)', 'Drive My Car (film)', 'Columbus (2017 film)'] },
    { title: 'Bombay to Bengal', ids: ['Lagaan', 'Sholay', 'The Lunchbox', 'Dil Chahta Hai', 'Pather Panchali', 'Andhadhun', 'Masaan', 'Devdas (2002 Hindi film)'] },
    { title: 'Everyone on one sofa', ids: ['Spirited Away', 'The Grand Budapest Hotel', 'Back to the Future', 'Parasite (2019 film)', 'Mad Max: Fury Road', 'Spider-Man: Into the Spider-Verse', 'Heat (1995 film)', 'Moonlight (2016 film)'] },
  ],
  records: [
    { title: 'Front to back, no skips', ids: ['1492263092', '1109714933', '268443092', '594061854', '697194953', '1440871877', '20920260', '617154241'] },
    { title: 'A. R. Rahman, loud', ids: ['1123241840', '1130322055', '1536519242', '1189133229'] },
    { title: 'After midnight', ids: ['1440653096', '724466069', '1704061160', '1097861387', '1653407741'] },
  ],
}

const WEEK = 7 * 24 * 3600 * 1000
const key = (section) => `matinee:picks:2:${section}`

export function usePicks(section) {
  const [found, setFound] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key(section))) } catch { return null }
  })

  useEffect(() => {
    if (found && Date.now() - found.at < WEEK) return
    const ctl = new AbortController()
    const ids = RAILS[section].flatMap((r) => r.ids)
    const load = section === 'films' ? filmsByPage : albumsById
    load(ids, { signal: ctl.signal })
      .then((items) => {
        const next = { at: Date.now(), items }
        setFound(next)
        try { localStorage.setItem(key(section), JSON.stringify(next)) } catch { /* full or private */ }
      })
      .catch(() => {}) // offline: home simply has fewer rows
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section])

  if (!found?.items) return []
  return RAILS[section]
    .map((r) => ({ title: r.title, items: r.ids.map((id) => found.items[id]).filter((i) => i?.cover) }))
    .filter((r) => r.items.length > 2)
}
