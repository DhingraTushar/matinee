import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, itemId, normalize, reducer } from './reducer.js'
import { fingerprint, mergeLibraries, syncPayload } from './merge.js'

const film = (n) => ({ section: 'films', source: 'wd', sourceId: `Q${n}`, title: `Film ${n}` })

// A tiny stand-in for the gist plus the sync step SyncProvider runs:
// pull, merge into local, push if the cloud is behind.
function makeCloud() {
  let text = JSON.stringify(syncPayload(initialState))
  let writes = 0
  return {
    sync(local) {
      const remote = normalize(JSON.parse(text))
      const merged = mergeLibraries(local, remote)
      const next = fingerprint(merged) !== fingerprint(local) ? reducer(local, { type: 'sync', remote }) : local
      if (fingerprint(merged) !== fingerprint(remote)) { text = JSON.stringify(syncPayload(merged)); writes++ }
      return next
    },
    get writes() { return writes },
  }
}

let clock = 1_700_000_000_000
beforeEach(() => { vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000)) })
afterEach(() => vi.restoreAllMocks())

describe('two devices syncing through the cloud', () => {
  it('shares additions both ways', () => {
    const cloud = makeCloud()
    let phone = reducer(initialState, { type: 'shelve', meta: film(1), shelf: 'want' })
    let laptop = reducer(initialState, { type: 'shelve', meta: film(2), shelf: 'want' })
    phone = cloud.sync(phone)
    laptop = cloud.sync(laptop)
    phone = cloud.sync(phone)
    expect(Object.keys(phone.items).sort()).toEqual(Object.keys(laptop.items).sort())
    expect(Object.keys(phone.items)).toHaveLength(2)
  })

  it('keeps diary entries logged on both devices', () => {
    const cloud = makeCloud()
    let phone = cloud.sync(reducer(initialState, { type: 'shelve', meta: film(1), shelf: 'want' }))
    let laptop = cloud.sync(initialState)
    phone = reducer(phone, { type: 'log', meta: film(1), entry: { date: '2026-12-20' } })
    laptop = reducer(laptop, { type: 'log', meta: film(1), entry: { date: '2026-12-21', again: true } })
    phone = cloud.sync(phone)
    laptop = cloud.sync(laptop)
    phone = cloud.sync(phone)
    laptop = cloud.sync(laptop)
    const id = itemId(film(1))
    expect(phone.items[id].logs.map((l) => l.date)).toEqual(['2026-12-20', '2026-12-21'])
    expect(laptop.items[id].logs).toHaveLength(2)
  })

  it('a delete on one device sticks on the other', () => {
    const cloud = makeCloud()
    let phone = cloud.sync(reducer(initialState, { type: 'shelve', meta: film(1), shelf: 'want' }))
    let laptop = cloud.sync(initialState)
    expect(laptop.items[itemId(film(1))]).toBeDefined()
    laptop = cloud.sync(reducer(laptop, { type: 'remove', id: itemId(film(1)) }))
    phone = cloud.sync(phone)
    expect(phone.items[itemId(film(1))]).toBeUndefined()
  })

  it('re-adding after a delete wins', () => {
    const cloud = makeCloud()
    let a = cloud.sync(reducer(initialState, { type: 'shelve', meta: film(1), shelf: 'want' }))
    a = cloud.sync(reducer(a, { type: 'remove', id: itemId(film(1)) }))
    cloud.sync(reducer(cloud.sync(initialState), { type: 'shelve', meta: film(1), shelf: 'done' }))
    a = cloud.sync(a)
    expect(a.items[itemId(film(1))]?.shelf).toBe('done')
  })

  it('deleting a diary entry is not undone by the other copy', () => {
    const cloud = makeCloud()
    let a = cloud.sync(reducer(initialState, { type: 'log', meta: film(1), entry: { date: '2026-01-01' } }))
    let b = cloud.sync(initialState)
    const id = itemId(film(1))
    cloud.sync(reducer(a, { type: 'unlog', id, logId: a.items[id].logs[0].id }))
    b = cloud.sync(b)
    expect(b.items[id].logs).toEqual([])
  })

  it('newest edit of the same item wins', () => {
    const cloud = makeCloud()
    let a = cloud.sync(reducer(initialState, { type: 'shelve', meta: film(1), shelf: 'want' }))
    let b = cloud.sync(initialState)
    const id = itemId(film(1))
    a = reducer(a, { type: 'save', meta: { id, section: 'films' }, patch: { review: 'older' } })
    b = reducer(b, { type: 'save', meta: { id, section: 'films' }, patch: { review: 'newer' } })
    a = cloud.sync(a)
    b = cloud.sync(b)
    a = cloud.sync(a)
    expect(a.items[id].review).toBe('newer')
    expect(b.items[id].review).toBe('newer')
  })

  it('goals follow the latest edit', () => {
    const cloud = makeCloud()
    let a = cloud.sync(reducer(initialState, { type: 'goal', section: 'films', year: 2026, value: 52 }))
    let b = cloud.sync(initialState)
    expect(b.goals.films[2026]).toBe(52)
    b = cloud.sync(reducer(b, { type: 'goal', section: 'films', year: 2026, value: 100 }))
    a = cloud.sync(a)
    expect(a.goals.films[2026]).toBe(100)
  })

  it('settles: syncing an unchanged library writes nothing', () => {
    const cloud = makeCloud()
    let a = cloud.sync(reducer(initialState, { type: 'log', meta: film(1), entry: { date: '2026-02-02', rating: 4 } }))
    const before = cloud.writes
    a = cloud.sync(a)
    cloud.sync(a)
    expect(cloud.writes).toBe(before)
  })

  it('does not sync settings', () => {
    const cloud = makeCloud()
    cloud.sync(reducer(initialState, { type: 'setting', key: 'theme', value: 'light' }))
    const b = cloud.sync(initialState)
    expect(b.settings.theme).toBe('system')
  })
})

describe('fingerprint', () => {
  it('ignores key order', () => {
    const a = { ...initialState, items: { x: { title: 'X', section: 'films', logs: [], b: 1, a: 2 } } }
    const b = { ...initialState, items: { x: { a: 2, logs: [], b: 1, section: 'films', title: 'X' } } }
    expect(fingerprint(a)).toBe(fingerprint(b))
  })
})
