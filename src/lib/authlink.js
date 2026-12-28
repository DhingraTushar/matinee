// What did an email link bring us? Read once, before the Supabase client
// starts, because it (and our router) will tidy the address bar.
export function readAuthLink(href) {
  const url = new URL(href)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const get = (k) => hash.get(k) ?? url.searchParams.get(k)

  if (get('error') || get('error_code')) {
    const stale = get('error_code') === 'otp_expired'
    return { recovery: false, problem: stale
      ? 'That link has expired or was already used. Send yourself a new one.'
      : 'That link didn’t work. Send yourself a new one.' }
  }
  // links sent before we dropped PKCE only worked in the browser that asked
  if (url.searchParams.has('code')) {
    return { recovery: false, problem: 'That link is out of date. Send yourself a new one.' }
  }
  return { recovery: hash.get('type') === 'recovery' && hash.has('access_token'), problem: '' }
}
