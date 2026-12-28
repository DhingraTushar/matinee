import { useMemo, useState } from 'react'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS, shelfLabel } from '../lib/sections.js'
import { diary, itemsIn, yearStats } from '../lib/stats.js'
import { itemId } from '../lib/reducer.js'
import { formatDate } from '../lib/format.js'
import { navigate } from '../lib/router.js'
import { usePicks } from '../lib/picks.js'
import { useToast } from './Toast.jsx'
import { ItemCard } from './ItemCard.jsx'
import GoalCard from './GoalCard.jsx'
import Stage from './Stage.jsx'

const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])

export default function HomeView({ section, onOpen }) {
  const { state, dispatch } = useStore()
  const toast = useToast()
  const sec = SECTIONS[section]
  const items = itemsIn(state, section)
  const year = new Date().getFullYear()
  const rails = usePicks(section)
  const ready = rails.length > 0

  const now = items.filter((i) => i.shelf === 'now').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  const want = items.filter((i) => i.shelf === 'want').sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
  const recent = diary(state, section).slice(0, 14)
  const stats = useMemo(() => yearStats(state, section, year), [state, section, year])
  // the intro stays put while someone adds their first few
  const [intro] = useState(!items.length)

  const mineOf = (x) => state.items[x.id || itemId(x)]
  const add = (x) => {
    dispatch({ type: 'shelve', meta: x, shelf: 'want' })
    toast(`${x.title} added to ${shelfLabel(section, 'want')}`, { label: 'Undo', run: () => dispatch({ type: 'remove', id: itemId(x) }) })
  }
  const open = (x) => onOpen(mineOf(x) || x)

  // Your own list first, topped up with picks you haven't logged. Dealt once
  // per visit: adding or removing something mustn't reshuffle the stage.
  const stage = useMemo(() => {
    const own = shuffle(want.filter((i) => i.cover)).slice(0, 7)
    const extra = shuffle(rails.flatMap((r) => r.items).filter((p) => !mineOf(p)))
    return [...own, ...extra].slice(0, Math.max(7, own.length)).map((x) => ({ ...x, key: x.id || itemId(x) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, ready])

  return (
    <div className="view home">
      {stage.length > 0
        ? <Stage section={section} entries={stage} intro={intro} isMine={(x) => !!mineOf(x)} onOpen={open} onAdd={add} />
        : <div className="stage stage-empty"><h1 className="stage-title">{sec.label}</h1></div>}

      {!intro && <GoalCard section={section} year={year} done={stats.titles} linkStats />}

      {now.length > 0 && (
        <Rail title={sec.shelves[1].label} onAll={() => navigate({ section, view: 'shelves', arg: 'now' })}>
          {now.map((i) => <ItemCard key={i.id} item={i} onOpen={onOpen} showRating={false} />)}
        </Rail>
      )}

      {recent.length > 0 && (
        <Rail title="Lately" allLabel="Diary" onAll={() => navigate({ section, view: 'diary' })}>
          {recent.map((e) => (
            <ItemCard key={e.id} item={{ ...e.item, rating: e.rating }} onOpen={() => onOpen(e.item)} sub={formatDate(e.date, { day: 'numeric', month: 'short' })} />
          ))}
        </Rail>
      )}

      {want.length > 0 && !intro && (
        <Rail title={sec.shelves[0].label} onAll={() => navigate({ section, view: 'shelves', arg: 'want' })}>
          {want.slice(0, 14).map((i) => <ItemCard key={i.id} item={i} onOpen={onOpen} showRating={false} />)}
        </Rail>
      )}

      {rails.map((r) => (
        <Rail key={r.title} title={r.title}>
          {r.items.map((p) => {
            const mine = mineOf(p)
            return (
              <div key={itemId(p)} className="pick-card">
                <ItemCard item={mine || p} onOpen={open} showRating={false} />
                {mine
                  ? <span className="pick-add done" title={shelfLabel(section, mine.shelf)}><Check size={17} strokeWidth={3} /></span>
                  : <button type="button" className="pick-add" onClick={() => add(p)} aria-label={`Add ${p.title} to ${shelfLabel(section, 'want')}`}><Plus size={19} strokeWidth={2.6} /></button>}
              </div>
            )
          })}
        </Rail>
      ))}
    </div>
  )
}

function Rail({ title, onAll, allLabel = 'See all', children }) {
  return (
    <section className="block rail">
      <div className="block-head">
        <h2>{title}</h2>
        {onAll && <button type="button" className="link-btn" onClick={onAll}>{allLabel} <ArrowRight size={15} /></button>}
      </div>
      <div className="scroller">{children}</div>
    </section>
  )
}
