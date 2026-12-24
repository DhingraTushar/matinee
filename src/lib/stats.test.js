import { describe, expect, it } from 'vitest'
import { initialState, reducer } from './reducer.js'
import { diary, goalPace, toCSV, yearStats } from './stats.js'
import { parseISODate, formatRuntime } from './format.js'

const f = (n, extra = {}) => ({ section: 'films', source: 'wd', sourceId: `Q${n}`, title: `Film ${n}`, runtime: 100, genres: ['drama'], creator: 'Someone', year: 1990 + n, ...extra })

function stateWith(entries) {
  return entries.reduce((s, [meta, entry]) => reducer(s, { type: 'log', meta, entry }), initialState)
}

describe('yearStats', () => {
  const s = stateWith([
    [f(1), { date: '2026-01-05', rating: 4 }],
    [f(1), { date: '2026-06-05', rating: 5, again: true }],
    [f(2), { date: '2026-06-20', rating: 3 }],
    [f(3), { date: '2025-12-31', rating: 2 }],
  ])

  it('counts distinct titles for the goal and rewatches separately', () => {
    const y = yearStats(s, 'films', 2026)
    expect(y.titles).toBe(2)
    expect(y.logs).toBe(3)
    expect(y.rewatches).toBe(1)
    expect(y.minutes).toBe(300)
  })

  it('buckets months in local time', () => {
    const y = yearStats(s, 'films', 2026)
    expect(y.months[0]).toBe(1)
    expect(y.months[5]).toBe(2)
  })

  it('averages ratings and fills the histogram', () => {
    const y = yearStats(s, 'films', 2026)
    expect(y.avgRating).toBe(4)
    expect(y.ratingBuckets[9]).toBe(1) // one 5★
    expect(y.ratingBuckets[5]).toBe(1) // one 3★
  })

  it('diary is newest first', () => {
    expect(diary(s, 'films')[0].date).toBe('2026-06-20')
  })
})

describe('goalPace', () => {
  it('is on schedule halfway through the year', () => {
    const p = goalPace(26, 52, new Date(2026, 6, 2, 12))
    expect(Math.abs(p.diff)).toBeLessThanOrEqual(1)
  })
  it('returns null without a goal', () => {
    expect(goalPace(3, 0)).toBeNull()
  })
})

describe('helpers', () => {
  it('parses ISO dates as local, not UTC', () => {
    const d = parseISODate('2026-01-01')
    expect(d.getDate()).toBe(1)
    expect(d.getMonth()).toBe(0)
  })
  it('formats runtimes', () => {
    expect(formatRuntime(147)).toBe('2h 27m')
    expect(formatRuntime(60)).toBe('1h')
    expect(formatRuntime(45)).toBe('45m')
  })
  it('csv escapes quotes and commas', () => {
    const s = stateWith([[f(9, { title: 'Paris, Texas' }), { date: '2026-02-02', note: 'he said "hi"' }]])
    const csv = toCSV(s, 'films')
    expect(csv).toContain('"Paris, Texas"')
    expect(csv).toContain('"he said ""hi"""')
  })
})
