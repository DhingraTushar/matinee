import { useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import Cover from './Cover.jsx'
import { navigate } from '../lib/router.js'

const longestWord = (t) => Math.max(...t.split(/[\s-]+/).map((w) => w.length))

// The poster stage at the top of home: flick through a handful of covers,
// the whole page lights up in the colours of the one in front.
export default function Stage({ section, entries, intro, isMine, onOpen, onAdd }) {
  const [{ at, prev }, setAt] = useState({ at: 0, prev: null })
  const touch = useRef(null)
  const n = entries.length
  const active = entries[at % n]
  const mine = isMine(active)
  const films = section === 'films'

  const show = (i) => setAt((s) => ({ at: (i + n) % n, prev: entries[s.at].cover }))

  const slot = (i) => {
    let o = i - at
    if (o > n / 2) o -= n
    if (o < -n / 2) o += n
    return o
  }

  return (
    <section
      className={`stage ${films ? '' : 'stage-records'}`}
      aria-roledescription="carousel"
      aria-label={films ? 'Films to watch' : 'Records to play'}
      onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY] }}
      onTouchEnd={(e) => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current[0]
        const dy = e.changedTouches[0].clientY - touch.current[1]
        touch.current = null
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) show(at + (dx < 0 ? 1 : -1))
      }}
    >
      <div className="stage-lights" aria-hidden="true">
        {prev && prev !== active.cover && <div key={`p${prev}`} style={{ backgroundImage: `url("${prev}")` }} />}
        <div key={active.cover} className="up" style={{ backgroundImage: `url("${active.cover}")` }} />
      </div>

      <div className="stage-body">
        {intro ? (
          <>
            <h1 className="stage-title intro" style={{ '--w': 8 }}>{films ? 'Remember every film you watch.' : 'Remember every record you play.'}</h1>
            <p className="stage-meta">Save what you want to {films ? 'see' : 'hear'}, rate what you have, and look back on your year.</p>
          </>
        ) : (
          <div key={active.key} className="stage-text">
            <p className="stage-kicker">{mine ? (films ? 'On your watchlist' : 'On your list') : 'Worth your evening'}</p>
            <h1 className={`stage-title ${active.title.length > 20 ? 'long' : ''}`} style={{ '--w': longestWord(active.title) }}>{active.title}</h1>
            <p className="stage-meta">{[active.creator, active.year].filter(Boolean).join(', ')}</p>
          </div>
        )}
        <div className="stage-actions">
          {intro && (
            <button type="button" className="btn btn-primary btn-big" onClick={() => navigate({ section, view: 'search' })}><Search size={19} /> Find a {films ? 'film' : 'record'}</button>
          )}
          {mine
            ? <button type="button" className={`btn btn-big ${intro ? 'btn-glass' : 'btn-primary'}`} onClick={() => onOpen(active)}><Check size={19} /> Open</button>
            : <button type="button" className={`btn btn-big ${intro ? 'btn-glass' : 'btn-primary'}`} onClick={() => onAdd(active)}><Plus size={19} /> {intro ? `Add ${active.title.length > 16 ? 'this one' : active.title}` : films ? 'Watchlist' : 'Add to list'}</button>}
          {!intro && !mine && <button type="button" className="btn btn-big btn-glass" onClick={() => onOpen(active)}>Details</button>}
        </div>
      </div>

      <div className="flow">
        <div className="flow-track">
          {entries.map((e, i) => {
            const o = slot(i)
            const a = Math.abs(o)
            return (
              <button
                key={e.key}
                type="button"
                className={`flow-card ${o === 0 ? 'front' : ''}`}
                style={{ '--o': o, '--a': a, zIndex: 10 - a, opacity: a > 2 ? 0 : 1, pointerEvents: a > 2 ? 'none' : undefined }}
                tabIndex={o === 0 ? 0 : -1}
                aria-hidden={o !== 0}
                aria-label={`Open ${e.title}`}
                onClick={() => (o === 0 ? onOpen(e) : show(i))}
              >
                <Cover item={e} eager={o === 0} />
              </button>
            )
          })}
        </div>
        {n > 1 && (
          <div className="flow-nav">
            <button type="button" className="icon-btn" onClick={() => show(at - 1)} aria-label="Previous"><ChevronLeft size={22} /></button>
            <span aria-live="polite">{intro ? active.title : `${at + 1} of ${n}`}</span>
            <button type="button" className="icon-btn" onClick={() => show(at + 1)} aria-label="Next"><ChevronRight size={22} /></button>
          </div>
        )}
      </div>
    </section>
  )
}
