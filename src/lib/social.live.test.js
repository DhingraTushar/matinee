// End-to-end check against a real Supabase project. Skipped unless LIVE=1:
//
//   LIVE=1 SB_URL=https://xxx.supabase.co SB_KEY=sb_publishable_... npx vitest run src/lib/social.live.test.js
//
// It signs up two throwaway accounts, runs the same queries and sync steps
// the app does, checks the privacy rules from three sides (owner, another
// user, signed out), then deletes both accounts with the
// app's own "Delete my account" call, so nothing is left behind.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { initialState, itemId, normalize, reducer } from './reducer.js'
import { mergeLibraries } from './merge.js'
import { dirtyRows, markPushed, rowsToRemote, serverFingerprints } from './cloudsync.js'

const LIVE = process.env.LIVE === '1'
const URL_ = process.env.SB_URL
const KEY = process.env.SB_KEY

// social.js talks to "the" client; point it at whichever user we're acting as
const current = { client: null }
vi.mock('./supabase.js', () => ({
  get supabase() { return current.client },
  cloudEnabled: true,
  appUrl: () => 'http://localhost/',
}))
const social = await import('./social.js')

const tag = Math.random().toString(36).slice(2, 8)
const newClient = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const film = (n, extra = {}) => ({ section: 'films', source: 'wd', sourceId: `Q${n}`, title: `E2E Film ${n}`, year: 1990 + n, ...extra })
const album = { section: 'records', source: 'it', sourceId: '42', title: 'E2E Album', creator: 'Test Band' }

// the pull → merge → push loop from CloudProvider, against the real table
async function syncDevice(client, uid, dev) {
  const { data: rows, error } = await client
    .from('library')
    .select('item_id, section, shelf, data, deleted, client_updated_at, updated_at')
    .eq('user_id', uid)
    .gt('updated_at', dev.cursor)
    .order('updated_at', { ascending: true })
  if (error) throw error
  const remote = rowsToRemote(rows)
  dev.fps = serverFingerprints(rows, dev.fps)
  dev.state = reducer(dev.state, { type: 'sync', remote })
  const merged = mergeLibraries(dev.state, normalize(remote))
  const dirty = dirtyRows(merged, dev.fps)
  if (dirty.length) {
    const { error: e } = await client.rpc('push_items', { items: dirty })
    if (e) throw e
    dev.fps = markPushed(dirty, dev.fps)
  }
  if (rows.length) dev.cursor = rows[rows.length - 1].updated_at
  dev.pushed = dirty.length
  return dev
}
const newDevice = () => ({ state: initialState, fps: {}, cursor: '1970-01-01T00:00:00Z', pushed: 0 })

describe.skipIf(!LIVE)('live backend', () => {
  // clients are made in beforeAll so a skipped run never needs the env vars
  const A = { username: `e2e_a_${tag}` }
  const B = { username: `e2e_b_${tag}` }
  let anon

  beforeAll(async () => {
    A.client = newClient()
    B.client = newClient()
    anon = newClient()
    for (const u of [A, B]) {
      const { data, error } = await u.client.auth.signUp({ email: `matinee.e2e.${u.username}@example.com`, password: crypto.randomUUID() })
      if (error) throw error
      expect(data.session, 'sign-up should sign straight in (email confirmation off)').toBeTruthy()
      u.id = data.user.id
    }
  }, 30_000)

  afterAll(async () => {
    // normally the last test already deleted both accounts; this is the
    // safety net if something failed halfway
    for (const u of [A, B]) if (u.id && u.client && !u.gone) await u.client.rpc('delete_my_account')
  }, 30_000)

  it('creates profiles and refuses a taken username', async () => {
    const a = await A.client.from('profiles').upsert({ id: A.id, username: A.username, display_name: 'Tester A', is_public: true }).select().single()
    expect(a.error).toBeNull()
    const clash = await B.client.from('profiles').upsert({ id: B.id, username: A.username }).select().single()
    expect(clash.error?.message).toMatch(/duplicate|unique/i)
    const b = await B.client.from('profiles').upsert({ id: B.id, username: B.username, is_public: true }).select().single()
    expect(b.error).toBeNull()
  })

  it('syncs a library up and down to a second device', async () => {
    const laptop = newDevice()
    laptop.state = reducer(laptop.state, { type: 'log', meta: film(1), entry: { date: '2026-12-20', rating: 4.5, note: 'e2e note' } })
    laptop.state = reducer(laptop.state, { type: 'save', meta: { id: itemId(film(1)), section: 'films' }, patch: { review: 'An e2e review.' } })
    laptop.state = reducer(laptop.state, { type: 'shelve', meta: film(2), shelf: 'want' })
    laptop.state = reducer(laptop.state, { type: 'shelve', meta: album, shelf: 'now' })
    await syncDevice(A.client, A.id, laptop)
    expect(laptop.pushed).toBe(3)

    await syncDevice(A.client, A.id, laptop)
    expect(laptop.pushed).toBe(0) // settled: nothing re-sent

    const phone = await syncDevice(A.client, A.id, newDevice())
    expect(Object.keys(phone.state.items).sort()).toEqual(Object.keys(laptop.state.items).sort())
    expect(phone.state.items[itemId(film(1))].review).toBe('An e2e review.')
    expect(phone.state.items[itemId(film(1))].logs[0].note).toBe('e2e note')

    // phone logs a rewatch, laptop deletes film 2; both converge
    phone.state = reducer(phone.state, { type: 'log', meta: film(1), entry: { date: '2026-12-24', again: true } })
    laptop.state = reducer(laptop.state, { type: 'remove', id: itemId(film(2)) })
    await syncDevice(A.client, A.id, phone)
    await syncDevice(A.client, A.id, laptop)
    await syncDevice(A.client, A.id, phone)
    for (const d of [phone, laptop]) {
      expect(d.state.items[itemId(film(1))].logs).toHaveLength(2)
      expect(d.state.items[itemId(film(2))]).toBeUndefined()
    }
  }, 30_000)

  it('never lets an older copy overwrite a newer one', async () => {
    const id = itemId(film(1))
    const { error } = await A.client.rpc('push_items', { items: [{ id, section: 'films', shelf: 'want', data: { id, title: 'stale', section: 'films' }, updatedAt: 1 }] })
    expect(error).toBeNull()
    const { data } = await A.client.from('library').select('data').eq('user_id', A.id).eq('item_id', id).single()
    expect(data.data.title).toBe('E2E Film 1')
  })

  it('stops another user from writing to your library or profile', async () => {
    const ins = await B.client.from('library').insert({ user_id: A.id, item_id: 'film:wd:Qhack', section: 'films', data: { title: 'hack' } })
    expect(ins.error).toBeTruthy()
    const upd = await B.client.from('library').update({ data: { title: 'hacked' } }).eq('user_id', A.id).select()
    expect(upd.data ?? []).toHaveLength(0)
    const del = await B.client.from('library').delete().eq('user_id', A.id).select()
    expect(del.data ?? []).toHaveLength(0)
    const prof = await B.client.from('profiles').update({ bio: 'hacked' }).eq('id', A.id).select()
    expect(prof.data ?? []).toHaveLength(0)
    const fake = await B.client.from('follows').insert({ follower_id: A.id, followee_id: B.id })
    expect(fake.error).toBeTruthy()
    // and A's data is untouched
    const { data } = await A.client.from('library').select('item_id').eq('user_id', A.id).eq('deleted', false)
    expect(data.map((r) => r.item_id).sort()).toEqual([itemId(album), itemId(film(1))].sort())
  })

  it('lets a friend find, follow and read you (app queries)', async () => {
    current.client = B.client
    const found = await social.searchProfiles(A.username.slice(0, 8), B.id)
    expect(found.map((p) => p.username)).toContain(A.username)
    const prof = await social.profileByUsername(A.username)
    expect(prof?.id).toBe(A.id)
    const films = await social.libraryOf(A.id, 'films')
    expect(films.map((i) => i.title)).toEqual(['E2E Film 1'])
    expect(films[0].review).toBe('An e2e review.')

    await social.follow(B.id, A.id)
    await social.follow(B.id, A.id) // double tap is harmless
    expect(await social.isFollowing(B.id, A.id)).toBe(true)
    expect(await social.followCounts(A.id)).toEqual({ followers: 1, following: 0 })
    expect((await social.following(B.id)).map((p) => p.username)).toEqual([A.username])

    const feedFilms = await social.feed([A.id], 'films')
    expect(feedFilms).toHaveLength(1)
    expect(feedFilms[0].user.username).toBe(A.username)
    expect(feedFilms[0].item.logs).toHaveLength(2)
    const feedRecords = await social.feed([A.id], 'records')
    expect(feedRecords.map((e) => e.item.title)).toEqual(['E2E Album'])
  }, 30_000)

  it('shows a public profile to signed-out visitors (shared links)', async () => {
    current.client = anon
    expect((await social.profileByUsername(A.username))?.username).toBe(A.username)
    expect((await social.libraryOf(A.id, 'films')).length).toBe(1)
    const sneaky = await anon.from('library').select('item_id').eq('user_id', A.id).eq('deleted', true)
    expect(sneaky.data).toHaveLength(0) // tombstones stay hidden
  })

  it('hides a private profile from everyone but its owner', async () => {
    const { error } = await A.client.from('profiles').update({ is_public: false }).eq('id', A.id)
    expect(error).toBeNull()
    for (const client of [B.client, anon]) {
      current.client = client
      expect(await social.profileByUsername(A.username)).toBeNull()
      expect(await social.libraryOf(A.id, 'films')).toEqual([])
      expect(await social.feed([A.id], 'films')).toEqual([])
    }
    current.client = B.client
    expect(await social.following(B.id)).toEqual([]) // still followed, but invisible
    current.client = A.client
    expect((await social.libraryOf(A.id, 'films')).length).toBe(1) // owner still sees it
    await A.client.from('profiles').update({ is_public: true }).eq('id', A.id)
  }, 30_000)

  it('unfollows', async () => {
    current.client = B.client
    await social.unfollow(B.id, A.id)
    expect(await social.isFollowing(B.id, A.id)).toBe(false)
  })

  it('likes and comments on a friend\'s entry, with the privacy rules', async () => {
    const entry = itemId(film(1))
    current.client = B.client
    await social.setLike(A.id, entry, B.id, true)
    await social.setLike(A.id, entry, B.id, true) // double tap is harmless
    const c1 = await social.addComment(A.id, entry, B.id, 'Great call on this one')
    const c2 = await social.addComment(A.id, entry, B.id, 'Second thought')
    expect(c1.author.username).toBe(B.username)
    await expect(social.addComment(A.id, entry, B.id, '   ')).rejects.toThrow()

    // can't act as someone else
    const spoofLike = await B.client.from('review_likes').insert({ owner_id: A.id, item_id: entry, user_id: A.id })
    expect(spoofLike.error).toBeTruthy()
    const spoofComment = await B.client.from('review_comments').insert({ owner_id: A.id, item_id: entry, author_id: A.id, body: 'fake' })
    expect(spoofComment.error).toBeTruthy()
    // can't react to something that doesn't exist
    const ghost = await B.client.from('review_likes').insert({ owner_id: A.id, item_id: 'film:wd:Qnope', user_id: B.id })
    expect(ghost.error).toBeTruthy()
    // signed out: can read, can't write
    current.client = anon
    const seen = await social.entryReactions(A.id, entry, null)
    expect(seen.likes).toBe(1)
    expect(seen.comments.map((c) => c.body)).toEqual(['Great call on this one', 'Second thought'])
    const anonLike = await anon.from('review_likes').insert({ owner_id: A.id, item_id: entry, user_id: B.id })
    expect(anonLike.error).toBeTruthy()

    // owner sees it and can remove a comment on their own entry
    current.client = A.client
    const mine = await social.entryReactions(A.id, entry, A.id)
    expect(mine.likes).toBe(1)
    expect(mine.likedByMe).toBe(false)
    await social.deleteComment(c2.id)
    // B can't delete A's stuff, but can delete their own comment
    current.client = B.client
    expect((await social.entryReactions(A.id, entry, B.id)).likedByMe).toBe(true)

    // private profile: reactions vanish for everyone else, new ones refused
    await A.client.from('profiles').update({ is_public: false }).eq('id', A.id)
    const hidden = await social.entryReactions(A.id, entry, B.id)
    expect(hidden).toEqual({ likes: 0, likedByMe: false, comments: [] })
    const blocked = await B.client.from('review_comments').insert({ owner_id: A.id, item_id: entry, author_id: B.id, body: 'hi' })
    expect(blocked.error).toBeTruthy()
    await A.client.from('profiles').update({ is_public: true }).eq('id', A.id)

    await social.deleteComment(c1.id)
    await social.setLike(A.id, entry, B.id, false)
    expect(await social.entryReactions(A.id, entry, B.id)).toEqual({ likes: 0, likedByMe: false, comments: [] })
  }, 30_000)

  it('deletes an account completely, and only your own', async () => {
    const denied = await anon.rpc('delete_my_account')
    expect(denied.error).toBeTruthy() // signed-out callers can't use it at all

    current.client = B.client
    await social.follow(B.id, A.id)
    const { error } = await A.client.rpc('delete_my_account')
    expect(error).toBeNull()
    A.gone = true
    // gone for everyone: profile, library rows, follows
    expect(await social.profileByUsername(A.username)).toBeNull()
    expect(await social.libraryOf(A.id, 'films')).toEqual([])
    expect(await social.following(B.id)).toEqual([])
    // and B is untouched
    expect((await social.profileByUsername(B.username))?.id).toBe(B.id)
    // the deleted account's session can't write anything any more
    const ghost = await A.client.rpc('push_items', { items: [{ id: 'film:wd:Q1', section: 'films', shelf: 'want', data: { title: 'x' }, updatedAt: 1 }] })
    expect(ghost.error).toBeTruthy()

    const r = await B.client.rpc('delete_my_account')
    expect(r.error).toBeNull()
    B.gone = true
  }, 30_000)
})
