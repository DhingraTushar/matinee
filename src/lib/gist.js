// Cloud sync storage: one secret GitHub Gist holding the library as JSON.
// No server of my own, nothing to sign up for beyond GitHub, and the gist's
// revision history doubles as a free backup trail.

const API = 'https://api.github.com'
export const FILE = 'matinee-library.json'
const DESCRIPTION = 'Matinee library: synced by the app, best not edited by hand'

export class SyncError extends Error {
  constructor(message, kind) {
    super(message)
    this.kind = kind // 'auth' | 'missing' | 'network' | 'other'
  }
}

async function gh(token, path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${API}${path}`, {
      method,
      // GitHub sends max-age=60 on GETs; a stale read would undo a fresh edit
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new SyncError('Can’t reach GitHub. Are you offline?', 'network')
  }
  if (res.status === 401) throw new SyncError('GitHub didn’t accept that token. It may have expired or been revoked.', 'auth')
  if (res.status === 403 || res.status === 404) {
    // 404 is also what GitHub returns for a token without the gist scope
    const text = await res.text().catch(() => '')
    if (/rate limit/i.test(text)) throw new SyncError('GitHub rate limit hit. Sync will retry in a bit.', 'network')
    throw new SyncError(res.status === 404 ? 'Not found' : 'This token isn’t allowed to use gists.', res.status === 404 ? 'missing' : 'auth')
  }
  if (!res.ok) throw new SyncError(`GitHub returned ${res.status}`, 'other')
  return res.status === 204 ? null : res.json()
}

export async function whoAmI(token) {
  const u = await gh(token, '/user')
  return u.login
}

// Find this user's Matinee gist, or make one seeded with `payload`.
export async function findOrCreateGist(token, payload) {
  for (let page = 1; page <= 10; page++) {
    let list
    try {
      list = await gh(token, `/gists?per_page=100&page=${page}`)
    } catch (err) {
      if (err.kind === 'missing') throw new SyncError('This token can’t see your gists. Make sure the “gist” permission is ticked.', 'auth')
      throw err
    }
    const hit = list.find((g) => g.files && g.files[FILE])
    if (hit) return { id: hit.id, created: false }
    if (list.length < 100) break
  }
  const g = await gh(token, '/gists', {
    method: 'POST',
    body: { description: DESCRIPTION, public: false, files: { [FILE]: { content: JSON.stringify(payload) } } },
  })
  return { id: g.id, created: true }
}

export async function readGist(token, id) {
  const g = await gh(token, `/gists/${id}`)
  const file = g.files?.[FILE]
  if (!file) throw new SyncError('Not found', 'missing')
  let text = file.content
  // the API inlines up to ~1 MB; past that we have to fetch the raw file
  if (file.truncated) {
    const res = await fetch(file.raw_url, { cache: 'no-store' }).catch(() => null)
    if (!res?.ok) throw new SyncError('Couldn’t download the synced library.', 'network')
    text = await res.text()
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new SyncError('The synced file is damaged. Was it edited by hand?', 'other')
  }
}

export async function writeGist(token, id, payload) {
  await gh(token, `/gists/${id}`, { method: 'PATCH', body: { files: { [FILE]: { content: JSON.stringify(payload) } } } })
}

export function gistUrl(login, id) {
  return `https://gist.github.com/${login}/${id}`
}

// Link that opens GitHub's "new token" page with only the gist box ticked.
export const NEW_TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Matinee%20sync'
