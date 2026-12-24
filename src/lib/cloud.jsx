import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './store.jsx'
import { useAuth } from './auth.jsx'
import { supabase } from './supabase.js'
import { fingerprint, mergeLibraries } from './merge.js'
import { normalize } from './reducer.js'
import { dirtyRows, markPushed, rowsToRemote, serverFingerprints } from './cloudsync.js'

const PUSH_DELAY = 1500
const POLL_EVERY = 60_000
const PAGE = 1000
const BATCH = 200

const metaKey = (uid) => `matinee:cloud:${uid}`
function loadMeta(uid) {
  try { return JSON.parse(localStorage.getItem(metaKey(uid))) || { cursor: null, fps: {} } } catch { return { cursor: null, fps: {} } }
}
function saveMeta(uid, meta) {
  try { localStorage.setItem(metaKey(uid), JSON.stringify(meta)) } catch { /* storage full or private mode */ }
}

const CloudContext = createContext({ phase: 'off' })

// Keeps the local library and the signed-in account in step.
export function CloudProvider({ children }) {
  const { state, dispatch } = useStore()
  const { user, profile } = useAuth()
  const uid = profile ? user?.id : null // no syncing until a username exists
  const [status, setStatus] = useState({ phase: 'off', error: null, lastSync: null })

  const stateRef = useRef(state)
  stateRef.current = state
  const running = useRef(false)
  const again = useRef(false)
  const lastAttempt = useRef(0)
  const meta = useRef(null)
  const syncedFp = useRef(null) // fingerprint of the library as of the last sync

  const syncNow = useCallback(async () => {
    if (!uid) return
    if (running.current) { again.current = true; return }
    running.current = true
    lastAttempt.current = Date.now()
    setStatus((s) => ({ ...s, phase: 'syncing' }))
    try {
      if (!meta.current) meta.current = loadMeta(uid)
      const m = meta.current

      // 1. pull everything that changed on the server since last time
      //    (a few seconds of overlap covers rows committed slightly out of order)
      const since = m.cursor ? new Date(new Date(m.cursor).getTime() - 5000).toISOString() : '1970-01-01T00:00:00Z'
      const rows = []
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from('library')
          .select('item_id, section, shelf, data, deleted, client_updated_at, updated_at')
          .eq('user_id', uid)
          .gt('updated_at', since)
          .order('updated_at', { ascending: true })
          .range(from, from + PAGE - 1)
        if (error) throw error
        rows.push(...data)
        if (data.length < PAGE) break
      }
      const { data: prof, error: profErr } = await supabase.from('profiles').select('goals, goals_updated_at').eq('id', uid).single()
      if (profErr) throw profErr

      const remote = rowsToRemote(rows)
      if (prof.goals_updated_at > (stateRef.current.goalsUpdatedAt || 0)) {
        remote.goals = prof.goals
        remote.goalsUpdatedAt = prof.goals_updated_at
      }
      let fps = serverFingerprints(rows, m.fps)
      const remoteState = normalize(remote)
      const local = stateRef.current
      const merged = mergeLibraries(local, remoteState)
      const mergedFp = fingerprint(merged)
      // only touch local state if the server actually had something new
      if (mergedFp !== fingerprint(local)) dispatch({ type: 'sync', remote })

      // 2. push whatever the server is missing
      const dirty = dirtyRows(merged, fps)
      for (let i = 0; i < dirty.length; i += BATCH) {
        const batch = dirty.slice(i, i + BATCH)
        const { error } = await supabase.rpc('push_items', { items: batch })
        if (error) throw error
        fps = markPushed(batch, fps)
      }
      if ((merged.goalsUpdatedAt || 0) > (prof.goals_updated_at || 0)) {
        const { error } = await supabase.from('profiles').update({ goals: merged.goals, goals_updated_at: merged.goalsUpdatedAt }).eq('id', uid)
        if (error) throw error
      }

      const cursor = rows.length ? rows[rows.length - 1].updated_at : m.cursor
      meta.current = { cursor, fps }
      saveMeta(uid, meta.current)
      syncedFp.current = mergedFp
      setStatus({ phase: 'idle', error: null, lastSync: Date.now() })
    } catch (err) {
      const offline = !navigator.onLine || /fetch|network|abort|timeout/i.test(err?.message || '') || err?.name === 'TimeoutError'
      setStatus((s) => ({ ...s, phase: 'error', error: offline ? 'Offline. Changes will sync when you’re back.' : (err?.message || 'Sync failed') }))
    } finally {
      running.current = false
      if (again.current) { again.current = false; setTimeout(syncNow, 300) }
    }
  }, [uid, dispatch])

  // sign-in / sign-out
  useEffect(() => {
    meta.current = null
    syncedFp.current = null
    if (!uid) { setStatus({ phase: 'off', error: null, lastSync: null }); return }
    syncNow()
    const onWake = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAttempt.current < 5000) return
      syncNow()
    }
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
  }, [uid, syncNow])

  // local edits -> push shortly after
  useEffect(() => {
    if (!uid) return
    const t = setTimeout(() => {
      if (fingerprint(stateRef.current) !== syncedFp.current) syncNow()
    }, PUSH_DELAY)
    return () => clearTimeout(t)
  }, [state, uid, syncNow])

  const value = useMemo(() => ({ ...status, syncNow }), [status, syncNow])
  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>
}

export function useCloud() {
  return useContext(CloudContext)
}

export function forgetCloudMeta(uid) {
  try { localStorage.removeItem(metaKey(uid)) } catch { /* ignore */ }
}
