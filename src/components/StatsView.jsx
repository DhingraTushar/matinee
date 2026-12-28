import { useMemo, useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { yearStats, yearsWithLogs } from '../lib/stats.js'
import { navigate } from '../lib/router.js'
import GoalCard from './GoalCard.jsx'
import Cover from './Cover.jsx'
import { StarsDisplay } from './Stars.jsx'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export default function StatsView({ section, onOpen }) {
  const { state } = useStore()
  const sec = SECTIONS[section]
  const years = yearsWithLogs(state, section)
  const [year, setYear] = useState(years[0])
  const s = useMemo(() => yearStats(state, section, year), [state, section, year])

  const maxMonth = Math.max(1, ...s.months)
  const maxRating = Math.max(1, ...s.ratingBuckets)
  const busiest = s.logs ? s.months.indexOf(Math.max(...s.months)) : -1
  const hours = Math.round(s.minutes / 60)

  return (
    <div className="view stats">
      <header className="view-head stats-head">
        <h1 className="display-sm">Your {year} in {sec.nouns}</h1>
        {years.length > 1 && (
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
      </header>

      <GoalCard key={year} section={section} year={year} done={s.titles} />

      {!s.logs ? (
        <div className="empty">
          <p>Nothing logged in {year} yet. Stats fill in as your diary does.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ section, view: 'search' })}>Log something</button>
        </div>
      ) : (
        <>
          <div className="tiles">
            <Tile n={s.titles} label={s.titles === 1 ? sec.noun : sec.nouns} />
            <Tile n={hours || '<1'} label={sec.timeUnit} />
            <Tile n={s.avgRating ? s.avgRating.toFixed(1) : '—'} label="average stars" />
            <Tile n={s.rewatches} label={section === 'films' ? 'rewatches' : 'relistens'} />
          </div>

          <section className="block card-block">
            <h2>Month by month</h2>
            <div className="bars" role="img" aria-label={`Entries per month in ${year}`}>
              {s.months.map((n, i) => (
                <div key={i} className={`bar-col ${i === busiest ? 'peak' : ''}`} title={`${MONTHS_LONG[i]}: ${n}`}>
                  <span className={`bar-track ${n ? '' : 'none'}`} style={{ '--h': `${(n / maxMonth) * 100}%` }}>
                    <span className="bar-n">{n || ''}</span>
                    <span className="bar-fill" />
                  </span>
                  <span className="bar-label">{MONTHS[i]}</span>
                </div>
              ))}
            </div>
            {busiest >= 0 && <p className="muted small">Busiest month: {MONTHS_LONG[busiest]} ({s.months[busiest]}).</p>}
          </section>

          <section className="block card-block">
            <h2>How you rate</h2>
            <div className="bars bars-rating" role="img" aria-label="Rating distribution">
              {s.ratingBuckets.map((n, i) => (
                <div key={i} className="bar-col" title={`${(i + 1) / 2} stars: ${n}`}>
                  <span className={`bar-track ${n ? '' : 'none'}`} style={{ '--h': `${(n / maxRating) * 100}%` }}>
                    <span className="bar-n">{n || ''}</span>
                    <span className="bar-fill" />
                  </span>
                  <span className="bar-label">{i % 2 === 1 ? `${(i + 1) / 2}★` : ''}</span>
                </div>
              ))}
            </div>
            <p className="muted small">{ratingVerdict(s.avgRating)}</p>
          </section>

          <div className="two-col">
            {s.genres.length > 0 && <RankList title="Genres" items={s.genres} />}
            {s.creators.length > 0 && s.creators[0].count > 1 && <RankList title={section === 'films' ? 'Directors' : 'Artists'} items={s.creators} />}
            {s.decades.length > 1 && <RankList title="Decades" items={s.decades} />}
          </div>

          {s.best.length > 0 && (
            <section className="block">
              <h2>Highest rated</h2>
              <div className="scroller">
                {s.best.map((e) => (
                  <button key={e.id} type="button" className="card" onClick={() => onOpen(e.item)}>
                    <Cover item={e.item} />
                    <span className="card-title">{e.item.title}</span>
                    <StarsDisplay value={e.rating} size="xs" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Tile({ n, label }) {
  return (
    <div className="tile">
      <span className="tile-n">{n}</span>
      <span className="tile-label">{label}</span>
    </div>
  )
}

function RankList({ title, items }) {
  const max = Math.max(...items.map((i) => i.count))
  return (
    <section className="block card-block rank">
      <h2>{title}</h2>
      <ol>
        {items.map((i) => (
          <li key={i.label}>
            <span className="rank-label">{i.label}</span>
            <span className="rank-bar"><span style={{ width: `${(i.count / max) * 100}%` }} /></span>
            <span className="rank-n">{i.count}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ratingVerdict(avg) {
  if (!avg) return 'Rate a few to see your pattern.'
  if (avg >= 4.2) return 'Generous. Or you just have very good taste.'
  if (avg >= 3.5) return 'You mostly pick well.'
  if (avg >= 2.8) return 'A fair critic — hits and misses.'
  return 'Tough crowd.'
}
