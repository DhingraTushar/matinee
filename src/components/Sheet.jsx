import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// Bottom sheet on phones, centred dialog on bigger screens.
export default function Sheet({ open, onClose, children, label, wide = false }) {
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return
    const prevFocus = document.activeElement
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    // focus the panel itself rather than the first input, so the iOS
    // keyboard doesn't jump up the moment the sheet opens
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }))
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
      prevFocus?.focus?.({ preventScroll: true })
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="sheet-root" role="presentation">
      <div className="sheet-backdrop" onClick={onClose} />
      <div ref={panel} className={`sheet ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="sheet-grab" aria-hidden="true" />
        <button type="button" className="icon-btn sheet-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  )
}
