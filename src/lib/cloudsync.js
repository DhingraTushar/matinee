// Pure helpers for syncing the local library with the `library` table.
// Kept free of React and Supabase so they can be tested on their own.

import { itemFingerprint } from './merge.js'
import { normalize } from './reducer.js'

export function sectionOf(itemId) {
  return itemId.startsWith('film:') ? 'films' : 'records'
}

export function itemToRow(item) {
  return { id: item.id, section: item.section, shelf: item.shelf, data: item, updatedAt: item.updatedAt || 0 }
}

export function tombstoneRow(id, ts) {
  return { id, section: sectionOf(id), shelf: '', data: {}, deleted: true, updatedAt: ts }
}

// Server rows -> a partial library that reducer('sync') can merge in.
export function rowsToRemote(rows) {
  const items = {}
  const deleted = {}
  for (const r of rows) {
    if (r.deleted) deleted[r.item_id] = Number(r.client_updated_at) || 1
    else if (r.data && r.data.title) items[r.item_id] = { ...r.data, id: r.item_id }
  }
  return { items, deleted }
}

const tombFp = (ts) => `deleted:${ts}`

// What the server holds, per item, as fingerprints. Lets us push only what changed.
export function serverFingerprints(rows, into = {}) {
  const out = { ...into }
  const normalized = normalize(rowsToRemote(rows))
  for (const r of rows) {
    if (r.deleted) out[r.item_id] = tombFp(Number(r.client_updated_at) || 1)
    else if (normalized.items[r.item_id]) out[r.item_id] = itemFingerprint(normalized.items[r.item_id])
  }
  return out
}

// Rows the server is missing or has an older copy of.
export function dirtyRows(library, fps) {
  const rows = []
  // compare like with like: the server copy went through normalize() too
  const items = normalize({ items: library.items }).items
  for (const item of Object.values(items)) {
    if (itemFingerprint(item) !== fps[item.id]) rows.push(itemToRow(item))
  }
  for (const [id, ts] of Object.entries(library.deleted || {})) {
    // only tell the server about deletes of things it actually has
    if (fps[id] && fps[id] !== tombFp(ts) && !library.items[id]) rows.push(tombstoneRow(id, ts))
  }
  return rows
}

export function markPushed(rows, fps) {
  const out = { ...fps }
  for (const r of rows) out[r.id] = r.deleted ? tombFp(r.updatedAt) : itemFingerprint(r.data)
  return out
}

// How a friend's item reads in the feed.
export function activityLabel(item, section) {
  const films = section === 'films'
  const last = item.logs?.length ? item.logs[item.logs.length - 1] : null
  if (item.shelf === 'done' && last) return { verb: last.again ? (films ? 'rewatched' : 'played again') : (films ? 'watched' : 'listened to'), date: last.date, rating: last.rating || item.rating }
  if (item.shelf === 'done') return { verb: films ? 'watched' : 'listened to', rating: item.rating }
  if (item.shelf === 'now') return { verb: films ? 'is watching' : 'has on rotation' }
  return { verb: films ? 'wants to watch' : 'wants to hear' }
}
