import { parseISODate } from './format.js'

export function itemsIn(state, section) {
  return Object.values(state.items).filter((i) => i.section === section)
}

// Every diary entry for a section, newest first, with its item attached.
export function diary(state, section) {
  const out = []
  for (const item of itemsIn(state, section)) {
    for (const log of item.logs) out.push({ ...log, item })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (b.id || '').localeCompare(a.id || ''))
}

export function yearsWithLogs(state, section) {
  const years = new Set([new Date().getFullYear()])
  for (const e of diary(state, section)) years.add(Number(e.date.slice(0, 4)))
  return [...years].sort((a, b) => b - a)
}

function topCounts(values, n = 5) {
  const m = new Map()
  for (const v of values) if (v) m.set(v, (m.get(v) || 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([label, count]) => ({ label, count }))
}

export function yearStats(state, section, year) {
  const entries = diary(state, section).filter((e) => e.date.startsWith(String(year)))
  // distinct titles count once towards the goal; rewatches are tracked apart
  const distinct = new Map()
  for (const e of entries) if (!distinct.has(e.item.id)) distinct.set(e.item.id, e)

  const months = Array.from({ length: 12 }, () => 0)
  for (const e of entries) months[parseISODate(e.date).getMonth()]++

  const ratingBuckets = Array.from({ length: 10 }, () => 0) // 0.5 .. 5
  const rated = entries.filter((e) => e.rating > 0)
  for (const e of rated) ratingBuckets[Math.round(e.rating * 2) - 1]++

  const minutes = entries.reduce((sum, e) => sum + (e.item.runtime || 0), 0)
  const items = [...distinct.values()].map((e) => e.item)

  const decades = topCounts(items.filter((i) => i.year).map((i) => `${Math.floor(i.year / 10) * 10}s`), 8)
    .sort((a, b) => a.label.localeCompare(b.label))

  return {
    year,
    logs: entries.length,
    titles: distinct.size,
    rewatches: entries.filter((e) => e.again).length,
    minutes,
    avgRating: rated.length ? rated.reduce((s, e) => s + e.rating, 0) / rated.length : 0,
    months,
    ratingBuckets,
    genres: topCounts(items.flatMap((i) => i.genres || []), 6),
    creators: topCounts(items.flatMap((i) => (i.creator || '').split(' & ')), 5),
    decades,
    best: [...rated].sort((a, b) => b.rating - a.rating || b.date.localeCompare(a.date)).slice(0, 6),
  }
}

// How the goal is going compared with an even pace through the year.
export function goalPace(done, goal, now = new Date()) {
  if (!goal) return null
  const start = new Date(now.getFullYear(), 0, 1)
  const end = new Date(now.getFullYear() + 1, 0, 1)
  const fraction = (now - start) / (end - start)
  const expected = Math.floor(goal * fraction)
  return { expected, diff: done - expected, pct: Math.min(100, Math.round((done / goal) * 100)) }
}

export function toCSV(state, section) {
  const esc = (v) => {
    const s = v === undefined || v === null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['Title', section === 'films' ? 'Director' : 'Artist', 'Year', 'Shelf', 'Rating', 'Date', 'Again', 'Note', 'Review', 'Tags']
  const rows = [head]
  for (const item of itemsIn(state, section)) {
    const base = [item.title, item.creator, item.year, item.shelf]
    if (!item.logs.length) rows.push([...base, item.rating || '', '', '', '', item.review, item.tags.join(' ')])
    for (const l of item.logs) rows.push([...base, l.rating || item.rating || '', l.date, l.again ? 'yes' : '', l.note, item.review, item.tags.join(' ')])
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n')
}
