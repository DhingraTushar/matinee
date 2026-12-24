import { useRef, useState } from 'react'
import { Download, Upload, Trash2 } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { toCSV } from '../lib/stats.js'
import { todayISO } from '../lib/format.js'
import { useToast } from './Toast.jsx'
import AccountCard from './AccountCard.jsx'
import { useAuth } from '../lib/auth.jsx'

const COUNTRIES = [
  ['us', 'United States'], ['gb', 'United Kingdom'], ['in', 'India'], ['ca', 'Canada'], ['au', 'Australia'],
  ['de', 'Germany'], ['fr', 'France'], ['jp', 'Japan'], ['br', 'Brazil'], ['mx', 'Mexico'], ['es', 'Spain'], ['it', 'Italy'],
]

function download(name, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function SettingsView({ section }) {
  const { state, dispatch } = useStore()
  const { profile } = useAuth()
  const syncOn = !!profile
  const toast = useToast()
  const fileInput = useRef(null)
  const [mode, setMode] = useState('merge')
  const [confirmWipe, setConfirmWipe] = useState(false)
  const total = Object.keys(state.items).length

  const onImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      if (!data || typeof data !== 'object' || !data.items) throw new Error('not a backup')
      dispatch({ type: 'import', data, mode })
      toast(mode === 'replace' ? 'Library replaced from backup' : 'Backup merged in')
    } catch {
      toast('That file doesn’t look like a Matinee backup')
    }
  }

  return (
    <div className="view settings">
      <header className="view-head">
        <h1 className="display-sm">Settings</h1>
      </header>

      <AccountCard section={section} />

      <section className="block card-block">
        <h2>Look</h2>
        <div className="seg seg-wide" role="radiogroup" aria-label="Theme">
          {[['system', 'Match device'], ['dark', 'Dark'], ['light', 'Light']].map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={state.settings.theme === v} className={state.settings.theme === v ? 'active' : ''} onClick={() => dispatch({ type: 'setting', key: 'theme', value: v })}>{l}</button>
          ))}
        </div>
      </section>

      <section className="block card-block">
        <h2>Record search region</h2>
        <p className="muted small">Album search uses the Apple Music catalogue, which differs a little by country.</p>
        <select value={state.settings.country} onChange={(e) => dispatch({ type: 'setting', key: 'country', value: e.target.value })} aria-label="Region">
          {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      </section>

      <section className="block card-block">
        <h2>Your data</h2>
        <p className="muted small">
          {syncOn
            ? 'Your library lives on this device and in your account. A backup file is still handy to keep somewhere safe.'
            : 'Without an account everything lives on this device, in this browser. To move it by hand, download a backup here and import it on the other device.'}
        </p>
        <div className="btn-stack">
          <button type="button" className="btn" onClick={() => download(`matinee-backup-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json')} disabled={!total}>
            <Download size={16} /> Download backup (.json)
          </button>
          <button type="button" className="btn" onClick={() => download(`matinee-films-${todayISO()}.csv`, toCSV(state, 'films'), 'text/csv')} disabled={!total}>
            <Download size={16} /> Films as CSV
          </button>
          <button type="button" className="btn" onClick={() => download(`matinee-records-${todayISO()}.csv`, toCSV(state, 'records'), 'text/csv')} disabled={!total}>
            <Download size={16} /> Records as CSV
          </button>
        </div>
        <div className="import-row">
          <div className="seg" role="radiogroup" aria-label="Import mode">
            <button type="button" role="radio" aria-checked={mode === 'merge'} className={mode === 'merge' ? 'active' : ''} onClick={() => setMode('merge')}>Merge</button>
            <button type="button" role="radio" aria-checked={mode === 'replace'} className={mode === 'replace' ? 'active' : ''} onClick={() => setMode('replace')}>Replace</button>
          </div>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}><Upload size={16} /> Import backup</button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={onImport} />
        </div>
      </section>

      <section className="block card-block danger-zone">
        <h2>Start over</h2>
        <p className="muted small">Deletes all {total} items, diary entries and goals from {syncOn ? 'this device and your account' : 'this device'}. Download a backup first if there’s any chance you’ll miss it.</p>
        <button
          type="button"
          className={`btn danger ${confirmWipe ? 'armed' : ''}`}
          disabled={!total}
          onClick={() => {
            if (!confirmWipe) { setConfirmWipe(true); setTimeout(() => setConfirmWipe(false), 4000); return }
            dispatch({ type: 'wipe' })
            setConfirmWipe(false)
            toast('Everything’s gone. Clean slate.')
          }}
        >
          <Trash2 size={16} /> {confirmWipe ? 'Tap again to really delete' : 'Delete everything'}
        </button>
      </section>

      <section className="block about">
        <h2>About</h2>
        <p>
          I built Matinee because I wanted something like a reading tracker for the films and albums I actually spend my evenings on. Something quick to log into the second the credits roll or the needle lifts, and nice to scroll back through at the end of the year.
        </p>
        <p className="muted small">
          Film data and posters come from Wikipedia &amp; Wikidata. Album data and artwork from the Apple Music catalogue. Not affiliated with either.
          Install it from your browser’s menu (“Add to Home Screen” / “Install app”) and it works offline.
        </p>
      </section>
    </div>
  )
}
