import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './store.jsx'
import { fingerprint, mergeLibraries, syncPayload } from './merge.js'
import { normalize } from './reducer.js'
import { findOrCreateGist, readGist, SyncError, whoAmI, writeGist } from './gist.js'

// Kept apart from the library on purpose: it never ends up in a backup file.
const CONFIG_KEY = 'matinee:sync'
const PUSH_DELAY = 2000
const POLL_EVERY = 60_000

function loadConfig() {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null')
    return c?.token && c?.gistId ? c : null
  } catch {
    return null
  }
}

function saveConfig(c) {
  try {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c))
    else localStorage.removeItem(CONFIG_KEY)
  } catch { /* private mode: sync just won't survive a reload */ }
}

const SyncContext = createContext(null)

export function SyncProvider({ children }) {
  const { state, dispatch } = useStore()
  const [config, setConfig] = useState(loadConfig)
  const [status, setStatus] = useState({ phase: config ? 'idle' : 'off', error: null, kind: null })

  const stateRef = useRef(state)
  stateRef.current = state
  const configRef = useRef(config)
  configRef.current = config
  const running = useRef(false)
  const again = useRef(false)
  // fingerprint of the library as of the last successful sync
  const syncedFp = useRef(null)
  const lastAttempt = useRef(0)
  const authBroken = useRef(false)

  const updateConfig = useCallback((c) => {
    saveConfig(c)
    configRef.current = c
    setConfig(c)
  }, [])

  const syncNow = useCallback(async () => {
    const cfg = configRef.current
    if (!cfg) return
    if (running.current) { again.current = true; return }
    running.current = true
    lastAttempt.current = Date.now()
    setStatus((s) => ({ ...s, phase: 'syncing' }))
    try {
      let remote
      try {
        remote = normalize(await readGist(cfg.token, cfg.gistId))
      } catch (err) {
        if (err.kind !== 'missing') throw err
        // the gist was deleted on GitHub: start a fresh one from this device
        const { id } = await findOrCreateGist(cfg.token, syncPayload(stateRef.current))
        updateConfig({ ...cfg, gistId: id })
        remote = normalize(await readGist(cfg.token, id))
      }
      const local = stateRef.current
      const merged = mergeLibraries(local, remote)
      const mergedFp = fingerprint(merged)
      if (mergedFp !== fingerprint(local)) dispatch({ type: 'sync', remote })
      if (mergedFp !== fingerprint(remote)) {
        await writeGist(configRef.current.token, configRef.current.gistId, { app: 'matinee', version: 1, savedAt: new Date().toISOString(), ...syncPayload(merged) })
      }
      syncedFp.current = mergedFp
      const now = Date.now()
      updateConfig({ ...configRef.current, lastSync: now })
      authBroken.current = false
      setStatus({ phase: 'idle', error: null, kind: null })
    } catch (err) {
      const e = err instanceof SyncError ? err : new SyncError(err.message || 'Sync failed', 'other')
      setStatus({ phase: 'error', error: e.message, kind: e.kind })
      if (e.kind === 'auth') { again.current = false; authBroken.current = true }
    } finally {
      running.current = false
      if (again.current && configRef.current) {
        again.current = false
        setTimeout(syncNow, 300)
      }
    }
  }, [dispatch, updateConfig])

  // local edits -> push shortly after you stop typing/tapping
  useEffect(() => {
    if (!config || status.kind === 'auth') return
    const t = setTimeout(() => {
      if (fingerprint(stateRef.current) !== syncedFp.current) syncNow()
    }, PUSH_DELAY)
    return () => clearTimeout(t)
  }, [state, config, status.kind, syncNow])

  // pick up the other device's changes: on open, on coming back to the app,
  // when the connection returns, and every minute while it's on screen
  useEffect(() => {
    if (!config) return
    const visible = () => document.visibilityState === 'visible'
    // focus + visibilitychange usually fire together; one read is enough.
    // And don't keep knocking with a token GitHub has already refused.
    const onWake = () => {
      if (!visible() || authBroken.current || Date.now() - lastAttempt.current < 5000) return
      syncNow()
    }
    syncNow()
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)
    window.addEventListener('focus', onWake)
    const poll = setInterval(onWake, POLL_EVERY)
    return () => {
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('online', onWake)
      window.removeEventListener('focus', onWake)
      clearInterval(poll)
    }
    // re-arm only when sync is switched on/off, not on every lastSync update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!config, syncNow])

  const connect = useCallback(async (rawToken) => {
    const token = rawToken.trim()
    if (!token) throw new SyncError('Paste a token first.', 'auth')
    const login = await whoAmI(token)
    const { id, created } = await findOrCreateGist(token, syncPayload(stateRef.current))
    syncedFp.current = null
    authBroken.current = false
    updateConfig({ token, gistId: id, login, lastSync: null })
    setStatus({ phase: 'idle', error: null, kind: null })
    return { created }
  }, [updateConfig])

  const disconnect = useCallback(() => {
    updateConfig(null)
    syncedFp.current = null
    setStatus({ phase: 'off', error: null, kind: null })
  }, [updateConfig])

  const value = useMemo(() => ({ config, status, syncNow, connect, disconnect }), [config, status, syncNow, connect, disconnect])
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export function useSync() {
  return useContext(SyncContext)
}
