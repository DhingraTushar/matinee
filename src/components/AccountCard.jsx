import { useState } from 'react'
import { Cloud, CloudOff, ExternalLink, Loader2, LogOut, RefreshCw, Share2, Trash2, UserRound } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { useCloud, forgetCloudMeta } from '../lib/cloud.jsx'
import { useStore } from '../lib/store.jsx'
import { navigate } from '../lib/router.js'
import { profileLink, shareLink } from '../lib/social.js'
import { useOpenAuth } from './AuthSheet.jsx'
import { useToast } from './Toast.jsx'

export function timeAgo(ts, now = Date.now()) {
  if (!ts) return 'not yet'
  const s = Math.round((now - ts) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export default function AccountCard({ section }) {
  const auth = useAuth()
  const cloud = useCloud()
  const { dispatch } = useStore()
  const openAuth = useOpenAuth()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)

  if (!auth.enabled) return null

  if (!auth.user) {
    return (
      <section className="block card-block account">
        <h2><UserRound size={20} className="h2-icon" /> Account</h2>
        <p className="muted small">
          Optional. With an account your library follows you to every device, and friends can follow your watchlist, diary and reviews.
          Whatever’s on this device now gets carried over.
        </p>
        <div className="btn-stack">
          <button type="button" className="btn btn-primary" onClick={() => openAuth('signup')}>Create account</button>
          <button type="button" className="btn" onClick={() => openAuth('signin')}>Sign in</button>
        </div>
      </section>
    )
  }

  const p = auth.profile
  if (!p) return null

  const arm = (what, run) => {
    if (confirm !== what) { setConfirm(what); setTimeout(() => setConfirm(''), 4000); return }
    setConfirm('')
    run()
  }

  const signOut = async () => {
    const uid = auth.user.id
    await auth.signOut()
    forgetCloudMeta(uid)
    dispatch({ type: 'reset' })
    toast('Signed out. Your library is safe in your account.')
  }

  const share = async () => {
    const r = await shareLink({ title: `@${p.username} on Matinee`, text: 'My films and records on Matinee', url: profileLink(p.username, section) })
    if (r === 'copied') toast('Profile link copied')
    if (r === 'failed') toast('Couldn’t share. Copy the link from your profile page.')
  }

  return (
    <section className="block card-block account">
      <h2><UserRound size={20} className="h2-icon" /> Account</h2>
      <div className="account-head">
        <div className="avatar" aria-hidden="true">{(p.display_name || p.username)[0].toUpperCase()}</div>
        <div className="account-names">
          <strong>{p.display_name || `@${p.username}`}</strong>
          <span className="muted small">@{p.username} · {auth.user.email}</span>
        </div>
      </div>

      <div className={`sync-status ${cloud.phase}`}>
        <span className="sync-dot" aria-hidden="true" />
        <p>
          {cloud.phase === 'error' ? 'Not synced' : cloud.phase === 'syncing' ? 'Syncing…' : 'Synced'}
          <span className="muted"> · {cloud.error || `last synced ${timeAgo(cloud.lastSync)}`}</span>
        </p>
        <button type="button" className="icon-btn subtle" onClick={cloud.syncNow} aria-label="Sync now" disabled={cloud.phase === 'syncing'}>
          <RefreshCw size={16} className={cloud.phase === 'syncing' ? 'spin' : ''} />
        </button>
      </div>

      <p className="muted small privacy-line">
        {p.is_public
          ? <><Cloud size={14} /> Your profile is <b>public</b>: anyone with the link can see your shelves, diary and reviews.</>
          : <><CloudOff size={14} /> Your profile is <b>private</b>: only you can see it.</>}
      </p>

      <div className="btn-stack">
        <button type="button" className="btn" onClick={() => navigate({ view: 'profile', username: p.username, section })}>
          <ExternalLink size={16} /> View my profile
        </button>
        {p.is_public && <button type="button" className="btn" onClick={share}><Share2 size={16} /> Share profile</button>}
        <button type="button" className="btn btn-ghost" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>{editing ? 'Close' : 'Edit profile'}</button>
      </div>

      {editing && <ProfileForm profile={p} onDone={() => setEditing(false)} />}
      {deleting && <DeleteAccount profile={p} onCancel={() => setDeleting(false)} />}

      <div className="sync-off">
        <button type="button" className={`btn btn-ghost btn-small ${confirm === 'out' ? 'danger' : ''}`} onClick={() => arm('out', signOut)}>
          <LogOut size={15} /> {confirm === 'out' ? 'Tap again: this device’s copy is removed' : 'Sign out'}
        </button>
        <button type="button" className="btn btn-ghost btn-small danger" onClick={() => setDeleting(true)} disabled={deleting}>
          <Trash2 size={15} /> Delete my account
        </button>
      </div>
    </section>
  )
}

function ProfileForm({ profile, onDone }) {
  const { saveProfile } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ display_name: profile.display_name || '', bio: profile.bio || '', is_public: profile.is_public, username: profile.username })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      className="profile-form"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        try {
          await saveProfile({ username: f.username, display_name: f.display_name.trim() || null, bio: f.bio.trim() || null, is_public: f.is_public })
          toast('Profile saved')
          onDone()
        } catch (err) {
          setError(err.message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <label className="field">
        <span className="label">Username</span>
        <div className="input-prefix"><span>@</span><input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) })} autoCapitalize="off" /></div>
      </label>
      <label className="field"><span className="label">Name to show</span><input maxLength={50} value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></label>
      <label className="field"><span className="label">Bio</span><textarea rows={2} maxLength={300} value={f.bio} placeholder="Three films you’d take to a desert island…" onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={f.is_public} onChange={(e) => setF({ ...f, is_public: e.target.checked })} /> Public profile (anyone with the link)</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row-gap"><button type="submit" className="btn btn-primary" disabled={busy}>Save</button></div>
    </form>
  )
}

// Irreversible, so: say exactly what goes, and make them type their username.
function DeleteAccount({ profile, onCancel }) {
  const { deleteAccount, user } = useAuth()
  const toast = useToast()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = typed.trim().toLowerCase().replace(/^@/, '') === profile.username

  const submit = async (e) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    setError('')
    const uid = user.id
    try {
      await deleteAccount()
      forgetCloudMeta(uid)
      toast('Your account is deleted. Your library is still on this device.')
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="delete-account" onSubmit={submit}>
      <h3>Delete your account?</h3>
      <ul>
        <li>Your login, profile and username (@{profile.username}) are deleted.</li>
        <li>Your synced library, diary and reviews are removed from the server, and your profile link stops working.</li>
        <li>Everyone you follow, and everyone following you, is unlinked.</li>
        <li>The copy on <b>this device</b> stays, so you can keep using Matinee without an account. (Settings → Start over clears it.)</li>
      </ul>
      <p className="muted small">This can’t be undone. Want a copy first? Use “Download backup” below.</p>
      <label className="field">
        <span className="label">Type your username to confirm</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={profile.username} autoCapitalize="off" autoCorrect="off" spellCheck="false" />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row-gap">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn danger armed" disabled={!ok || busy}>
          {busy ? <Loader2 size={16} className="spin" /> : <Trash2 size={16} />} Delete my account forever
        </button>
      </div>
    </form>
  )
}
