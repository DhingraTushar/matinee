import { createClient } from '@supabase/supabase-js'
import { readAuthLink } from './authlink.js'

// Both values are public by design (the anon/publishable key only gets what
// row level security allows). Without them the app runs local-only, which
// is also how forks work until they point it at their own project.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const cloudEnabled = Boolean(url && key)

export const authLink = cloudEnabled ? readAuthLink(window.location.href) : { recovery: false, problem: '' }
// a dead link has nothing in it worth keeping, and would stop the client
// from picking up an existing session
if (authLink.problem) history.replaceState(null, '', window.location.pathname)

export const supabase = cloudEnabled
  ? createClient(url, key, {
      auth: {
        // Not PKCE: that ties an email link to the browser that asked for it,
        // and people open mail on their phone or in another browser.
        flowType: 'implicit',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'matinee:auth',
      },
      global: {
        // supabase-js never gives up on its own; on a dead connection that
        // means a spinner forever. 15s, then a proper error.
        fetch: (input, init = {}) => fetch(input, {
          ...init,
          signal: init.signal ?? (AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined),
        }),
      },
    })
  : null

// Where email links (confirm address, reset password) should land.
export function appUrl() {
  return `${window.location.origin}${window.location.pathname}`
}
