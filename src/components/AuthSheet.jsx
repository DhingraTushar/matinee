import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Sheet from './Sheet.jsx'
import { useAuth, USERNAME_RE } from '../lib/auth.jsx'
import { useToast } from './Toast.jsx'

const OpenAuthContext = createContext(() => {})

// One sheet for everything account-related. It opens itself when a signed-in
// user still needs a username, or arrives from a password-reset email.
export function AuthSheetProvider({ children }) {
  const auth = useAuth()
  const [mode, setMode] = useState(null) // signin | signup | reset | null

  // arrived from a dead email link: explain, and offer to send a new one
  useEffect(() => { if (auth.linkProblem) setMode('reset') }, [auth.linkProblem])

  const needsUsername = auth.enabled && auth.ready && auth.user && !auth.profile
  const open = mode || needsUsername || auth.recovering

  const openAuth = useCallback((m = 'signin') => setMode(m), [])
  useEffect(() => { if (auth.user && mode && mode !== 'reset') setMode(null) }, [auth.user, mode])

  let body = null
  if (auth.recovering) body = <NewPassword />
  else if (needsUsername) body = <PickUsername />
  else if (mode) body = <Credentials mode={mode} setMode={setMode} />

  return (
    <OpenAuthContext.Provider value={openAuth}>
      {children}
      <Sheet open={!!open} onClose={() => { if (!needsUsername && !auth.recovering) setMode(null) }} label="Account">
        {body}
      </Sheet>
    </OpenAuthContext.Provider>
  )
}

export function useOpenAuth() {
  return useContext(OpenAuthContext)
}

function Credentials({ mode, setMode }) {
  const { signIn, signUp, resetPassword, linkProblem } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(mode === 'reset' ? linkProblem : '')
  const [sent, setSent] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'signin') await signIn(email, password)
      else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Use at least 8 characters for the password.')
        const { needsConfirm } = await signUp(email, password)
        if (needsConfirm) setSent(`We sent a link to ${email.trim()}. Open it on this device to finish signing up.`)
      } else {
        await resetPassword(email)
        setSent(`If there’s an account for ${email.trim()}, a reset link is on its way.`)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="auth">
        <h2 className="sheet-title">Check your inbox</h2>
        <p>{sent}</p>
        <p className="muted small">Nothing after a few minutes? Look in spam, or try again.</p>
        <button type="button" className="btn" onClick={() => { setSent(''); setMode('signin') }}>Back to sign in</button>
      </div>
    )
  }

  const titles = { signin: 'Welcome back', signup: 'Make an account', reset: 'Reset your password' }
  return (
    <form className="auth" onSubmit={submit}>
      <h2 className="sheet-title">{titles[mode]}</h2>
      {mode === 'signup' && (
        <p className="muted small">An account keeps your library safe across devices and lets friends follow your shelves and reviews. Whatever’s already on this device comes with you.</p>
      )}
      <label className="field">
        <span className="label">Email</span>
        <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {mode !== 'reset' && (
        <label className="field">
          <span className="label">Password</span>
          <input
            type="password"
            required
            minLength={mode === 'signup' ? 8 : undefined}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary btn-big" disabled={busy}>
        {busy && <Loader2 size={18} className="spin" />}
        {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
      </button>
      <div className="auth-switch">
        {mode === 'signin' && (
          <>
            <button type="button" className="link-btn" onClick={() => setMode('signup')}>New here? Make an account</button>
            <button type="button" className="link-btn muted-link" onClick={() => setMode('reset')}>Forgot password</button>
          </>
        )}
        {mode !== 'signin' && <button type="button" className="link-btn" onClick={() => setMode('signin')}>I already have an account</button>}
      </div>
    </form>
  )
}

function PickUsername() {
  const { saveProfile, signOut, user } = useAuth()
  const toast = useToast()
  const suggested = (user?.email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20)
  const [username, setUsername] = useState(suggested.length >= 3 ? suggested : '')
  const [displayName, setDisplayName] = useState('')
  const [isPublic, setIsPublic] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = USERNAME_RE.test(username)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await saveProfile({ username, display_name: displayName.trim() || null, is_public: isPublic })
      toast(`You’re @${username}. Your library is syncing.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth" onSubmit={submit}>
      <h2 className="sheet-title">Pick a username</h2>
      <p className="muted small">It’s how friends find you, and it goes in your profile link.</p>
      <label className="field">
        <span className="label">Username</span>
        <div className="input-prefix">
          <span>@</span>
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            placeholder="nightowl_cinema"
          />
        </div>
        <span className="hint">{username && !valid ? '3–20 characters: lowercase letters, numbers, _' : ' '}</span>
      </label>
      <label className="field">
        <span className="label">Name to show (optional)</span>
        <input value={displayName} maxLength={50} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" />
      </label>
      <fieldset className="privacy-pick">
        <legend className="label">Who can see your shelves and reviews?</legend>
        <label className={`radio-card ${isPublic ? 'on' : ''}`}>
          <input type="radio" name="vis" checked={isPublic} onChange={() => setIsPublic(true)} />
          <span><b>Anyone with the link</b><span className="muted small">Friends can follow you and see your watchlist, diary and reviews.</span></span>
        </label>
        <label className={`radio-card ${!isPublic ? 'on' : ''}`}>
          <input type="radio" name="vis" checked={!isPublic} onChange={() => setIsPublic(false)} />
          <span><b>Just me</b><span className="muted small">Still syncs across your devices. You can change this any time.</span></span>
        </label>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary btn-big" disabled={busy || !valid}>
        {busy && <Loader2 size={18} className="spin" />} Continue
      </button>
      <button type="button" className="link-btn muted-link" onClick={signOut}>Sign out instead</button>
    </form>
  )
}

function NewPassword() {
  const { setNewPassword } = useAuth()
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      className="auth"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        try {
          if (password.length < 8) throw new Error('Use at least 8 characters.')
          await setNewPassword(password)
          toast('Password changed.')
        } catch (err) {
          setError(err.message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2 className="sheet-title">Choose a new password</h2>
      <label className="field">
        <span className="label">New password</span>
        <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary btn-big" disabled={busy}>Save password</button>
    </form>
  )
}
