import { useEffect, useRef, useState } from 'react'
import { hueFrom } from '../lib/format.js'

// Browsers' own lazy loading starts a couple of screens early, sideways too.
// That's 30 posters at once on the home page, and Wikipedia slows to a crawl.
// So: only what's on screen, or about to be.
const waiting = new WeakMap()
let watcher = null
function whenNear(el, cb) {
  if (!('IntersectionObserver' in window)) { cb(); return () => {} }
  watcher ??= new IntersectionObserver((seen) => {
    for (const e of seen) if (e.isIntersecting) { waiting.get(e.target)?.(); watcher.unobserve(e.target) }
  }, { rootMargin: '250px 120px' })
  waiting.set(el, cb)
  watcher.observe(el)
  return () => watcher.unobserve(el)
}

// Poster / sleeve with a hand-made fallback for when there is no artwork,
// or the image 404s (Wikipedia renames files more often than you'd think).
export default function Cover({ item, size = 'md', ratio, eager = false }) {
  const [broken, setBroken] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [near, setNear] = useState(eager)
  const box = useRef(null)
  useEffect(() => (near ? undefined : whenNear(box.current, () => setNear(true))), [near])
  const r = ratio || (item.section === 'records' ? '1 / 1' : '2 / 3')
  const showImg = item.cover && near && !broken
  const hue = hueFrom(item.title + (item.creator || ''))

  return (
    <div ref={box} className={`cover cover-${size}`} style={{ aspectRatio: r, '--hue': hue }}>
      {/* the title card sits underneath, so a slow poster never looks broken */}
      {!loaded && (
        <div className="cover-fallback" aria-hidden="true">
          <span className="cover-fallback-title">{item.title}</span>
          {item.year ? <span className="cover-fallback-year">{item.year}</span> : null}
        </div>
      )}
      {showImg && (
        <img
          src={item.cover}
          alt=""
          {...(eager ? { fetchpriority: 'high' } : null)} // React 18 only passes the lowercase name through
          decoding="async"
          referrerPolicy="no-referrer"
          className={loaded ? 'in' : ''}
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
        />
      )}
    </div>
  )
}
