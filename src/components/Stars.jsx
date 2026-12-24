import { useState } from 'react'

function Star({ fill }) {
  // fill: 0, 0.5 or 1
  return (
    <svg viewBox="0 0 24 24" className="star" aria-hidden="true">
      <defs>
        <clipPath id="half-star"><rect x="0" y="0" width="12" height="24" /></clipPath>
      </defs>
      <path className="star-bg" d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z" />
      {fill > 0 && (
        <path
          className="star-fg"
          clipPath={fill < 1 ? 'url(#half-star)' : undefined}
          d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"
        />
      )}
    </svg>
  )
}

export function StarsDisplay({ value, size = 'sm' }) {
  if (!value) return null
  return (
    <span className={`stars stars-${size}`} aria-label={`${value} out of 5 stars`} title={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} fill={value >= n ? 1 : value >= n - 0.5 ? 0.5 : 0} />)}
    </span>
  )
}

// Tap the left half of a star for a half. Tap your current rating again to clear it.
export default function Stars({ value = 0, onChange, size = 'lg', label = 'Rating' }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value

  const pick = (e, n) => {
    // detail === 0 means keyboard/assistive "click" with no pointer position
    if (e.type === 'click' && e.detail === 0) return n
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX ?? rect.left + rect.width) - rect.left
    return x < rect.width / 2 ? n - 0.5 : n
  }

  const onKey = (e) => {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key]
    if (step) {
      e.preventDefault()
      onChange(Math.max(0, Math.min(5, value + step)))
    } else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === '0') {
      onChange(0)
    }
  }

  return (
    <div
      className={`stars stars-input stars-${size}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value}
      aria-valuetext={value ? `${value} stars` : 'Not rated'}
      onKeyDown={onKey}
      onPointerLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onPointerMove={(e) => e.pointerType === 'mouse' && setHover(pick(e, n))}
          onClick={(e) => {
            const v = pick(e, n)
            onChange(v === value ? 0 : v)
            setHover(0)
          }}
        >
          <Star fill={shown >= n ? 1 : shown >= n - 0.5 ? 0.5 : 0} />
        </button>
      ))}
    </div>
  )
}
