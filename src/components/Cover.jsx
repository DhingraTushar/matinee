import { useState } from 'react'
import { hueFrom } from '../lib/format.js'

// Poster / sleeve with a hand-made fallback for when there is no artwork,
// or the image 404s (Wikipedia renames files more often than you'd think).
export default function Cover({ item, size = 'md', ratio }) {
  const [broken, setBroken] = useState(false)
  const r = ratio || (item.section === 'records' ? '1 / 1' : '2 / 3')
  const showImg = item.cover && !broken
  const hue = hueFrom(item.title + (item.creator || ''))

  return (
    <div className={`cover cover-${size}`} style={{ aspectRatio: r, '--hue': hue }}>
      {showImg ? (
        <img src={item.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <div className="cover-fallback" aria-hidden="true">
          <span className="cover-fallback-title">{item.title}</span>
          {item.year ? <span className="cover-fallback-year">{item.year}</span> : null}
        </div>
      )}
    </div>
  )
}
