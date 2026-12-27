import { useCallback, useEffect, useState } from 'react'
import { Heart, Loader2, MessageCircle, Trash2 } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { addComment, deleteComment, entryReactions, niceError, setLike } from '../lib/social.js'
import { navigate } from '../lib/router.js'
import { useOpenAuth } from './AuthSheet.jsx'
import { useToast } from './Toast.jsx'

function ago(iso) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// Likes + comments under one person's entry. `ownerId` is whose entry it is.
export default function ReviewThread({ ownerId, itemId, section, compactWhenEmpty = false }) {
  const { user, profile } = useAuth()
  const openAuth = useOpenAuth()
  const toast = useToast()
  const me = profile ? user?.id : null
  const isOwner = me === ownerId

  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)

  const load = useCallback(() => {
    entryReactions(ownerId, itemId, me)
      .then((d) => { setData(d); setError('') })
      .catch((err) => setError(niceError(err)))
  }, [ownerId, itemId, me])

  useEffect(() => { load() }, [load])

  const needAccount = () => {
    toast('Make a free account to like and comment')
    openAuth(user ? 'signin' : 'signup')
  }

  const toggleLike = async () => {
    if (!me) return needAccount()
    const on = !data.likedByMe
    setData((d) => ({ ...d, likedByMe: on, likes: d.likes + (on ? 1 : -1) })) // feels instant
    try {
      await setLike(ownerId, itemId, me, on)
    } catch (err) {
      setData((d) => ({ ...d, likedByMe: !on, likes: d.likes + (on ? -1 : 1) }))
      toast(niceError(err))
    }
  }

  const post = async (e) => {
    e.preventDefault()
    if (!me) return needAccount()
    setPosting(true)
    try {
      const c = await addComment(ownerId, itemId, me, draft)
      setData((d) => ({ ...d, comments: [...d.comments, c] }))
      setDraft('')
    } catch (err) {
      toast(niceError(err))
    } finally {
      setPosting(false)
    }
  }

  const remove = async (id) => {
    const before = data.comments
    setData((d) => ({ ...d, comments: d.comments.filter((c) => c.id !== id) }))
    try {
      await deleteComment(id)
    } catch (err) {
      setData((d) => ({ ...d, comments: before }))
      toast(niceError(err))
    }
  }

  if (error) return <p className="muted small thread-error">Couldn’t load likes and comments. {error}</p>
  if (!data) return <div className="thread"><Loader2 size={16} className="spin muted" /></div>
  // on your own entry, stay quiet until somebody has actually reacted
  if (compactWhenEmpty && !data.likes && !data.comments.length) return null

  const likeLabel = data.likes === 0 ? 'Like' : data.likes === 1 ? '1 like' : `${data.likes} likes`

  return (
    <section className="thread" aria-label="Likes and comments">
      <div className="thread-bar">
        <button
          type="button"
          className={`like-btn ${data.likedByMe ? 'on' : ''}`}
          onClick={toggleLike}
          aria-pressed={data.likedByMe}
          disabled={isOwner}
          title={isOwner ? 'Likes from other people' : undefined}
        >
          <Heart size={17} fill={data.likedByMe ? 'currentColor' : 'none'} /> {likeLabel}
        </button>
        <span className="muted small"><MessageCircle size={14} /> {data.comments.length}</span>
      </div>

      {data.comments.length > 0 && (
        <ul className="comments">
          {data.comments.map((c) => {
            const name = c.author ? (c.author.display_name || `@${c.author.username}`) : 'A Matinee member'
            return (
              <li key={c.id}>
                <div className="comment-head">
                  {c.author ? (
                    <button type="button" className="comment-author" onClick={() => navigate({ view: 'profile', username: c.author.username, section })}>{name}</button>
                  ) : <span className="comment-author muted">{name}</span>}
                  <span className="muted small">{ago(c.created_at)}</span>
                  {(c.author_id === me || isOwner) && (
                    <button type="button" className="icon-btn subtle" onClick={() => remove(c.id)} aria-label="Delete comment"><Trash2 size={14} /></button>
                  )}
                </div>
                <p className="comment-body">{c.body}</p>
              </li>
            )
          })}
        </ul>
      )}

      {me ? (
        <form className="comment-form" onSubmit={post}>
          <textarea
            rows={1}
            value={draft}
            maxLength={1000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) post(e) }}
            placeholder={isOwner ? 'Reply…' : 'Add a comment…'}
            aria-label="Comment"
          />
          <button type="submit" className="btn btn-primary btn-small" disabled={posting || !draft.trim()}>
            {posting ? <Loader2 size={14} className="spin" /> : 'Post'}
          </button>
        </form>
      ) : (
        <button type="button" className="link-btn" onClick={needAccount}>Sign in to like or comment</button>
      )}
    </section>
  )
}
