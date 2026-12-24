// Reading other people's profiles and libraries, following, the feed.
// Everything here goes through row level security: private profiles and
// their libraries simply come back empty.

import { supabase } from './supabase.js'
import { normalize } from './reducer.js'

// Turn fetch/timeouts/Postgres errors into something a person can act on.
export function niceError(err) {
  const m = err?.message || String(err || '')
  if (/fetch|network|abort|timeout|load failed/i.test(m) || err?.name === 'TimeoutError') return 'Can’t reach the server. Check your connection and try again.'
  return m || 'Something went wrong.'
}

function check({ data, error }) {
  if (error) throw error
  return data
}

export async function profileByUsername(username) {
  return check(await supabase.from('profiles').select('id, username, display_name, bio, is_public, goals, created_at').eq('username', username.toLowerCase()).maybeSingle())
}

export async function searchProfiles(query, excludeId) {
  // keep it to characters that can't break PostgREST's or() syntax
  const q = query.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_ ]/g, '')
  if (q.length < 2) return []
  const rows = check(await supabase
    .from('profiles')
    .select('id, username, display_name')
    .or(`username.ilike.${q}%,display_name.ilike.%${q}%`)
    .limit(20))
  return rows.filter((r) => r.id !== excludeId)
}

// A user's whole library for one section, as normalized items.
export async function libraryOf(userId, section) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const data = check(await supabase
      .from('library')
      .select('item_id, data')
      .eq('user_id', userId)
      .eq('section', section)
      .eq('deleted', false)
      .range(from, from + 999))
    rows.push(...data)
    if (data.length < 1000) break
  }
  const items = Object.fromEntries(rows.filter((r) => r.data?.title).map((r) => [r.item_id, { ...r.data, id: r.item_id }]))
  return Object.values(normalize({ items }).items)
}

export async function followCounts(userId) {
  const [a, b] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', userId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
  ])
  if (a.error) throw a.error
  if (b.error) throw b.error
  return { followers: a.count ?? 0, following: b.count ?? 0 }
}

export async function following(userId) {
  const rows = check(await supabase
    .from('follows')
    .select('followee:profiles!follows_followee_id_fkey(id, username, display_name)')
    .eq('follower_id', userId)
    .order('created_at', { ascending: false }))
  // private profiles you follow come back as null; skip them
  return rows.map((r) => r.followee).filter(Boolean)
}

export async function isFollowing(me, them) {
  const rows = check(await supabase.from('follows').select('followee_id').eq('follower_id', me).eq('followee_id', them).limit(1))
  return rows.length > 0
}

export async function follow(me, them) {
  const { error } = await supabase.from('follows').insert({ follower_id: me, followee_id: them })
  if (error && error.code !== '23505') throw error // already following is fine
}

export async function unfollow(me, them) {
  check(await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', them))
}

// Recent activity from people you follow, newest first.
export async function feed(userIds, section, limit = 60) {
  if (!userIds.length) return []
  const rows = check(await supabase
    .from('library')
    .select('item_id, data, updated_at, user:profiles!library_user_id_fkey(id, username, display_name)')
    .in('user_id', userIds)
    .eq('section', section)
    .eq('deleted', false)
    .order('updated_at', { ascending: false })
    .limit(limit))
  return rows
    .filter((r) => r.data?.title && r.user)
    .map((r) => ({ user: r.user, at: r.updated_at, item: normalize({ items: { [r.item_id]: { ...r.data, id: r.item_id } } }).items[r.item_id] }))
    .filter((r) => r.item)
}

export function profileLink(username, section, tab) {
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}#/u/${encodeURIComponent(username)}${section ? `/${section}` : ''}${tab ? `/${tab}` : ''}`
}

export function itemLink(username, section, itemId) {
  return `${profileLink(username, section)}?item=${encodeURIComponent(itemId)}`
}

// Native share sheet on phones, clipboard elsewhere. Returns what happened.
export async function shareLink({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
