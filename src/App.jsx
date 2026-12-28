import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, BookOpen, Clapperboard, Cloud, CloudOff, Disc3, Home, Library, RefreshCw, Search, Settings, Users } from 'lucide-react'
import { useStore } from './lib/store.jsx'
import { useCloud } from './lib/cloud.jsx'
import { useAuth } from './lib/auth.jsx'
import { cloudEnabled } from './lib/supabase.js'
import { navigate, useRoute } from './lib/router.js'
import { SECTIONS } from './lib/sections.js'
import HomeView from './components/HomeView.jsx'
import SearchView from './components/SearchView.jsx'
import ShelvesView from './components/ShelvesView.jsx'
import DiaryView from './components/DiaryView.jsx'
import StatsView from './components/StatsView.jsx'
import SettingsView from './components/SettingsView.jsx'
import DetailSheet from './components/DetailSheet.jsx'
import FriendsView from './components/FriendsView.jsx'
import ProfileView from './components/ProfileView.jsx'

const NAV = [
  { view: 'home', label: 'Home', Icon: Home },
  { view: 'search', label: 'Search', Icon: Search },
  { view: 'shelves', label: 'Shelves', Icon: Library },
  { view: 'diary', label: 'Diary', Icon: BookOpen },
  { view: 'stats', label: 'Stats', Icon: BarChart3 },
  { view: 'friends', label: 'Friends', Icon: Users },
].filter((n) => n.view !== 'friends' || cloudEnabled)

// five fit a thumb; stats is one tap away from home and the diary
const DOCK = ['home', 'shelves', 'search', 'diary', cloudEnabled ? 'friends' : 'stats'].map((v) => NAV.find((n) => n.view === v))

function useScrolled() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const check = () => setOn(window.scrollY > 12)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  return on
}

function useTheme(theme, section) {
  useEffect(() => {
    const root = document.documentElement
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'light' : 'dark') : theme
      root.dataset.theme = resolved
      root.dataset.section = section
      // the phone's status bar follows whichever room we're in
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim())
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme, section])
}

export default function App() {
  const { state } = useStore()
  const route = useRoute()
  const { section, view } = route
  const [sheet, setSheet] = useState(null)
  const sheetPushed = useRef(false)
  const main = useRef(null)
  const scrolled = useScrolled()

  useTheme(state.settings.theme, section)

  // The detail sheet gets its own history entry, so the Android back
  // button / back swipe closes it instead of leaving the page.
  const openItem = useCallback((item) => {
    setSheet(item)
    if (!sheetPushed.current) {
      history.pushState({ sheet: true }, '', window.location.hash || '#/')
      sheetPushed.current = true
    }
  }, [])

  const closeItem = useCallback(() => {
    setSheet(null)
    if (sheetPushed.current) {
      sheetPushed.current = false
      history.back()
    }
  }, [])

  useEffect(() => {
    const onPop = () => {
      if (sheetPushed.current) {
        sheetPushed.current = false
        setSheet(null)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // "/" jumps to search, like most sites with a search box
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || sheet) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return
      e.preventDefault()
      navigate({ section, view: 'search' })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [section, sheet])

  // new page -> back to the top
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [section, view])

  const go = (v) => navigate({ section, view: v })
  const switchSection = (s) => {
    if (view === 'profile') navigate({ view: 'profile', username: route.username, section: s, arg: route.arg }, { replace: true })
    else navigate({ section: s, view: view === 'settings' ? 'home' : view, arg: view === 'shelves' ? route.arg : null })
  }

  let content
  switch (view) {
    case 'search': content = <SearchView key={section} section={section} initialQuery={route.params.q || ''} onOpen={openItem} />; break
    case 'shelves': content = <ShelvesView key={`${section}-${route.arg}`} section={section} shelf={route.arg || 'done'} onOpen={openItem} />; break
    case 'diary': content = <DiaryView key={section} section={section} onOpen={openItem} />; break
    case 'stats': content = <StatsView key={section} section={section} onOpen={openItem} />; break
    case 'friends': content = <FriendsView key={section} section={section} onOpenMine={openItem} />; break
    case 'profile': content = <ProfileView key={route.username} username={route.username} section={section} tab={route.arg} itemParam={route.params.item} onOpenMine={openItem} />; break
    case 'settings': content = <SettingsView section={section} />; break
    default: content = <HomeView key={section} section={section} onOpen={openItem} />
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>Skip to content</a>
      <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
        <button type="button" className="brand" onClick={() => go('home')} aria-label="Matinee home">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width="30" height="30" />
          <span>Matinee</span>
        </button>
        <nav className="topnav" aria-label="Main">
          {NAV.filter((n) => n.view !== 'search').map(({ view: v, label }) => (
            <button key={v} type="button" className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>{label}</button>
          ))}
        </nav>
        <SectionSwitch section={section} onChange={switchSection} />
        <div className="topbar-right">
          <button type="button" className={`icon-btn top-search ${view === 'search' ? 'active' : ''}`} onClick={() => go('search')} aria-label="Search" title="Search ( / )"><Search size={21} /></button>
          <SyncBadge onClick={() => go('settings')} />
          <button type="button" className={`icon-btn ${view === 'settings' ? 'active' : ''}`} onClick={() => go('settings')} aria-label="Settings"><Settings size={21} /></button>
        </div>
      </header>

      <main id="main" ref={main} tabIndex={-1} className="main">{content}</main>

      <nav className="dock" aria-label="Main">
        {DOCK.map(({ view: v, label, Icon }) => (
          <button key={v} type="button" className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
            <Icon size={22} strokeWidth={view === v ? 2.4 : 1.9} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <DetailSheet target={sheet} onClose={closeItem} />
    </div>
  )
}

function SectionSwitch({ section, onChange }) {
  return (
    <div className="section-switch" role="tablist" aria-label="Films or records">
      {Object.values(SECTIONS).map((s) => (
        <button key={s.key} type="button" role="tab" aria-selected={section === s.key} className={section === s.key ? 'active' : ''} onClick={() => onChange(s.key)}>
          {s.key === 'films' ? <Clapperboard size={16} /> : <Disc3 size={16} />} {s.label}
        </button>
      ))}
    </div>
  )
}

// Small cloud in the corner: only shown when sync is on, so it's quiet
// unless something's happening or wrong.
function SyncBadge({ onClick }) {
  const { phase, error } = useCloud()
  const { user, profile } = useAuth()
  if (phase === 'off' || !user) return null
  const Icon = phase === 'error' ? CloudOff : phase === 'syncing' ? RefreshCw : Cloud
  const label = phase === 'error' ? 'Not synced' : phase === 'syncing' ? 'Syncing…' : 'Synced'
  return (
    <button type="button" className={`icon-btn sync-badge ${phase}`} onClick={onClick} title={error || `${label} as @${profile?.username}`} aria-label={label}>
      <Icon size={19} className={phase === 'syncing' ? 'spin' : ''} />
    </button>
  )
}
