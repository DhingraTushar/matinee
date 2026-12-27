import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarPlus, ExternalLink, Heart, ListMusic, RotateCcw, Trash2 } from 'lucide-react'
import Sheet from './Sheet.jsx'
import Cover from './Cover.jsx'
import Stars, { StarsDisplay } from './Stars.jsx'
import { useStore } from '../lib/store.jsx'
import { useToast } from './Toast.jsx'
import ShareButton from './ShareButton.jsx'
import ReviewThread from './ReviewThread.jsx'
import { useAuth } from '../lib/auth.jsx'
import { details } from '../lib/api.js'
import { itemId } from '../lib/reducer.js'
import { SECTIONS, shelfLabel } from '../lib/sections.js'
import { formatDate, formatMs, formatRuntime, todayISO } from '../lib/format.js'

// Little in-memory cache so reopening something doesn't refetch it.
const detailCache = new Map()

export default function DetailSheet({ target, onClose }) {
  return (
    <Sheet open={!!target} onClose={onClose} label={target?.title || 'Details'} wide>
      {target && <Detail key={target.id || itemId(target)} target={target} onClose={onClose} />}
    </Sheet>
  )
}

function Detail({ target, onClose }) {
  const { state, dispatch } = useStore()
  const toast = useToast()
  const { user, profile } = useAuth()
  const id = target.id || itemId(target)
  const saved = state.items[id]
  const sec = SECTIONS[target.section]

  const [extra, setExtra] = useState(() => detailCache.get(id) || null)
  const [loading, setLoading] = useState(!extra && target.source !== 'manual')
  const [logOpen, setLogOpen] = useState(false)
  const [showTracks, setShowTracks] = useState(false)

  const item = useMemo(() => ({ ...target, ...(extra || {}), ...(saved || {}), id }), [target, extra, saved, id])
  // metadata to send along with any action, so first-time saves are complete
  const meta = useMemo(() => {
    const m = { ...target, ...(extra || {}), id }
    delete m.tracklist
    return m
  }, [target, extra, id])

  useEffect(() => {
    if (extra || target.source === 'manual') return
    const ctl = new AbortController()
    details(target, { signal: ctl.signal, country: state.settings.country })
      .then((d) => {
        detailCache.set(id, d)
        setExtra(d)
        // quietly backfill runtime/genres etc. on items already in the library
        if (state.items[id]) {
          const patch = {}
          for (const k of ['runtime', 'genres', 'synopsis', 'imdb', 'tracks']) {
            if (d[k] && !state.items[id][k]) patch[k] = d[k]
          }
          if (Object.keys(patch).length) dispatch({ type: 'save', meta: { id, section: target.section }, patch })
        }
      })
      .catch((err) => { if (err.name !== 'AbortError') setExtra({}) })
      .finally(() => setLoading(false))
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const setShelf = (shelf) => {
    if (saved?.shelf === shelf) return
    dispatch({ type: 'shelve', meta, shelf })
    toast(`${saved ? 'Moved to' : 'Added to'} ${shelfLabel(item.section, shelf)}`)
    if (shelf === 'done' && !item.logs?.length) setLogOpen(true)
  }

  const setRating = (rating) => {
    dispatch({ type: 'save', meta, patch: { rating, ...(saved ? {} : { shelf: 'done' }) } })
  }

  const remove = () => {
    const snapshot = saved
    dispatch({ type: 'remove', id })
    onClose()
    toast(`Removed “${item.title}”`, { label: 'Undo', run: () => dispatch({ type: 'restore', item: snapshot }) })
  }

  const facts = [item.year, formatRuntime(item.runtime), item.section === 'records' && item.tracks ? `${item.tracks} tracks` : null].filter(Boolean)

  return (
    <article className="detail">
      <header className="detail-hero">
        {item.cover && <div className="detail-hero-bg" style={{ backgroundImage: `url("${item.cover}")` }} aria-hidden="true" />}
        <div className="detail-hero-inner">
          <Cover item={item} size="lg" />
          <div className="detail-titles">
            <h2 className="detail-title">{item.title}</h2>
            {item.creator && <p className="detail-creator">{sec.creatorPrefix ? `${sec.creatorPrefix} ` : ''}{item.creator}</p>}
            {facts.length > 0 && <p className="detail-facts">{facts.join(' · ')}</p>}
            {item.genres?.length > 0 && (
              <div className="chips">{item.genres.map((g) => <span key={g} className="chip">{g}</span>)}</div>
            )}
          </div>
        </div>
      </header>

      <section className="detail-actions">
        <div className="shelf-picker" role="group" aria-label="Shelf">
          {sec.shelves.map((s) => (
            <button key={s.id} type="button" className={saved?.shelf === s.id ? 'active' : ''} aria-pressed={saved?.shelf === s.id} onClick={() => setShelf(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`icon-btn heart ${saved?.favorite ? 'on' : ''}`}
          aria-pressed={!!saved?.favorite}
          aria-label={saved?.favorite ? 'Remove from favourites' : 'Add to favourites'}
          onClick={() => dispatch({ type: 'save', meta, patch: { favorite: !saved?.favorite } })}
        >
          <Heart size={22} fill={saved?.favorite ? 'currentColor' : 'none'} />
        </button>
      </section>

      <section className="detail-rate">
        <div>
          <span className="label">Your rating</span>
          <Stars value={saved?.rating || 0} onChange={setRating} />
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setLogOpen((v) => !v)} aria-expanded={logOpen}>
          <CalendarPlus size={18} /> {saved?.logs?.length ? sec.againLabel : sec.logLabel}
        </button>
      </section>

      {logOpen && (
        <LogForm
          sec={sec}
          defaultRating={saved?.rating || 0}
          isAgain={!!saved?.logs?.length}
          onCancel={() => setLogOpen(false)}
          onSave={(entry) => {
            dispatch({ type: 'log', meta, entry })
            setLogOpen(false)
            toast(`Logged for ${formatDate(entry.date, { day: 'numeric', month: 'short' })}`)
          }}
        />
      )}

      {saved?.logs?.length > 0 && (
        <section className="detail-block">
          <h3 className="block-title">Your diary</h3>
          <ul className="log-list">
            {[...saved.logs].reverse().map((l) => (
              <li key={l.id}>
                <span className="log-date">{formatDate(l.date)}</span>
                <StarsDisplay value={l.rating} />
                {l.again && <span className="tag-again" title={sec.againLabel}><RotateCcw size={13} /></span>}
                {l.note && <p className="log-note">{l.note}</p>}
                <button type="button" className="icon-btn subtle" aria-label="Delete this diary entry" onClick={() => dispatch({ type: 'unlog', id, logId: l.id })}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {saved && <ReviewBox key={`r-${id}`} item={saved} sec={sec} onSave={(review) => dispatch({ type: 'save', meta: { id, section: item.section }, patch: { review } })} />}
      {saved && user && profile && (
        <div className="detail-block own-thread">
          <ReviewThread ownerId={user.id} itemId={id} section={item.section} compactWhenEmpty />
        </div>
      )}
      {saved && <TagBox item={saved} onSave={(tags) => dispatch({ type: 'save', meta: { id, section: item.section }, patch: { tags } })} />}

      {(item.synopsis || loading) && (
        <section className="detail-block">
          <h3 className="block-title">About</h3>
          {item.synopsis ? <p className="synopsis">{item.synopsis}</p> : <div className="skeleton-lines"><span /><span /><span /></div>}
        </section>
      )}

      {extra?.tracklist?.length > 0 && (
        <section className="detail-block">
          <button type="button" className="block-title block-toggle" onClick={() => setShowTracks((v) => !v)} aria-expanded={showTracks}>
            <ListMusic size={16} /> Tracklist <span className="muted">({extra.tracklist.length})</span>
          </button>
          {showTracks && (
            <ol className="tracklist">
              {extra.tracklist.map((t, i) => (
                <li key={`${t.disc}-${t.n}-${i}`}><span className="track-n">{t.n}</span><span className="track-title">{t.title}</span><span className="track-time">{formatMs(t.ms)}</span></li>
              ))}
            </ol>
          )}
        </section>
      )}

      <footer className="detail-footer">
        <div className="links">
          {item.link && <a href={item.link} target="_blank" rel="noreferrer">{item.source === 'it' ? 'Apple Music' : 'Wikipedia'} <ExternalLink size={13} /></a>}
          {item.imdb && <a href={item.imdb} target="_blank" rel="noreferrer">IMDb <ExternalLink size={13} /></a>}
        </div>
        {saved && (
          <ShareButton
            section={item.section}
            itemId={id}
            title={`${item.title}${item.year ? ` (${item.year})` : ''}`}
            text={saved.review ? `My review of ${item.title}` : `${item.title}, on my Matinee shelves`}
            label={saved.review ? 'Share review' : 'Share'}
          />
        )}
        {saved && (
          <button type="button" className="btn btn-ghost danger" onClick={remove}>
            <Trash2 size={16} /> Remove
          </button>
        )}
      </footer>
      {saved && <p className="added-note">On your shelves since {new Date(saved.addedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>}
    </article>
  )
}

function LogForm({ sec, defaultRating, isAgain, onSave, onCancel }) {
  const [date, setDate] = useState(todayISO())
  const [rating, setRating] = useState(defaultRating)
  const [note, setNote] = useState('')
  const [again, setAgain] = useState(isAgain)

  return (
    <form className="log-form" onSubmit={(e) => { e.preventDefault(); onSave({ date, rating, note, again }) }}>
      <div className="log-form-row">
        <label className="field">
          <span className="label">Date</span>
          <input type="date" value={date} max={todayISO()} required onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="field">
          <span className="label">Rating this time</span>
          <Stars value={rating} onChange={setRating} size="md" />
        </div>
      </div>
      <label className="field">
        <span className="label">A line or two (optional)</span>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={sec.key === 'films' ? 'Where, who with, what stuck with you…' : 'Headphones on the train? Vinyl? What stood out…'} />
      </label>
      <div className="log-form-row end">
        <label className="check">
          <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> {sec.againLabel}
        </label>
        <div className="row-gap">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save</button>
        </div>
      </div>
    </form>
  )
}

function ReviewBox({ item, sec, onSave }) {
  const [text, setText] = useState(item.review || '')
  const dirty = text !== (item.review || '')
  // closing the sheet mid-sentence shouldn't lose the review
  const latest = useRef({ text, dirty, onSave })
  latest.current = { text, dirty, onSave }
  useEffect(() => () => {
    const { text: t, dirty: d, onSave: save } = latest.current
    if (d) save(t)
  }, [])
  return (
    <section className="detail-block">
      <h3 className="block-title">Your review</h3>
      <textarea
        className="review"
        rows={text ? 5 : 3}
        value={text}
        placeholder={`What did you make of it? Nobody else reads this unless you show them.`}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => dirty && onSave(text)}
        aria-label={`Review of ${item.title}`}
      />
      {dirty && <div className="review-bar"><span className="muted">Unsaved</span><button type="button" className="btn btn-small" onClick={() => onSave(text)}>Save review</button></div>}
      {!dirty && text && <span className="muted small">Saved · {text.trim().split(/\s+/).length} words about a {sec.noun}</span>}
    </section>
  )
}

function TagBox({ item, onSave }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const t = draft.trim().toLowerCase().replace(/^#/, '')
    if (t && !item.tags.includes(t)) onSave([...item.tags, t])
    setDraft('')
  }
  return (
    <section className="detail-block">
      <h3 className="block-title">Tags</h3>
      <div className="chips">
        {item.tags.map((t) => (
          <button key={t} type="button" className="chip chip-tag" onClick={() => onSave(item.tags.filter((x) => x !== t))} aria-label={`Remove tag ${t}`}>
            #{t} <span aria-hidden="true">×</span>
          </button>
        ))}
        <input
          className="tag-input"
          value={draft}
          placeholder={item.tags.length ? 'add another' : item.section === 'films' ? 'cinema, with dad, 35mm…' : 'vinyl, late night, road trip…'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }}
          onBlur={add}
          aria-label="Add a tag"
          enterKeyHint="done"
        />
      </div>
    </section>
  )
}
