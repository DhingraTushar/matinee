import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, itemId, normalize, reducer } from './reducer.js'
import { mergeLibraries } from './merge.js'
import { activityLabel, dirtyRows, markPushed, rowsToRemote, serverFingerprints } from './cloudsync.js'

const film = (n, extra = {}) => ({ section: 'films', source: 'wd', sourceId: `Q${n}`, title: `Film ${n}`, ...extra })

// A fake `library` table plus the same pull → merge → push loop CloudProvider runs.
function makeServer() {
  const rows = new Map()
  let clock = 0
  return {
    rows,
    push(batch) {
      for (const r of batch) {
        const cur = rows.get(r.id)
        if (cur && cur.client_updated_at > r.updatedAt) continue // the guard in push_items()
        rows.set(r.id, { item_id: r.id, section: r.section, shelf: r.shelf || null, data: r.data, deleted: !!r.deleted, client_updated_at: r.updatedAt, updated_at: ++clock })
      }
    },
    since(cursor) { return [...rows.values()].filter((r) => r.updated_at > cursor).sort((a, b) => a.updated_at - b.updated_at) },
  }
}

function device(server) {
  let state = initialState
  let meta = { cursor: 0, fps: {} }
  let pushed = 0
  return {
    get state() { return state },
    get pushed() { return pushed },
    act(action) { state = reducer(state, action) },
    sync() {
      const rows = server.since(meta.cursor)
      const remote = rowsToRemote(rows)
      let fps = serverFingerprints(rows, meta.fps)
      state = reducer(state, { type: 'sync', remote })
      const merged = mergeLibraries(state, normalize(remote))
      const dirty = dirtyRows(merged, fps)
      server.push(dirty)
      pushed += dirty.length
      fps = markPushed(dirty, fps)
      meta = { cursor: rows.length ? rows[rows.length - 1].updated_at : meta.cursor, fps }
    },
  }
}

let now = 1_700_000_000_000
beforeEach(() => { vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000)) })
afterEach(() => vi.restoreAllMocks())

describe('account sync', () => {
  it('carries a signed-out library into the account and onto a new device', () => {
    const server = makeServer()
    const phone = device(server)
    phone.act({ type: 'log', meta: film(1), entry: { date: '2026-12-01', rating: 4.5 } })
    phone.act({ type: 'shelve', meta: film(2), shelf: 'want' })
    phone.sync()
    const laptop = device(server)
    laptop.sync()
    expect(Object.keys(laptop.state.items).sort()).toEqual([itemId(film(1)), itemId(film(2))])
    expect(laptop.state.items[itemId(film(1))].rating).toBe(4.5)
  })

  it('only pushes what changed', () => {
    const server = makeServer()
    const a = device(server)
    a.act({ type: 'shelve', meta: film(1), shelf: 'want' })
    a.act({ type: 'shelve', meta: film(2), shelf: 'want' })
    a.sync()
    expect(a.pushed).toBe(2)
    a.sync()
    a.sync()
    expect(a.pushed).toBe(2) // nothing new: nothing sent
    a.act({ type: 'save', meta: { id: itemId(film(2)), section: 'films' }, patch: { rating: 3 } })
    a.sync()
    expect(a.pushed).toBe(3)
  })

  it('deletes travel and do not come back', () => {
    const server = makeServer()
    const a = device(server)
    const b = device(server)
    a.act({ type: 'shelve', meta: film(1), shelf: 'want' })
    a.sync(); b.sync()
    b.act({ type: 'remove', id: itemId(film(1)) })
    b.sync(); a.sync(); b.sync()
    expect(a.state.items[itemId(film(1))]).toBeUndefined()
    expect(server.rows.get(itemId(film(1))).deleted).toBe(true)
  })

  it('an older copy never overwrites a newer one on the server', () => {
    const server = makeServer()
    const a = device(server)
    const b = device(server)
    a.act({ type: 'shelve', meta: film(1), shelf: 'want' })
    a.sync(); b.sync()
    b.act({ type: 'save', meta: { id: itemId(film(1)), section: 'films' }, patch: { review: 'newer' } })
    b.sync()
    // a pushes a stale row directly, as a slow device might
    server.push([{ id: itemId(film(1)), section: 'films', shelf: 'want', data: { ...a.state.items[itemId(film(1))], review: 'stale' }, updatedAt: 1 }])
    expect(server.rows.get(itemId(film(1))).data.review).toBe('newer')
  })

  it('diary entries from two devices are both kept', () => {
    const server = makeServer()
    const a = device(server)
    const b = device(server)
    a.act({ type: 'shelve', meta: film(1), shelf: 'want' })
    a.sync(); b.sync()
    a.act({ type: 'log', meta: film(1), entry: { date: '2026-12-20' } })
    b.act({ type: 'log', meta: film(1), entry: { date: '2026-12-21' } })
    a.sync(); b.sync(); a.sync()
    expect(a.state.items[itemId(film(1))].logs).toHaveLength(2)
    expect(b.state.items[itemId(film(1))].logs).toHaveLength(2)
  })
})

describe('activityLabel', () => {
  it('describes what a friend did', () => {
    expect(activityLabel({ shelf: 'want', logs: [] }, 'films').verb).toBe('wants to watch')
    expect(activityLabel({ shelf: 'now', logs: [] }, 'records').verb).toBe('has on rotation')
    const watched = activityLabel({ shelf: 'done', rating: 3, logs: [{ date: '2026-01-02', rating: 5, again: true }] }, 'films')
    expect(watched).toEqual({ verb: 'rewatched', date: '2026-01-02', rating: 5 })
  })
})
