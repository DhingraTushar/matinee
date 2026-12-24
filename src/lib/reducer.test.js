import { describe, expect, it } from 'vitest'
import { initialState, itemId, normalize, reducer } from './reducer.js'

const film = { section: 'films', source: 'wd', sourceId: 'Q160946', title: 'Paris, Texas', creator: 'Wim Wenders', year: 1984 }
const album = { section: 'records', source: 'it', sourceId: '123', title: 'Blue', creator: 'Joni Mitchell', year: 1971 }

const run = (...actions) => actions.reduce(reducer, initialState)

describe('reducer', () => {
  it('shelves a new item on the watchlist with sane defaults', () => {
    const s = run({ type: 'shelve', meta: film, shelf: 'want' })
    const it = s.items[itemId(film)]
    expect(it.title).toBe('Paris, Texas')
    expect(it.shelf).toBe('want')
    expect(it.logs).toEqual([])
    expect(it.rating).toBe(0)
  })

  it('logging moves an item to done and keeps logs date-ordered', () => {
    const s = run(
      { type: 'log', meta: album, entry: { date: '2026-03-10', rating: 4 } },
      { type: 'log', meta: album, entry: { date: '2025-12-01', rating: 3.5, again: true } },
    )
    const it = s.items[itemId(album)]
    expect(it.shelf).toBe('done')
    expect(it.logs.map((l) => l.date)).toEqual(['2025-12-01', '2026-03-10'])
    // latest rating given wins
    expect(it.rating).toBe(3.5)
  })

  it('clamps ratings to half stars between 0 and 5', () => {
    const s = run({ type: 'save', meta: film, patch: { rating: 3.3 } }, { type: 'save', meta: album, patch: { rating: 9 } })
    expect(s.items[itemId(film)].rating).toBe(3.5)
    expect(s.items[itemId(album)].rating).toBe(5)
  })

  it('does not resurrect a removed item from a late id-only save', () => {
    const id = itemId(film)
    const s = run({ type: 'shelve', meta: film, shelf: 'want' }, { type: 'remove', id }, { type: 'save', meta: { id, section: 'films' }, patch: { review: 'late' } })
    expect(s.items[id]).toBeUndefined()
  })

  it('undo restores a removed item exactly', () => {
    const s1 = run({ type: 'log', meta: film, entry: { date: '2026-01-02', note: 'Ry Cooder!' } })
    const snapshot = s1.items[itemId(film)]
    const s2 = reducer(reducer(s1, { type: 'remove', id: snapshot.id }), { type: 'restore', item: snapshot })
    const { updatedAt: _u1, ...restored } = s2.items[snapshot.id]
    const { updatedAt: _u2, ...original } = snapshot
    expect(restored).toEqual(original)
    expect(s2.deleted[snapshot.id]).toBeUndefined()
  })

  it('unlog removes only the chosen entry', () => {
    const s = run({ type: 'log', meta: film, entry: { date: '2026-01-02' } }, { type: 'log', meta: film, entry: { date: '2026-02-02' } })
    const it = s.items[itemId(film)]
    const s2 = reducer(s, { type: 'unlog', id: it.id, logId: it.logs[0].id })
    expect(s2.items[it.id].logs.map((l) => l.date)).toEqual(['2026-02-02'])
  })

  it('merge import unions logs without duplicates', () => {
    const s = run({ type: 'log', meta: film, entry: { date: '2026-01-02' } })
    const backup = JSON.parse(JSON.stringify(s))
    const id = itemId(film)
    backup.items[id].logs.push({ id: 'x1', date: '2026-04-04', rating: 5, note: '', again: true })
    const merged = reducer(s, { type: 'import', data: backup, mode: 'merge' })
    expect(merged.items[id].logs).toHaveLength(2)
  })

  it('goal values are whole, non-negative numbers', () => {
    const s = run({ type: 'goal', section: 'films', year: 2026, value: '52.7' }, { type: 'goal', section: 'records', year: 2026, value: -3 })
    expect(s.goals.films[2026]).toBe(52)
    expect(s.goals.records[2026]).toBe(0)
  })
})

describe('normalize', () => {
  it('survives garbage', () => {
    expect(normalize(null).items).toEqual({})
    expect(normalize('nope').settings.theme).toBe('system')
  })

  it('drops broken items and repairs partial ones', () => {
    const s = normalize({
      items: {
        a: { section: 'films', title: 'Ok', logs: [{ date: '2026-01-01' }, { date: 'bad' }], shelf: 'weird' },
        b: { section: 'tv', title: 'Nope' },
        c: { section: 'records' },
      },
    })
    expect(Object.keys(s.items)).toEqual(['a'])
    expect(s.items.a.logs).toHaveLength(1)
    expect(s.items.a.shelf).toBe('want')
    expect(s.items.a.tags).toEqual([])
  })
})
