import { useMemo, useState } from 'react'
import { ArrowRight, Dices, Search } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { diary, itemsIn, yearStats } from '../lib/stats.js'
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

  // never offer the same one twice in a row
  const another = () => {
    const step = 1 + Math.floor(Math.random() * (want.length - 1))
    setPickSeed((want.indexOf(pick) + step + 0.5) % want.length / want.length)
  }

  if (!items.length) return <Welcome section={section} />


  return (
    <div className="view home">
      {pick ? (
        <section className="hero" aria-label={section === 'films' ? 'Tonight’s pick' : 'Something to play'}>
          {pick.cover && <div className="hero-glow" style={{ backgroundImage: `url("${pick.cover}")` }} aria-hidden="true" />}
          <button type="button" className={`hero-cover ${section === 'records' ? 'hero-record' : ''}`} onClick={() => onOpen(pick)} aria-label={`Open ${pick.title}`}>
            <Cover item={pick} />
          </button>
          <div className="hero-body" key={pick.id}>
            <p className="hero-kicker">{greeting()}. {section === 'films' ? 'How about this one tonight?' : 'You’ve been meaning to play this.'}</p>
            <h1 className={`hero-title ${pick.title.length > 22 ? 'long' : ''}`}>{pick.title}</h1>
            <p className="hero-meta">{[pick.creator, pick.year].filter(Boolean).join(' · ')}</p>
            <div className="row-gap hero-actions">
              <button type="button" className="btn btn-primary btn-big" onClick={() => onOpen(pick)}>{section === 'films' ? 'Let’s watch it' : 'Put it on'}</button>
              {want.length > 1 && (
                <button type="button" className="btn btn-ghost btn-big" onClick={another}><Dices size={18} /> Another</button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <header className="view-head">
          <p className="hero-kicker">{greeting()}.</p>
          <h1 className="display">
            {stats.titles
              ? <>{plural(stats.titles, sec.noun, sec.nouns)} {sec.pastVerb} in {year}.</>
              : <>A fresh year for {sec.nouns}.</>}
          </h1>
        </header>
      )}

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

// no artwork before there's a library, so these use the hand-made covers
const FAN = {
  films: ['Stalker', 'Aftersun', 'Paris, Texas', 'Past Lives', 'Seven Samurai'],
  records: ['Pink Moon', 'Vespertine', 'Kind of Blue', 'In Rainbows', 'Blue'],
}

function Welcome({ section }) {
  const sec = SECTIONS[section]
  return (
    <div className="view welcome">
      <div className={`fan ${section === 'records' ? 'fan-records' : ''}`} aria-hidden="true">
        {FAN[section].map((title, i) => (
          <div key={title} className={section === 'records' ? 'card-record' : ''} style={{ '--i': i - 2 }}><Cover item={{ title, section }} /></div>
        ))}
      </div>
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
