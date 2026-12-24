import { createContext, useContext, useEffect, useReducer, useRef } from 'react'
import { initialState, normalize, reducer, STORAGE_KEY } from './reducer.js'

const StoreContext = createContext(null)

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? normalize(JSON.parse(raw)) : initialState
  } catch {
    return initialState
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const skipNextSave = useRef(false)

  // save, lightly debounced so typing a review doesn't hammer localStorage
  useEffect(() => {
    if (skipNextSave.current) { skipNextSave.current = false; return }
    const t = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch (err) {
        console.warn('Could not save library', err)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [state])

  // keep two open tabs in sync
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      try {
        skipNextSave.current = true
        dispatch({ type: 'hydrate', state: JSON.parse(e.newValue) })
      } catch { /* ignore a half-written value */ }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // ask the browser not to evict our data (Safari is aggressive about this)
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}
