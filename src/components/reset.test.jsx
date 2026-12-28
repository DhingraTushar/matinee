// @vitest-environment jsdom
// Opens the app the way a reset email does, in a browser that has never seen
// the site, with a fake backend behind fetch.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', email: 'a@example.test' }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp })}.c2ln`

let root
let saved
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  saved = null
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  vi.stubEnv('VITE_SUPABASE_URL', 'http://backend.test')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'key')
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = String(input)
    const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
    if (url.includes('/auth/v1/user') && init.method === 'PUT') { saved = JSON.parse(init.body).password; return json(user) }
    if (url.includes('/auth/v1/user')) return json(user)
    if (url.includes('/profiles')) return json([{ id: user.id, username: 'alice' }])
    return json([])
  })
})
afterEach(async () => {
  await act(() => root.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function openApp(suffix) {
  history.replaceState(null, '', `/${suffix}`)
  const { AuthProvider } = await import('../lib/auth.jsx')
  const { ToastProvider } = await import('./Toast.jsx')
  const { AuthSheetProvider } = await import('./AuthSheet.jsx')
  const el = document.body.appendChild(document.createElement('div'))
  root = createRoot(el)
  await act(() => root.render(<AuthProvider><ToastProvider><AuthSheetProvider><p>home</p></AuthSheetProvider></ToastProvider></AuthProvider>))
  await wait(300)
}

it('asks for a new password and saves it', async () => {
  await openApp(`#access_token=${jwt}&refresh_token=r&expires_in=3600&expires_at=${exp}&token_type=bearer&type=recovery`)
  expect(document.querySelector('.sheet-title')?.textContent).toBe('Choose a new password')
  expect(location.href).not.toContain('access_token')

  const input = document.querySelector('input[type=password]')
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'new-password-1')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(() => { document.querySelector('form.auth').requestSubmit() })
  await wait(200)
  expect(saved).toBe('new-password-1')
  expect(document.querySelector('.sheet-title')).toBeNull()
})

it('says so when the link has expired', async () => {
  await openApp('#error=access_denied&error_code=otp_expired&error_description=x')
  expect(document.querySelector('.sheet-title')?.textContent).toBe('Reset your password')
  expect(document.querySelector('.form-error')?.textContent).toMatch(/expired/)
  expect(location.href).not.toContain('error')
})
