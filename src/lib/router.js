import { useEffect, useState } from 'react'
import { SECTIONS } from './sections.js'

// Hash routes so GitHub Pages never has to know about them:
//   #/films            home
//   #/films/search?q=  search
//   #/records/shelves/now
//   #/settings
//   #/films/friends
//   #/u/alice/films/want?item=film:wd:Q160946   someone's public profile
export const VIEWS = ['home', 'search', 'shelves', 'diary', 'stats', 'friends']

export function parseHash(hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  const params = Object.fromEntries(new URLSearchParams(query))
  if (parts[0] === 'u' && parts[1]) {
    const section = SECTIONS[parts[2]] ? parts[2] : lastSection()
    return { section, view: 'profile', username: parts[1].toLowerCase(), arg: parts[3] ?? null, params }
  }
  if (parts[0] === 'settings') return { section: lastSection(), view: 'settings', arg: null, params }
  const section = SECTIONS[parts[0]] ? parts[0] : lastSection()
  const view = VIEWS.includes(parts[1]) ? parts[1] : 'home'
  return { section, view, arg: parts[2] ?? null, params }
}

export function buildHash({ section, view = 'home', arg, params, username }) {
  if (view === 'settings') return '#/settings'
  if (view === 'profile') {
    let p = `#/u/${encodeURIComponent(username)}/${section}`
    if (arg) p += `/${encodeURIComponent(arg)}`
    const pq = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString() : ''
    return pq ? `${p}?${pq}` : p
  }
  let h = `#/${section}`
  if (view !== 'home') h += `/${view}`
  if (arg) h += `/${encodeURIComponent(arg)}`
  const q = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString() : ''
  return q ? `${h}?${q}` : h
}

function lastSection() {
  try { return localStorage.getItem('matinee:section') === 'records' ? 'records' : 'films' } catch { return 'films' }
}

export function navigate(route, { replace = false } = {}) {
  const hash = buildHash(route)
  if (hash === window.location.hash) return
  if (replace) history.replaceState(history.state, '', hash)
  else history.pushState(null, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', on)
    window.addEventListener('popstate', on)
    return () => {
      window.removeEventListener('hashchange', on)
      window.removeEventListener('popstate', on)
    }
  }, [])
  useEffect(() => {
    try { localStorage.setItem('matinee:section', route.section) } catch { /* private mode */ }
  }, [route.section])
  return route
}
