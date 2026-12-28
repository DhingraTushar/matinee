import { useState } from 'react'
import { BarChart3, RotateCcw } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { diary } from '../lib/stats.js'
import { parseISODate } from '../lib/format.js'
import { navigate } from '../lib/router.js'
import Cover from './Cover.jsx'
import { StarsDisplay } from './Stars.jsx'

const PAGE = 60

export default function DiaryView({ section, onOpen }) {
  const { state } = useStore()
  const sec = SECTIONS[section]
  const entries = diary(state, section)
  const [limit, setLimit] = useState(PAGE)

  if (!entries.length) {
    return (
      <div className="view diary">
        <div className="empty big">
          <p className="display-sm">The diary is blank.</p>
          <p className="muted">Every time you {section === 'films' ? 'watch' : 'play'} something, open it and hit “{sec.logLabel}”. Dates, ratings, a note — it all ends up here.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ section, view: 'search' })}>Find something</button>
        </div>
      </div>
    )
  }

  // group by month
  const groups = []
  for (const e of entries.slice(0, limit)) {
    const key = e.date.slice(0, 7)
    if (groups[groups.length - 1]?.key !== key) groups.push({ key, items: [] })
    groups[groups.length - 1].items.push(e)
  }

  return (
    <div className="view diary">
      <header className="view-head stats-head">
        <h1 className="display-sm">Diary</h1>
        <button type="button" className="btn btn-small" onClick={() => navigate({ section, view: 'stats' })}><BarChart3 size={16} /> Stats</button>
      </header>
      {groups.map((g) => {
        const d = parseISODate(`${g.key}-01`)
        return (
          <section key={g.key} className="diary-month">
            <h2 className="month-label">
              {d.toLocaleDateString(undefined, { month: 'long' })} <span className="muted">{d.getFullYear()}</span>
            </h2>
            <ul className="diary-list">
              {g.items.map((e) => {
                const day = parseISODate(e.date)
                return (
                  <li key={e.id}>
                    <button type="button" className="diary-row" onClick={() => onOpen(e.item)}>
                      <span className="diary-day">
                        <strong>{day.getDate()}</strong>
                        <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                      </span>
                      <Cover item={e.item} size="sm" />
                      <span className="row-main">
                        <span className="row-title">{e.item.title} {e.item.year ? <span className="muted">{e.item.year}</span> : null}</span>
                        <span className="row-sub">
                          <StarsDisplay value={e.rating} size="xs" />
                          {e.again && <span className="tag-again"><RotateCcw size={11} /> {sec.againLabel.toLowerCase()}</span>}
                        </span>
                        {e.note && <span className="row-note">“{e.note}”</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {entries.length > limit && (
        <button type="button" className="btn btn-ghost load-more" onClick={() => setLimit((l) => l + PAGE)}>Show older entries</button>
      )}
    </div>
  )
}
