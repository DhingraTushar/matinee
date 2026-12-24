import { Share2 } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { itemLink, profileLink, shareLink } from '../lib/social.js'
import { useOpenAuth } from './AuthSheet.jsx'
import { useToast } from './Toast.jsx'

// Shares a link to your public profile (optionally a tab or one entry).
// Signed out → nudges towards an account, since links need a profile.
export default function ShareButton({ section, tab, itemId, title, text, className = 'btn btn-ghost', label = 'Share' }) {
  const { enabled, user, profile } = useAuth()
  const openAuth = useOpenAuth()
  const toast = useToast()
  if (!enabled) return null

  const onClick = async () => {
    if (!user || !profile) {
      toast('Make a free account to share with friends')
      openAuth('signup')
      return
    }
    if (!profile.is_public) {
      toast('Your profile is private. Make it public in Settings to share links.')
      return
    }
    const url = itemId ? itemLink(profile.username, section, itemId) : profileLink(profile.username, section, tab)
    // give the latest edits a moment to sync before someone opens the link
    const r = await shareLink({ title, text, url })
    if (r === 'copied') toast('Link copied')
    if (r === 'failed') toast('Couldn’t share from this browser')
  }

  return (
    <button type="button" className={className} onClick={onClick}>
      <Share2 size={16} /> {label}
    </button>
  )
}
