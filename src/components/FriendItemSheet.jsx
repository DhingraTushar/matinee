import { Check, Plus, RotateCcw, Share2 } from 'lucide-react'
import Sheet from './Sheet.jsx'
import Cover from './Cover.jsx'
import { StarsDisplay } from './Stars.jsx'
import { useStore } from '../lib/store.jsx'
import { pickMeta } from '../lib/reducer.js'
import { SECTIONS, shelfLabel } from '../lib/sections.js'
import { formatDate, formatRuntime } from '../lib/format.js'
import { itemLink, shareLink } from '../lib/social.js'
import { useToast } from './Toast.jsx'
import ReviewThread from './ReviewThread.jsx'

// Someone else's entry: their rating, diary and review, read-only,
// with a button to put it on your own shelf.
export default function FriendItemSheet({ entry, onClose, onOpenMine }) {
  return (
    <Sheet open={!!entry} onClose={onClose} label={entry?.item.title || 'Details'} wide>
      {entry && <Body entry={entry} onOpenMine={onOpenMine} />}
    </Sheet>
  )
}

function Body({ entry, onOpenMine }) {
  const { item, user } = entry
  const { state, dispatch } = useStore()
  const toast = useToast()
  const sec = SECTIONS[item.section]
  const mine = state.items[item.id]
  const who = user.display_name || `@${user.username}`
  const facts = [item.year, formatRuntime(item.runtime)].filter(Boolean)

  const add = () => {
    dispatch({ type: 'shelve', meta: pickMeta(item), shelf: 'want' })
    toast(`Added to your ${shelfLabel(item.section, 'want')}`)
  }

  const share = async () => {
    const r = await shareLink({ title: `${who} on ${item.title}`, text: item.review ? item.review.slice(0, 120) : `${item.title} on Matinee`, url: itemLink(user.username, item.section, item.id) })
    if (r === 'copied') toast('Link copied')
  }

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
          </div>
        </div>
      </header>

      <section className="detail-actions friend-actions">
        {mine ? (
          <button type="button" className="btn" onClick={() => onOpenMine(mine)}><Check size={16} /> On your {shelfLabel(item.section, mine.shelf)}</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={add}><Plus size={16} /> Add to my {shelfLabel(item.section, 'want')}</button>
        )}
        <button type="button" className="btn btn-ghost" onClick={share}><Share2 size={16} /> Share</button>
      </section>

      <section className="detail-block">
        <h3 className="block-title">{who}</h3>
        <p className="friend-verdict">
          <span className="pill pill-on">{shelfLabel(item.section, item.shelf)}</span>
          <StarsDisplay value={item.rating} size="sm" />
          {item.favorite && <span className="muted small">♥ a favourite</span>}
        </p>
        {item.review && <blockquote className="review-quote">{item.review}</blockquote>}
        <ReviewThread ownerId={user.id} itemId={item.id} section={item.section} />
      </section>

      {item.logs.length > 0 && (
        <section className="detail-block">
          <h3 className="block-title">Diary</h3>
          <ul className="log-list">
            {[...item.logs].reverse().map((l) => (
              <li key={l.id || l.date}>
                <span className="log-date">{formatDate(l.date)}</span>
                <StarsDisplay value={l.rating} />
                {l.again && <span className="tag-again"><RotateCcw size={13} /></span>}
                {l.note && <p className="log-note">{l.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {item.tags?.length > 0 && (
        <section className="detail-block"><div className="chips">{item.tags.map((t) => <span key={t} className="chip chip-tag">#{t}</span>)}</div></section>
      )}
    </article>
  )
}
