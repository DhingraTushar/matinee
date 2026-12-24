import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { uid } from '../lib/format.js'

export default function ManualAdd({ open, section, initialTitle, onClose, onAdded }) {
  return (
    <Sheet open={open} onClose={onClose} label="Add by hand">
      {open && <Form section={section} initialTitle={initialTitle} onAdded={onAdded} />}
    </Sheet>
  )
}

function Form({ section, initialTitle, onAdded }) {
  const { dispatch } = useStore()
  const sec = SECTIONS[section]
  const [f, setF] = useState({ title: initialTitle || '', creator: '', year: '', runtime: '', cover: '', shelf: 'want' })
  const set = (k) => (e) => setF((prev) => ({ ...prev, [k]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) return
    const cover = /^https?:\/\//i.test(f.cover.trim()) ? f.cover.trim() : ''
    const meta = {
      section,
      source: 'manual',
      sourceId: uid(),
      title,
      creator: f.creator.trim(),
      year: Number(f.year) || null,
      runtime: Number(f.runtime) || undefined,
      cover,
      genres: [],
    }
    dispatch({ type: 'shelve', meta, shelf: f.shelf })
    onAdded({ ...meta, id: `${section === 'films' ? 'film' : 'album'}:manual:${meta.sourceId}` })
  }

  return (
    <form className="manual" onSubmit={submit}>
      <h2 className="sheet-title">Add a {sec.noun} by hand</h2>
      <label className="field"><span className="label">Title</span><input required value={f.title} onChange={set('title')} /></label>
      <label className="field"><span className="label">{section === 'films' ? 'Director' : 'Artist'}</span><input value={f.creator} onChange={set('creator')} /></label>
      <div className="log-form-row">
        <label className="field"><span className="label">Year</span><input inputMode="numeric" pattern="\d{4}" placeholder="1999" value={f.year} onChange={set('year')} /></label>
        <label className="field"><span className="label">Length (min)</span><input inputMode="numeric" pattern="\d*" value={f.runtime} onChange={set('runtime')} /></label>
      </div>
      <label className="field"><span className="label">Cover image URL (optional)</span><input type="url" placeholder="https://…" value={f.cover} onChange={set('cover')} /></label>
      <div className="field">
        <span className="label">Shelf</span>
        <div className="shelf-picker" role="radiogroup">
          {sec.shelves.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={f.shelf === s.id} className={f.shelf === s.id ? 'active' : ''} onClick={() => setF((p) => ({ ...p, shelf: s.id }))}>{s.label}</button>
          ))}
        </div>
      </div>
      <button type="submit" className="btn btn-primary btn-big">Add to my {sec.nouns}</button>
    </form>
  )
}
