import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, Plus, Search as SearchIcon, WifiOff, X } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { search } from '../lib/api.js'
import { itemId } from '../lib/reducer.js'
import { SECTIONS, shelfLabel } from '../lib/sections.js'
import { navigate } from '../lib/router.js'
import { useToast } from './Toast.jsx'
import Cover from './Cover.jsx'
import ManualAdd from './ManualAdd.jsx'

export default function SearchView({ section, initialQuery = '', onOpen }) {
  const { state, dispatch } = useStore()
  const toast = useToast()
  const sec = SECTIONS[section]
  const [q, setQ] = useState(initialQuery)
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | done | error
  const [manual, setManual] = useState(false)
  const input = useRef(null)

  useEffect(() => {
    // don't pop the keyboard up on phones unless they came here to type
    if (window.matchMedia('(pointer: fine)').matches || !initialQuery) input.current?.focus({ preventScroll: true })
    // only on arrival; the query param changes on every keystroke after that
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const term = q.trim()
    // keep the query in the URL so refresh/back keeps your place
    navigate({ section, view: 'search', params: { q: term } }, { replace: true })
    if (term.length < 2) { setResults([]); setStatus('idle'); return }
    const ctl = new AbortController()
    setStatus('loading')
    const t = setTimeout(() => {
      search(section, term, { signal: ctl.signal, country: state.settings.country })
        .then((r) => { setResults(r); setStatus('done') })
        .catch((err) => { if (err.name !== 'AbortError') setStatus('error') })
    }, 320)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, section, state.settings.country])

  const quickAdd = (r) => {
    dispatch({ type: 'shelve', meta: r, shelf: 'want' })
    toast(`Added to ${shelfLabel(section, 'want')}`)
  }

  return (
    <div className="view search">
      <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); input.current?.blur() }}>
        <SearchIcon size={20} className="searchbar-icon" aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={sec.searchHint}
          aria-label={sec.searchHint}
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          enterKeyHint="search"
        />
        {status === 'loading' && <Loader2 size={18} className="spin muted" aria-label="Searching" />}
        {q && status !== 'loading' && (
          <button type="button" className="icon-btn subtle" onClick={() => { setQ(''); input.current?.focus() }} aria-label="Clear search"><X size={18} /></button>
        )}
      </form>

      {status === 'idle' && (
        <div className="search-idle">
          <p className="muted">{section === 'films' ? 'Adding the year helps with remakes — “Suspiria 1977”.' : 'Artist + title works best — “Blue Joni Mitchell”.'}</p>
          <div className="chips">
            {sec.suggestions.map((s) => <button key={s} type="button" className="chip chip-btn" onClick={() => setQ(s)}>{s}</button>)}
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="empty">
          <WifiOff size={28} />
          <p>{navigator.onLine ? 'The catalogue didn’t answer. Give it a second and try again.' : 'You’re offline. Your shelves still work; search needs a connection.'}</p>
        </div>
      )}

      {status === 'done' && results.length === 0 && (
        <div className="empty">
          <p>Nothing for “{q.trim()}”. Check the spelling, or try fewer words.</p>
        </div>
      )}

      {results.length > 0 && status !== 'error' && (
        <ul className="results" aria-busy={status === 'loading'}>
          {results.map((r) => {
            const mine = state.items[itemId(r)]
            return (
              <li key={itemId(r)} className="result">
                <button type="button" className="result-main" onClick={() => onOpen(mine ? { ...r, ...mine } : r)}>
                  <Cover item={r} size="sm" />
                  <span className="row-main">
                    <span className="row-title">{r.title} {r.year ? <span className="muted">{r.year}</span> : null}</span>
                    <span className="row-sub">{r.creator || r.blurb}</span>
                    {r.creator && r.blurb && section === 'records' && <span className="row-note">{r.blurb}</span>}
                  </span>
                </button>
                {mine ? (
                  <span className="pill pill-on" title={shelfLabel(section, mine.shelf)}><Check size={14} /> {SECTIONS[section].shelves.find((s) => s.id === mine.shelf)?.short}</span>
                ) : (
                  <button type="button" className="icon-btn add-btn" onClick={() => quickAdd(r)} aria-label={`Add ${r.title} to ${shelfLabel(section, 'want')}`}>
                    <Plus size={20} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="manual-cta">
        <span className="muted small">Can’t find it? Shorts, bootlegs, your friend’s band…</span>
        <button type="button" className="link-btn" onClick={() => setManual(true)}>Add it by hand</button>
      </div>
      <ManualAdd open={manual} section={section} initialTitle={q.trim()} onClose={() => setManual(false)} onAdded={(item) => { setManual(false); onOpen(item) }} />
    </div>
  )
}
