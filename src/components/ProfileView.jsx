import { useEffect, useMemo, useState } from 'react'
import { Loader2, Lock, Share2, UserCheck, UserPlus } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { navigate } from '../lib/router.js'
import { SECTIONS } from '../lib/sections.js'
import { follow, followCounts, isFollowing, libraryOf, niceError, profileByUsername, profileLink, shareLink, unfollow } from '../lib/social.js'
import { useOpenAuth } from './AuthSheet.jsx'
import { useToast } from './Toast.jsx'
import { Grid, ItemCard, ItemRow } from './ItemCard.jsx'
import FriendItemSheet from './FriendItemSheet.jsx'
import { StarsDisplay } from './Stars.jsx'
import Cover from './Cover.jsx'
import { formatDate } from '../lib/format.js'

const TABS = ['want', 'done', 'reviews', 'fav']

export default function ProfileView({ username, section, tab, itemParam, onOpenMine }) {
  const { user, profile: me, enabled } = useAuth()
  const openAuth = useOpenAuth()
  const toast = useToast()
  const sec = SECTIONS[section]
  const active = TABS.includes(tab) ? tab : 'want'

  const [profile, setProfile] = useState(undefined) // undefined = loading, null = not found/private
  const [items, setItems] = useState(null)
  const [counts, setCounts] = useState(null)
  const [followingThem, setFollowingThem] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)

  useEffect(() => {
    if (!enabled) return
    let alive = true
    setProfile(undefined)
    setError('')
    profileByUsername(username)
      .then((p) => {
        if (!alive) return
        setProfile(p)
        if (p) followCounts(p.id).then((c) => alive && setCounts(c)).catch(() => {})
      })
      .catch((err) => alive && setError(niceError(err)))
    return () => { alive = false }
  }, [username, enabled])

  useEffect(() => {
    if (!profile) return
    let alive = true
    setItems(null)
    libraryOf(profile.id, section).then((r) => alive && setItems(r)).catch((err) => alive && setError(niceError(err)))
    return () => { alive = false }
  }, [profile, section])

  useEffect(() => {
    if (!profile || !user || user.id === profile.id) return
    isFollowing(user.id, profile.id).then(setFollowingThem).catch(() => {})
  }, [profile, user])

  // ?item=… opens that entry straight away (shared review links)
  useEffect(() => {
    if (!items || !itemParam || !profile) return
    const it = items.find((i) => i.id === itemParam)
    if (it) setOpen({ item: it, user: profile })
  }, [items, itemParam, profile])

  const lists = useMemo(() => {
    const all = items || []
    const lastLog = (i) => (i.logs.length ? i.logs[i.logs.length - 1].date : '')
    return {
      want: all.filter((i) => i.shelf === 'want').sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)),
      done: all.filter((i) => i.shelf === 'done').sort((a, b) => lastLog(b).localeCompare(lastLog(a)) || (b.updatedAt || 0) - (a.updatedAt || 0)),
      reviews: all.filter((i) => i.review?.trim()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      fav: all.filter((i) => i.favorite),
    }
  }, [items])

  if (!enabled) return <div className="view"><div className="empty"><p>Profiles aren’t available in this copy of the app.</p></div></div>
  if (error) return <div className="view"><div className="empty"><p>Couldn’t load this profile.</p><p className="muted small">{error}</p></div></div>
  if (profile === undefined) return <div className="view"><div className="empty"><Loader2 className="spin" /></div></div>
  if (profile === null) {
    return (
      <div className="view">
        <div className="empty big">
          <Lock size={28} />
          <p className="display-sm">@{username}</p>
          <p>This profile doesn’t exist, or it’s private.</p>
          <button type="button" className="btn" onClick={() => navigate({ section, view: 'home' })}>Go to my shelves</button>
        </div>
      </div>
    )
  }

  const isMe = user?.id === profile.id
  const year = new Date().getFullYear()
  const watchedThisYear = (items || []).filter((i) => i.logs.some((l) => l.date.startsWith(String(year)))).length
  const goal = profile.goals?.[section]?.[year]

  const toggleFollow = async () => {
    if (!user) { openAuth('signup'); return }
    if (!me) return
    setBusy(true)
    try {
      if (followingThem) { await unfollow(user.id, profile.id); setCounts((c) => c && { ...c, followers: c.followers - 1 }) }
      else { await follow(user.id, profile.id); setCounts((c) => c && { ...c, followers: c.followers + 1 }) }
      setFollowingThem(!followingThem)
    } catch (err) {
      toast(niceError(err))
    } finally {
      setBusy(false)
    }
  }

  const share = async () => {
    const what = active === 'want' ? `${sec.shelves[0].label.toLowerCase()}` : active === 'reviews' ? 'reviews' : sec.nouns
    const r = await shareLink({ title: `${profile.display_name || '@' + profile.username}’s ${what}`, text: `My ${what} on Matinee`, url: profileLink(profile.username, section, active) })
    if (r === 'copied') toast('Link copied')
  }

  const go = (patch) => navigate({ view: 'profile', username: profile.username, section, arg: active, ...patch }, { replace: true })
  const tabLabel = { want: sec.shelves[0].label, done: sec.shelves[2].label, reviews: 'Reviews', fav: 'Favourites' }
  const list = lists[active]

  return (
    <div className="view profile">
      <header className="profile-head">
        <div className="avatar avatar-lg" aria-hidden="true">{(profile.display_name || profile.username)[0].toUpperCase()}</div>
        <div className="profile-names">
          <h1 className="display-sm">{profile.display_name || `@${profile.username}`}</h1>
          <p className="muted">@{profile.username}{counts ? ` · ${counts.followers} follower${counts.followers === 1 ? '' : 's'} · ${counts.following} following` : ''}</p>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
        </div>
        <div className="profile-actions">
          {!isMe && (
            <button type="button" className={`btn ${followingThem ? '' : 'btn-primary'}`} onClick={toggleFollow} disabled={busy}>
              {followingThem ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Follow</>}
            </button>
          )}
          {profile.is_public && <button type="button" className="btn btn-ghost" onClick={share}><Share2 size={16} /> Share</button>}
        </div>
      </header>

      {!profile.is_public && isMe && <p className="notice"><Lock size={14} /> Your profile is private. Only you can see this page. Change it in Settings.</p>}

      <div className="profile-strip">
        <div className="section-switch" role="tablist" aria-label="Films or records">
          {Object.values(SECTIONS).map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={section === s.key} className={section === s.key ? 'active' : ''} onClick={() => navigate({ view: 'profile', username: profile.username, section: s.key, arg: active }, { replace: true })}>{s.label}</button>
          ))}
        </div>
        <p className="muted small">
          {watchedThisYear} {watchedThisYear === 1 ? sec.noun : sec.nouns} in {year}{goal ? ` of ${goal}` : ''}
        </p>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={active === t} className={active === t ? 'active' : ''} onClick={() => go({ arg: t })}>
            {tabLabel[t]} <span className="count">{items ? lists[t].length : ''}</span>
          </button>
        ))}
      </div>

      {items === null ? (
        <div className="empty"><Loader2 className="spin" /></div>
      ) : list.length === 0 ? (
        <div className="empty"><p>{isMe ? 'Nothing here yet.' : `Nothing here yet. Give ${profile.display_name || '@' + profile.username} time.`}</p></div>
      ) : active === 'reviews' ? (
        <div className="review-list">
          {list.map((i) => (
            <button key={i.id} type="button" className="review-card" onClick={() => setOpen({ item: i, user: profile })}>
              <span className="review-card-head">
                <Cover item={i} size="xs" />
                <span className="row-main">
                  <span className="row-title">{i.title} {i.year ? <span className="muted">{i.year}</span> : null}</span>
                  <StarsDisplay value={i.rating} size="xs" />
                </span>
              </span>
              <p className="review-snippet">{i.review.length > 280 ? `${i.review.slice(0, 280).trim()}…` : i.review}</p>
            </button>
          ))}
        </div>
      ) : active === 'done' ? (
        <div className="rows">
          {list.map((i) => (
            <ItemRow key={i.id} item={i} onOpen={() => setOpen({ item: i, user: profile })}
              right={<><StarsDisplay value={i.rating} size="xs" />{i.logs.length > 0 && <span className="muted small">{formatDate(i.logs[i.logs.length - 1].date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}</>} />
          ))}
        </div>
      ) : (
        <Grid>{list.map((i) => <ItemCard key={i.id} item={i} onOpen={() => setOpen({ item: i, user: profile })} />)}</Grid>
      )}

      {!user && (
        <div className="join-cta">
          <p>Keep your own diary of {sec.nouns} and follow {profile.display_name || '@' + profile.username}.</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('signup')}>Join Matinee, it’s free</button>
        </div>
      )}

      <FriendItemSheet entry={open} onClose={() => { setOpen(null); if (itemParam) go({ params: {} }) }} onOpenMine={(it) => { setOpen(null); onOpenMine(it) }} />
    </div>
  )
}
