import { useMemo, useState } from 'react'
import { LayoutGrid, List, Search } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { itemsIn } from '../lib/stats.js'
import { navigate } from '../lib/router.js'
import { Grid, ItemCard, ItemRow } from './ItemCard.jsx'
import ShareButton from './ShareButton.jsx'

const SORTS = {
  added: { label: 'Recently added', fn: (a, b) => (b.addedAt || 0) - (a.addedAt || 0) },
  logged: { label: 'Last logged', fn: (a, b) => (lastLog(b)).localeCompare(lastLog(a)) || (b.addedAt || 0) - (a.addedAt || 0) },
  rating: { label: 'Your rating', fn: (a, b) => (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title) },
  title: { label: 'Title', fn: (a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title)) },
  year: { label: 'Release year', fn: (a, b) => (b.year || 0) - (a.year || 0) },
  creator: { label: 'Director / artist', fn: (a, b) => (a.creator || '~').localeCompare(b.creator || '~') },
}

function lastLog(item) {
  return item.logs?.length ? item.logs[item.logs.length - 1].date : ''
}

// "The Thin Red Line" files under T, as any record shop would agree
function sortTitle(t) {
  return t.replace(/^(the|a|an)\s+/i, '')
}

export default function ShelvesView({ section, shelf, onOpen }) {
  const { state, dispatch } = useStore()
  const sec = SECTIONS[section]
  const tabs = [...sec.shelves, { id: 'fav', label: 'Favourites' }, { id: 'all', label: 'All' }]
  const active = tabs.some((t) => t.id === shelf) ? shelf : 'done'
  const [sort, setSort] = useState(active === 'done' ? 'logged' : 'added')
  const [filter, setFilter] = useState('')
  const [tag, setTag] = useState('')
  const view = state.settings.view

  const all = itemsIn(state, section)
  const counts = useMemo(() => {
    const c = { want: 0, now: 0, done: 0, fav: 0, all: all.length }
    for (const i of all) { c[i.shelf]++; if (i.favorite) c.fav++ }
    return c
  }, [all])

  const inShelf = all.filter((i) => active === 'all' || (active === 'fav' ? i.favorite : i.shelf === active))
  const tags = [...new Set(inShelf.flatMap((i) => i.tags))].sort()
  const f = filter.trim().toLowerCase()
  const list = inShelf
    .filter((i) => !tag || i.tags.includes(tag))
    .filter((i) => !f || `${i.title} ${i.creator || ''} ${i.year || ''} ${(i.genres || []).join(' ')}`.toLowerCase().includes(f))
    .sort(SORTS[sort].fn)

  return (
    <div className="view shelves">
      <div className="tabs" role="tablist" aria-label="Shelves">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            className={active === t.id ? 'active' : ''}
            onClick={() => { setTag(''); navigate({ section, view: 'shelves', arg: t.id }, { replace: true }) }}
          >
            {t.label} <span className="count">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="filter">
          <Search size={16} aria-hidden="true" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${inShelf.length} ${inShelf.length === 1 ? sec.noun : sec.nouns}`} aria-label="Filter this shelf" />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
          {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        {['want', 'done', 'fav'].includes(active) && inShelf.length > 0 && (
          <ShareButton
            section={section}
            tab={active}
            className="btn btn-small"
            title={`My ${tabs.find((t) => t.id === active).label.toLowerCase()}`}
            text={`My ${tabs.find((t) => t.id === active).label.toLowerCase()} on Matinee`}
          />
        )}
        <div className="seg" role="group" aria-label="Layout">
          <button type="button" className={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} onClick={() => dispatch({ type: 'setting', key: 'view', value: 'grid' })} aria-label="Grid"><LayoutGrid size={16} /></button>
          <button type="button" className={view === 'list' ? 'active' : ''} aria-pressed={view === 'list'} onClick={() => dispatch({ type: 'setting', key: 'view', value: 'list' })} aria-label="List"><List size={16} /></button>
        </div>
      </div>

      {tags.length > 0 && (
        <div className="chips tag-filter">
          {tags.map((t) => (
            <button key={t} type="button" className={`chip chip-btn ${tag === t ? 'active' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <div className="empty">
          {inShelf.length === 0 ? (
            <>
              <p>{emptyText(section, active)}</p>
              <button type="button" className="btn btn-primary" onClick={() => navigate({ section, view: 'search' })}>Search {sec.nouns}</button>
            </>
          ) : <p>No matches. Try a different filter.</p>}
        </div>
      ) : view === 'list' ? (
        <div className="rows">{list.map((i) => <ItemRow key={i.id} item={i} onOpen={onOpen} />)}</div>
      ) : (
        <Grid>{list.map((i) => <ItemCard key={i.id} item={i} onOpen={onOpen} />)}</Grid>
      )}
    </div>
  )
}

function emptyText(section, shelf) {
  const films = section === 'films'
  switch (shelf) {
    case 'want': return films ? 'Your watchlist is empty. Somebody must have recommended you something.' : 'Nothing queued up. Ask a friend what they’re listening to.'
    case 'now': return films ? 'Not in the middle of anything.' : 'Nothing on rotation right now.'
    case 'done': return films ? 'No films marked as watched yet.' : 'No records marked as heard yet.'
    case 'fav': return 'No favourites yet. Tap the heart on the ones that matter.'
    default: return 'Nothing here yet.'
  }
}
