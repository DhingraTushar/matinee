import { useEffect, useState } from 'react'
import qrcode from 'qrcode-generator'
import { Cloud, CloudOff, ExternalLink, QrCode, RefreshCw } from 'lucide-react'
import { useSync } from '../lib/sync.jsx'
import { gistUrl, NEW_TOKEN_URL } from '../lib/gist.js'
import { useToast } from './Toast.jsx'

export function timeAgo(ts, now = Date.now()) {
  if (!ts) return 'never'
  const s = Math.round((now - ts) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// re-render every so often so "2 min ago" stays honest
function useNow(every = 20_000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}

export default function SyncCard() {
  const { config, status, syncNow, connect, disconnect } = useSync()
  const toast = useToast()
  const now = useNow()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)

  const onConnect = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { created } = await connect(token)
      setToken('')
      toast(created ? 'Sync is on. This device’s library is now in the cloud.' : 'Sync is on. Merging with your other devices…')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!config) {
    return (
      <section className="block card-block sync">
        <h2><Cloud size={20} className="h2-icon" /> Sync across devices</h2>
        <p className="muted small">
          Keep your phone, tablet and laptop on the same library. It’s stored in a private Gist on your own GitHub account,
          so there’s no new account to make and nobody else’s server involved.
        </p>
        <ol className="steps">
          <li>
            <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">Create a GitHub token <ExternalLink size={13} /></a>{' '}
            <span className="muted">The link ticks only the <b>gist</b> box. Pick an expiry, then <i>Generate token</i>.</span>
          </li>
          <li>Paste it below and connect.</li>
          <li><span className="muted">On your other devices, open Settings and paste the same token (or scan the code this device shows once it’s connected).</span></li>
        </ol>
        <form className="sync-form" onSubmit={onConnect}>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="ghp_…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck="false"
            aria-label="GitHub token"
          />
          <button type="submit" className="btn btn-primary" disabled={busy || !token.trim()}>
            {busy ? <RefreshCw size={16} className="spin" /> : <Cloud size={16} />} {busy ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        {error && <p className="sync-error" role="alert">{error}</p>}
        <p className="muted small">Anything already on this device gets merged with what’s in the cloud. Nothing is overwritten.</p>
      </section>
    )
  }

  const syncing = status.phase === 'syncing'
  return (
    <section className="block card-block sync">
      <h2><Cloud size={20} className="h2-icon" /> Sync across devices</h2>
      <div className={`sync-status ${status.phase}`}>
        <span className="sync-dot" aria-hidden="true" />
        <div>
          <p>
            {status.phase === 'error' ? 'Sync problem' : syncing ? 'Syncing…' : 'Synced'}
            <span className="muted"> · @{config.login} · last synced {timeAgo(config.lastSync, now)}</span>
          </p>
          {status.error && <p className="sync-error">{status.error}</p>}
        </div>
      </div>
      {status.kind === 'auth' && (
        <p className="muted small">The token stopped working. Turn sync off below, <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">make a new token</a>, and connect again with it. Your library on this device is safe.</p>
      )}
      <div className="btn-stack">
        <button type="button" className="btn" onClick={syncNow} disabled={syncing}>
          <RefreshCw size={16} className={syncing ? 'spin' : ''} /> Sync now
        </button>
        <button type="button" className="btn" onClick={() => setShowCode((v) => !v)} aria-expanded={showCode}>
          <QrCode size={16} /> {showCode ? 'Hide setup code' : 'Set up another device'}
        </button>
        <a className="btn btn-ghost" href={gistUrl(config.login, config.gistId)} target="_blank" rel="noreferrer">
          View on GitHub <ExternalLink size={14} />
        </a>
      </div>
      {showCode && <SetupCode token={config.token} />}
      <div className="sync-off">
        <button
          type="button"
          className={`btn btn-ghost btn-small ${confirmOff ? 'danger' : ''}`}
          onClick={() => {
            if (!confirmOff) { setConfirmOff(true); setTimeout(() => setConfirmOff(false), 4000); return }
            disconnect()
            setConfirmOff(false)
            toast('Sync is off on this device. Your library stays here.')
          }}
        >
          <CloudOff size={15} /> {confirmOff ? 'Tap again to turn sync off here' : 'Turn off sync on this device'}
        </button>
      </div>
    </section>
  )
}

function SetupCode({ token }) {
  const [copied, setCopied] = useState(false)
  const qr = qrcode(0, 'M')
  qr.addData(token)
  qr.make()
  const n = qr.getModuleCount()
  const cells = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) cells.push(`M${c} ${r}h1v1h-1z`)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked; the QR still works */ }
  }

  return (
    <div className="setup-code">
      <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width="180" height="180" role="img" aria-label="QR code containing your sync token" shapeRendering="crispEdges">
        <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
        <path d={cells.join('')} fill="#000" />
      </svg>
      <div className="setup-code-text">
        <p>Scan this with the other device’s camera, copy the text it shows, then paste it into Matinee’s Settings there.</p>
        <button type="button" className="btn btn-small" onClick={copy}>{copied ? 'Copied' : 'Copy token instead'}</button>
        <p className="muted small">This code is your token. Treat it like a password and don’t post a screenshot of it anywhere.</p>
      </div>
    </div>
  )
}
