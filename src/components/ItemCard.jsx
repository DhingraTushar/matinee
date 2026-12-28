import { Heart, RotateCcw } from 'lucide-react'
import Cover from './Cover.jsx'
import { StarsDisplay } from './Stars.jsx'

export function ItemCard({ item, onOpen, sub, showRating = true }) {
  return (
    <button type="button" className={`card ${item.section === 'records' ? 'card-record' : ''}`} onClick={() => onOpen(item)}>
      <Cover item={item} />
      <span className="card-title">{item.title}</span>
      <span className="card-sub">
        {sub ?? [item.year, item.creator].filter(Boolean).join(' · ')}
      </span>
      {showRating && (item.rating > 0 || item.favorite) && (
        <span className="card-meta">
          <StarsDisplay value={item.rating} size="xs" />
          {item.favorite && <Heart size={12} className="fav-dot" fill="currentColor" aria-label="favourite" />}
        </span>
      )}
    </button>
  )
}

export function ItemRow({ item, onOpen, right, note }) {
  return (
    <button type="button" className="row" onClick={() => onOpen(item)}>
      <Cover item={item} size="sm" />
      <span className="row-main">
        <span className="row-title">{item.title} {item.year ? <span className="muted">{item.year}</span> : null}</span>
        <span className="row-sub">{item.creator}</span>
        {note && <span className="row-note">{note}</span>}
      </span>
      <span className="row-right">
        {right ?? (
          <>
            <StarsDisplay value={item.rating} size="xs" />
            {item.logs?.length > 1 && <span className="muted small"><RotateCcw size={11} /> {item.logs.length}×</span>}
          </>
        )}
      </span>
    </button>
  )
}

export function Grid({ children, dense = false }) {
  return <div className={`grid ${dense ? 'grid-dense' : ''}`}>{children}</div>
}
