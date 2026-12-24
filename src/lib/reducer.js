import { todayISO, uid } from './format.js'
import { mergeLibraries } from './merge.js'

export const STORAGE_KEY = 'matinee:v1'

export const initialState = {
  version: 1,
  items: {},
  // id -> when it was removed, so a sync doesn't bring it back
  deleted: {},
  goals: { films: {}, records: {} },
  goalsUpdatedAt: 0,
  settings: { theme: 'system', country: 'us', view: 'grid' },
}

export function itemId(meta) {
  const kind = meta.section === 'films' ? 'film' : 'album'
  return `${kind}:${meta.source}:${meta.sourceId}`
}

const META_KEYS = ['section', 'source', 'sourceId', 'pageId', 'wikiTitle', 'title', 'creator', 'year', 'genres',
  'cover', 'runtime', 'tracks', 'synopsis', 'link', 'imdb', 'blurb']

export function pickMeta(obj) {
  const out = {}
  for (const k of META_KEYS) if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') out[k] = obj[k]
  return out
}

function clampRating(r) {
  const n = Number(r)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(5, Math.round(n * 2) / 2)
}

// Make sure whatever came out of localStorage or an import file has the
// shape the app expects. Old/partial data should never crash a view.
export function normalize(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  const items = {}
  for (const [id, it] of Object.entries(s.items ?? {})) {
    if (!it || typeof it !== 'object' || !it.title || !['films', 'records'].includes(it.section)) continue
    items[id] = {
      ...it,
      id,
      genres: Array.isArray(it.genres) ? it.genres : [],
      tags: Array.isArray(it.tags) ? it.tags : [],
      logs: Array.isArray(it.logs) ? it.logs.filter((l) => l && /^\d{4}-\d{2}-\d{2}$/.test(l.date)) : [],
      rating: clampRating(it.rating),
      shelf: ['want', 'now', 'done'].includes(it.shelf) ? it.shelf : 'want',
      favorite: !!it.favorite,
      review: typeof it.review === 'string' ? it.review : '',
      addedAt: it.addedAt || Date.now(),
      updatedAt: Number(it.updatedAt) || 0,
      ...(Array.isArray(it.removedLogs) && it.removedLogs.length ? { removedLogs: it.removedLogs.filter((x) => typeof x === 'string') } : {}),
    }
  }
  const deleted = {}
  for (const [id, ts] of Object.entries(s.deleted && typeof s.deleted === 'object' ? s.deleted : {})) {
    if (Number(ts) > 0) deleted[id] = Number(ts)
  }
  return {
    version: 1,
    items,
    deleted,
    goals: { films: { ...(s.goals?.films ?? {}) }, records: { ...(s.goals?.records ?? {}) } },
    goalsUpdatedAt: Number(s.goalsUpdatedAt) || 0,
    settings: { ...initialState.settings, ...(s.settings ?? {}) },
  }
}

function ensureItem(state, meta) {
  const id = meta.id || itemId(meta)
  const existing = state.items[id]
  if (existing) return { ...existing, ...pickMeta(meta), id }
  return {
    // same shape normalize() produces, or a synced copy never compares equal
    genres: [],
    ...pickMeta(meta),
    id,
    shelf: 'want',
    rating: 0,
    review: '',
    favorite: false,
    tags: [],
    logs: [],
    addedAt: Date.now(),
  }
}

function put(state, item) {
  return { ...state, items: { ...state.items, [item.id]: { ...item, updatedAt: Date.now() } } }
}

export function reducer(state, action) {
  switch (action.type) {
    case 'hydrate':
      return normalize(action.state)

    case 'save': {
      // Add (or refresh the metadata of) an item, optionally with a patch.
      // A bare {id} patch for something no longer in the library is a late
      // write from a closing sheet. Drop it rather than resurrect a husk.
      if (!state.items[action.meta.id || itemId(action.meta)] && !action.meta.title) return state
      const item = ensureItem(state, action.meta)
      const patch = { ...action.patch }
      if ('rating' in patch) patch.rating = clampRating(patch.rating)
      return put(state, { ...item, ...patch })
    }

    case 'shelve': {
      const item = ensureItem(state, action.meta)
      return put(state, { ...item, shelf: action.shelf })
    }

    case 'log': {
      const item = ensureItem(state, action.meta)
      const entry = {
        id: uid(),
        date: action.entry?.date || todayISO(),
        rating: clampRating(action.entry?.rating),
        note: (action.entry?.note || '').trim(),
        again: !!action.entry?.again,
      }
      const logs = [...item.logs, entry].sort((a, b) => a.date.localeCompare(b.date))
      return put(state, {
        ...item,
        logs,
        shelf: 'done',
        rating: entry.rating || item.rating,
      })
    }

    case 'unlog': {
      const item = state.items[action.id]
      if (!item) return state
      const removedLogs = [...new Set([...(item.removedLogs || []), action.logId])]
      return put(state, { ...item, logs: item.logs.filter((l) => l.id !== action.logId), removedLogs })
    }

    case 'remove': {
      if (!state.items[action.id]) return state
      const items = { ...state.items }
      delete items[action.id]
      return { ...state, items, deleted: { ...state.deleted, [action.id]: Date.now() } }
    }

    case 'restore': {
      // used by "undo" after a remove
      if (!action.item) return state
      const deleted = { ...state.deleted }
      delete deleted[action.item.id]
      return put({ ...state, deleted }, action.item)
    }

    case 'goal': {
      const n = Math.max(0, Math.floor(Number(action.value) || 0))
      const goals = { ...state.goals, [action.section]: { ...state.goals[action.section], [action.year]: n } }
      return { ...state, goals, goalsUpdatedAt: Date.now() }
    }

    case 'setting':
      return { ...state, settings: { ...state.settings, [action.key]: action.value } }

    case 'import': {
      const incoming = normalize(action.data)
      if (action.mode === 'replace') {
        // Replace = this file becomes the library. Anything not in it is
        // deleted (with tombstones, so synced devices drop it too).
        const now = Date.now()
        const deleted = { ...state.deleted, ...incoming.deleted }
        for (const id of Object.keys(state.items)) if (!incoming.items[id]) deleted[id] = now
        for (const id of Object.keys(incoming.items)) delete deleted[id]
        const items = Object.fromEntries(Object.entries(incoming.items).map(([id, it]) => [id, { ...it, updatedAt: now }]))
        return { ...state, items, deleted, goals: incoming.goals, goalsUpdatedAt: now }
      }
      return { ...state, ...mergeLibraries(state, incoming) }
    }

    case 'sync':
      // action.remote: the cloud copy (already normalized)
      return { ...state, ...mergeLibraries(state, normalize(action.remote)) }

    case 'reset':
      // signing out: forget this device's copy entirely (it lives in the account)
      return { ...initialState, settings: state.settings }

    case 'wipe': {
      const now = Date.now()
      const deleted = { ...state.deleted }
      for (const id of Object.keys(state.items)) deleted[id] = now
      return { ...initialState, deleted, goalsUpdatedAt: now, settings: state.settings }
    }

    default:
      return state
  }
}
