import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw, Search, Share2, Users } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { navigate } from '../lib/router.js'
import { SECTIONS } from '../lib/sections.js'
import { feed, following, niceError, profileLink, searchProfiles, shareLink } from '../lib/social.js'
import { activityLabel } from '../lib/cloudsync.js'
import { formatDate } from '../lib/format.js'
import { useOpenAuth } from './AuthSheet.jsx'
import { useToast } from './Toast.jsx'
import Cover from './Cover.jsx'
import { StarsDisplay } from './Stars.jsx'
import FriendItemSheet from './FriendItemSheet.jsx'

export default function FriendsView({ section, onOpenMine }) {
  const { enabled, user, profile } = useAuth()
  const openAuth = useOpenAuth()
  const sec = SECTIONS[section]

  if (!enabled) {
    return <div className="view"><div className="empty big"><Users size={30} /><p>Friends need the online version of Matinee.</p></div></div>
  }
  if (!user || !profile) {
    return (
      <div className="view friends">
        <div className="empty big">
          <Users size={34} />
          <p className="display-sm">{section === 'films' ? 'Films are better with friends.' : 'Records are better with friends.'}</p>
          <p>Follow people to see what they’re {section === 'films' ? 'watching' : 'playing'}, steal from their {sec.shelves[0].label.toLowerCase()}, and read their reviews. Share your own with a link.</p>
          <div className="row-gap" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => openAuth('signup')}>Create an account</button>
            <button type="button" className="btn" onClick={() => openAuth('signin')}>Sign in</button>
          </div>
        </div>
      </div>
    )
  }
  return <Feed section={section} me={profile} onOpenMine={onOpenMine} />
}

function Feed({ section, me, onOpenMine }) {
  const sec = SECTIONS[section]
  const toast = useToast()
  const [people, setPeople] = useState(null)
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const ppl = await following(me.id)
      setPeople(ppl)
      setEntries(await feed(ppl.map((p) => p.id), section))
    } catch (err) {
      setError(niceError(err))
    } finally {
      setLoading(false)
    }
  }, [me.id, section])

  useEffect(() => { load() }, [load])

  const invite = async () => {
    const r = await shareLink({ title: 'Matinee', text: `I'm keeping a diary of my ${sec.nouns} on Matinee. Follow me:`, url: profileLink(me.username, section) })
    if (r === 'copied') toast('Your profile link is copied. Send it to a friend.')
  }

  return (
    <div className="view friends">
      <header className="view-head stats-head">
        <h1 className="display-sm">Friends</h1>
        <div className="row-gap">
          <button type="button" className="icon-btn subtle" onClick={load} aria-label="Refresh" disabled={loading}><RefreshCw size={17} className={loading ? 'spin' : ''} /></button>
          <button type="button" className="btn btn-small" onClick={invite}><Share2 size={15} /> Invite</button>
        </div>
      </header>

      <FindPeople me={me} section={section} />

      {people && people.length > 0 && (
        <div className="people-strip">
          {people.map((p) => (
            <button key={p.id} type="button" className="person" onClick={() => navigate({ view: 'profile', username: p.username, section })}>
              <span className="avatar">{(p.display_name || p.username)[0].toUpperCase()}</span>
              <span className="person-name">{p.display_name || p.username}</span>
            </button>
          ))}
        </div>
      )}

      {error && <div className="empty"><p>Couldn’t load the feed.</p><p className="muted small">{error}</p></div>}
      {!error && entries === null && <div className="empty"><Loader2 className="spin" /></div>}
      {!error && people?.length === 0 && (
        <div className="empty">
          <p>You’re not following anyone yet. Search for a friend’s username above, or send them your link and ask for theirs.</p>
        </div>
      )}
      {!error && people?.length > 0 && entries?.length === 0 && (
        <div className="empty"><p>No {sec.nouns} from the people you follow yet.</p></div>
      )}

      {entries?.length > 0 && (
        <ul className="feed">
          {entries.map((e) => {
            const a = activityLabel(e.item, section)
            return (
              <li key={`${e.user.id}-${e.item.id}`}>
                <button type="button" className="feed-row" onClick={() => setOpen(e)}>
                  <Cover item={e.item} size="sm" />
                  <span className="row-main">
                    <span className="feed-line">
                      <b>{e.user.display_name || e.user.username}</b> {a.verb} <b>{e.item.title}</b>
                    </span>
                    <span className="row-sub">
                      {a.rating ? <StarsDisplay value={a.rating} size="xs" /> : null}
                      <span>{a.date ? formatDate(a.date, { day: 'numeric', month: 'short' }) : timeSince(e.at)}</span>
                    </span>
                    {e.item.review && <span className="row-note">“{e.item.review.slice(0, 160)}{e.item.review.length > 160 ? '…' : ''}”</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <FriendItemSheet entry={open} onClose={() => setOpen(null)} onOpenMine={(it) => { setOpen(null); onOpenMine(it) }} />
    </div>
  )
}

function timeSince(iso) {
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 86400000)
  if (d < 1) return 'today'
  if (d === 1) return 'yesterday'
  if (d < 30) return `${d} days ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function FindPeople({ me, section }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [state, setState] = useState('idle')

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); setState('idle'); return }
    setState('loading')
    let alive = true
    const t = setTimeout(() => {
      searchProfiles(q, me.id)
        .then((r) => { if (alive) { setResults(r); setState('done') } })
        .catch(() => alive && setState('error'))
    }, 300)
    return () => { alive = false; clearTimeout(t) }
  }, [q, me.id])

  return (
    <div className="find-people">
      <label className="filter">
        <Search size={16} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find people by username or name" aria-label="Find people" autoCapitalize="off" autoCorrect="off" />
      </label>
      {state === 'done' && results.length === 0 && <p className="muted small">Nobody by that name, or their profile is private.</p>}
      {results.length > 0 && (
        <ul className="people-results">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" className="row" onClick={() => navigate({ view: 'profile', username: p.username, section })}>
                <span className="avatar">{(p.display_name || p.username)[0].toUpperCase()}</span>
                <span className="row-main"><span className="row-title">{p.display_name || p.username}</span><span className="row-sub">@{p.username}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
