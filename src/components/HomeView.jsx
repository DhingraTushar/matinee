import { useMemo, useState } from 'react'
import { ArrowRight, Dices, Search } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { diary, goalPace, itemsIn, yearStats } from '../lib/stats.js'
import { formatDate, greeting, plural } from '../lib/format.js'
import { navigate } from '../lib/router.js'
import { ItemCard, ItemRow } from './ItemCard.jsx'
import Cover from './Cover.jsx'
import GoalCard from './GoalCard.jsx'

export default function HomeView({ section, onOpen }) {
  const { state } = useStore()
  const sec = SECTIONS[section]
  const items = itemsIn(state, section)
  const year = new Date().getFullYear()

  const now = items.filter((i) => i.shelf === 'now').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  const want = items.filter((i) => i.shelf === 'want')
  const recent = diary(state, section).slice(0, 6)
  const stats = useMemo(() => yearStats(state, section, year), [state, section, year])

  const [pickSeed, setPickSeed] = useState(() => Math.random())
  const pick = want.length ? want[Math.floor(pickSeed * want.length) % want.length] : null

  if (!items.length) return <Welcome section={section} />

  const goal = state.goals[section]?.[year] || 0
  const pace = goalPace(stats.titles, goal)

  return (
    <div className="view home">
      <header className="view-head">
        <p className="eyebrow">{greeting()}.</p>
        <h1 className="display">
          {stats.titles
            ? <>{plural(stats.titles, sec.noun, sec.nouns)} {sec.pastVerb} in {year}{pace && pace.diff > 0 ? ' — ahead of pace.' : '.'}</>
            : <>A fresh year for {sec.nouns}.</>}
        </h1>
      </header>

      <GoalCard section={section} year={year} done={stats.titles} />

      <section className="block">
        <div className="block-head">
          <h2>{sec.shelves[1].label}</h2>
          {now.length > 0 && <button type="button" className="link-btn" onClick={() => navigate({ section, view: 'shelves', arg: 'now' })}>All <ArrowRight size={14} /></button>}
        </div>
        {now.length ? (
          <div className="scroller">
            {now.slice(0, 12).map((i) => <ItemCard key={i.id} item={i} onOpen={onOpen} showRating={false} />)}
          </div>
        ) : <p className="empty-line">{sec.nowEmpty}</p>}
      </section>

      {pick && (
        <section className="block pick">
          <div className="pick-cover" onClick={() => onOpen(pick)}><Cover item={pick} /></div>
          <div className="pick-body">
            <p className="eyebrow">{section === 'films' ? 'Tonight’s pick from your watchlist' : 'Something you meant to hear'}</p>
            <h3 className="pick-title">{pick.title}</h3>
            <p className="muted">{[pick.creator, pick.year].filter(Boolean).join(' · ')}</p>
            <div className="row-gap">
              <button type="button" className="btn btn-primary" onClick={() => onOpen(pick)}>Open</button>
              {want.length > 1 && (
                <button type="button" className="btn btn-ghost" onClick={() => setPickSeed(Math.random())}><Dices size={16} /> Another</button>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="block">
        <div className="block-head">
          <h2>Lately</h2>
          {recent.length > 0 && <button type="button" className="link-btn" onClick={() => navigate({ section, view: 'diary' })}>Diary <ArrowRight size={14} /></button>}
        </div>
        {recent.length ? (
          <div className="rows">
            {recent.map((e) => (
              <ItemRow key={e.id} item={e.item} onOpen={onOpen} note={e.note} right={<span className="muted small">{formatDate(e.date, { day: 'numeric', month: 'short' })}</span>} />
            ))}
          </div>
        ) : <p className="empty-line">Nothing logged yet. Open anything and hit “{sec.logLabel}”.</p>}
      </section>
    </div>
  )
}

function Welcome({ section }) {
  const sec = SECTIONS[section]
  return (
    <div className="view welcome">
      <div className="welcome-art" aria-hidden="true">{section === 'films' ? <FilmStrip /> : <Vinyl />}</div>
      <h1 className="display">{section === 'films' ? 'Every film you’ve watched, and the ones you keep meaning to.' : 'The records that got you through, and the ones still in the pile.'}</h1>
      <p className="lede">
        Search for something, put it on a shelf, give it stars. Log each {section === 'films' ? 'watch' : 'listen'} with a date and a line or two, and by December you’ve got a diary worth reading back.
      </p>
      <button type="button" className="btn btn-primary btn-big" onClick={() => navigate({ section, view: 'search' })}>
        <Search size={18} /> Find your first {sec.noun}
      </button>
      <div className="suggest">
        <span className="muted small">or start with one of mine:</span>
        <div className="chips">
          {sec.suggestions.map((s) => (
            <button key={s} type="button" className="chip chip-btn" onClick={() => navigate({ section, view: 'search', params: { q: s } })}>{s}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

function FilmStrip() {
  return (
    <svg viewBox="0 0 200 80" width="200" height="80">
      <rect x="0" y="8" width="200" height="64" rx="4" fill="currentColor" opacity=".9" />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i}>
          <rect x={6 + i * 16.5} y="12" width="9" height="6" rx="1.5" fill="var(--bg)" />
          <rect x={6 + i * 16.5} y="62" width="9" height="6" rx="1.5" fill="var(--bg)" />
        </g>
      ))}
      {[0, 1, 2, 3].map((i) => <rect key={i} x={8 + i * 48} y="24" width="42" height="32" rx="2" fill="var(--accent)" opacity={0.35 + i * 0.18} />)}
    </svg>
  )
}

function Vinyl() {
  return (
    <svg viewBox="0 0 100 100" width="96" height="96" className="spin-slow">
      <circle cx="50" cy="50" r="48" fill="currentColor" />
      {[40, 34, 28].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--bg)" strokeOpacity=".18" />)}
      <circle cx="50" cy="50" r="16" fill="var(--accent)" />
      <circle cx="50" cy="50" r="2.5" fill="var(--bg)" />
    </svg>
  )
}
