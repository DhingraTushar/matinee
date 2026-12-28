import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { appUrl, authLink, cloudEnabled, supabase } from './supabase.js'

const AuthContext = createContext({ enabled: false, user: null, profile: null, ready: true })

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/

function friendly(err) {
  const m = err?.message || String(err)
  if (/invalid login credentials/i.test(m)) return 'That email and password don’t match.'
  if (/email not confirmed/i.test(m)) return 'Check your inbox. You need to confirm your email first.'
  if (/already registered|already been registered/i.test(m)) return 'There’s already an account with that email. Try signing in.'
  if (/password should be at least/i.test(m)) return 'Use at least 8 characters for the password.'
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.'
  if (/duplicate key.*username|profiles_username_key/i.test(m)) return 'That username is taken.'
  if (/failed to fetch|network/i.test(m)) return 'Can’t reach the server. Are you offline?'
  return m
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [ready, setReady] = useState(!cloudEnabled)
  const [recovering, setRecovering] = useState(false)
  const [linkProblem, setLinkProblem] = useState(authLink.problem)

  const loadProfile = useCallback(async (userId) => {
    if (!userId) { setProfile(null); return null }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) throw error
    setProfile(data)
    return data
  }, [])

  useEffect(() => {
    if (!cloudEnabled) return
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      if (authLink.recovery) {
        authLink.recovery = false // once per page load
        if (data.session) setRecovering(true)
        else setLinkProblem('That link didn’t work. Send yourself a new one.')
      }
      try { await loadProfile(data.session?.user?.id) } catch { /* offline: keep going */ }
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') loadProfile(s?.user?.id).catch(() => {})
    })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [loadProfile])

  const signIn = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw new Error(friendly(error))
  }, [])

  const signUp = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: appUrl() } })
    if (error) throw new Error(friendly(error))
    // no session back = the project wants the email confirmed first
    return { needsConfirm: !data.session }
  }, [])

  const resetPassword = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() })
    if (error) throw new Error(friendly(error))
  }, [])

  const setNewPassword = useCallback(async (password) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new Error(friendly(error))
    setRecovering(false)
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  // create or update your own profile row
  const saveProfile = useCallback(async (fields) => {
    const userId = session?.user?.id
    if (!userId) throw new Error('Not signed in')
    const row = { id: userId, ...fields }
    if (row.username !== undefined) {
      row.username = row.username.trim().toLowerCase()
      if (!USERNAME_RE.test(row.username)) throw new Error('Usernames are 3–20 characters: lowercase letters, numbers and _.')
    }
    const { data, error } = await supabase.from('profiles').upsert(row).select().single()
    if (error) throw new Error(friendly(error))
    setProfile(data)
    return data
  }, [session])

  // Deletes the login and, by cascade, profile, library and follows.
  const deleteAccount = useCallback(async () => {
    if (!session?.user?.id) return
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      if (error.code === 'PGRST202') throw new Error('Account deletion isn’t set up on the server yet. Nothing was deleted.')
      throw new Error(friendly(error))
    }
    // the session points at a user that no longer exists; just drop it locally
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    setSession(null)
    setProfile(null)
  }, [session])

  const value = useMemo(() => ({
    enabled: cloudEnabled,
    ready,
    user: session?.user ?? null,
    profile,
    recovering,
    linkProblem,
    signIn, signUp, signOut, resetPassword, setNewPassword, saveProfile, deleteAccount,
    reloadProfile: () => loadProfile(session?.user?.id),
  }), [ready, session, profile, recovering, linkProblem, signIn, signUp, signOut, resetPassword, setNewPassword, saveProfile, deleteAccount, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
