# Matinee

A diary for the films I watch and the records I play.

Reading trackers are great at answering "what did I read last year?". I wanted
the same for films and albums: one place for both, no account, quick enough to log into while
the credits are still rolling, and nice to scroll back through in December.
So: Matinee. Two sides, one diary, everything on your own device.

**→ [dhingratushar.github.io/matinee](https://dhingratushar.github.io/matinee/)**

## What it does

- **Two sections, same idea.** Films and Records each get three shelves:
  *Watchlist / Watching / Watched* and *Want to hear / On rotation / Heard*.
  Plus favourites, and tags for whatever you like (`#cinema`, `#35mm`,
  `#vinyl`, `#with-dad`…).
- **A proper diary.** Log each watch or listen with a date, a half-star rating and
  a note. Rewatches count as rewatches. The diary groups everything by month,
  which turns out to be the bit I scroll through most.
- **Reviews.** One longer review per film or album, saved as you type.
- **A yearly goal.** Set it (52 is one a week) and the home screen tells you how far ahead
  or behind you are.
- **Stats.** Month by month, how you rate, top genres, directors and artists,
  which decades you keep going back to, hours spent.
- **Tonight's pick.** Can't decide? It pulls something at random off your
  watchlist. Shake it again if it picks *Satantango* on a Tuesday.
- **Works offline and installs like an app** on phones, tablets and desktops.
- **Friends.** Make an account and your library syncs to every device. Follow people,
  see what they've watched and rated in a feed, and steal from their watchlists.
- **Share links.** Your profile, your watchlist, or a single review. Anyone can open
  them, no account needed.
- **Backups.** Download everything as JSON, or export CSVs.

## Where the data comes from

- **Films:** Wikipedia's search (restricted to articles with a film infobox) for
  titles and posters, and Wikidata for runtime, genres, director and the IMDb id.
  No API key. I started with the iTunes movie search, but its catalogue is
  tiny and missed half of what I tried, *Paris, Texas* included.
- **Records:** the iTunes Search API. Great artwork, tracklists with durations,
  also no key. The region is changeable in Settings because the catalogue
  differs a bit by country.
- Anything not found can be added by hand (shorts, bootlegs, your friend's band).

Accounts are optional. Without one, nothing you log leaves your browser.

## Using it on your devices

It's a PWA, so it runs anywhere a modern browser does:

| Device | How |
| --- | --- |
| iPhone / iPad | Open in Safari → Share → **Add to Home Screen** |
| Android phone / tablet | Open in Chrome → ⋮ → **Install app** |
| Windows / macOS / Ubuntu | Chrome or Edge → install icon in the address bar (or just keep it as a tab) |

### Accounts, friends and sharing

Signing up (email + password, then a username) does three things:

1. **Your library syncs.** Phone, tablet and laptop stay in step: a second or two after
   a change, when you come back to the app, and every minute while it's open. It works
   offline and catches up later. If you log the same film on two devices, both
   diary entries are kept. Otherwise the latest edit wins, and deletes stick.
   Whatever was already on the device before you signed up comes with you.
2. **You get a profile** at `#/u/yourname`: watchlist, watched, reviews, favourites,
   for films and records. Public by default, so anyone with the link can see it. Or set it to
   private (only you) in Settings.
3. **You can follow people.** Find them by username in **Friends**. The feed shows
   what they've been watching, rating and reviewing. Tap anything to read their
   review, or add it to your own watchlist.

Every shelf and every entry has a **Share** button: the phone's share sheet on
mobile, a copied link on desktop.

Signing out removes the library from that device (it's safe in the account).
**Settings → Delete my profile & cloud data** removes everything server-side.

No account? You can still move a library by hand: **Settings → Download backup**
on one device, **Import backup** on the other (*Merge* keeps both sides).

> iOS note: Safari can clear website data for sites you don't open for a few
> weeks. Installing to the Home Screen avoids that, and an occasional backup
> doesn't hurt.

## Running it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # lint + tests + production build
```

Built with React 18 + Vite, no UI library. Icons are Lucide, type is Instrument Serif and DM Sans.
Pushing to `main` runs lint and tests, then deploys to GitHub Pages
(`.github/workflows/deploy.yml`).

```
src/
  lib/        api (Wikipedia/Wikidata/iTunes), reducer + store, stats, router,
              merge, auth, cloud sync, social (profiles, follows, feed)
supabase/     schema.sql: tables + row level security
  components/ one file per view, plus the detail sheet, covers, stars
```

## Running your own copy with accounts

The backend is [Supabase](https://supabase.com) (Postgres + auth). The free tier is plenty.

1. Create a project, open **SQL Editor**, paste in [`supabase/schema.sql`](supabase/schema.sql), and run it.
   That creates the tables and the row level security rules: you can only write
   your own rows, and private profiles stay private.
2. **Authentication → URL Configuration:** set the Site URL to where the app lives
   (e.g. `https://you.github.io/matinee/`), and add the same URL plus
   `http://localhost:5173/` to the redirect URLs.
3. Copy the project URL and the publishable/anon key (**Project Settings → API**). Then:
   - locally: put them in `.env.local` as `VITE_SUPABASE_URL=…` and `VITE_SUPABASE_ANON_KEY=…`
   - on GitHub Pages: add both as repository **variables** (not secrets, they're
     public by design) under Settings → Secrets and variables → Actions → Variables,
     then re-run the deploy.

Supabase's built-in email sender only allows a handful of emails an hour, which is
fine for friends and family. For anything bigger, either plug in your own SMTP
(Authentication → Emails) or turn off "Confirm email" so sign-ups don't need one.

## Ideas I haven't got to

- Letterboxd CSV import (export already works in roughly their shape)
- "On this day" from past diary entries
- Lists ("Best of the 70s", "Films to show my sister")
- Likes and comments on friends' reviews
- Letterboxd/Goodreads-style "friends who rated this" on every film

---

Film metadata © Wikipedia / Wikidata contributors (CC BY-SA / CC0). Album data
and artwork from Apple's iTunes Search API. Matinee isn't affiliated with
either.
