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
- **Sync between devices.** Phone, tablet and laptop share one library through a
  private Gist on your own GitHub account. No extra account, no server.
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

Nothing you log leaves your browser unless you turn on sync, and then it only goes to your own GitHub account.

## Using it on your devices

It's a PWA, so it runs anywhere a modern browser does:

| Device | How |
| --- | --- |
| iPhone / iPad | Open in Safari → Share → **Add to Home Screen** |
| Android phone / tablet | Open in Chrome → ⋮ → **Install app** |
| Windows / macOS / Ubuntu | Chrome or Edge → install icon in the address bar (or just keep it as a tab) |

### Syncing your devices

1. On one device, open **Settings → Sync across devices** and tap **Create a GitHub
   token**. The link opens GitHub with only the `gist` permission ticked. Pick an expiry
   and generate it.
2. Paste the token into Matinee and hit **Connect**. Your library goes into a private
   ("secret") gist called `matinee-library.json`.
3. On the next device, paste the same token. The easy way: tap **Set up another
   device** on the first one, scan the QR code with the phone's camera, copy the text,
   paste.

After that it just syncs: a couple of seconds after you change something, when
you switch back to the app, and once a minute while it's open. It works offline
too, and catches up when you're back.

How conflicts are handled:

- Diary entries from both devices are kept, so logging on your phone and your laptop on the
  same night gives you two entries, not one.
- For anything else (shelf, rating, review, tags), the most recent edit wins.
- Deleting something on one device deletes it everywhere. Adding it again later works fine.
- Theme and layout stay per device.

The gist's revision history doubles as an off-site backup. The token is only ever
stored on your devices and only sent to `api.github.com`. Revoke it on GitHub any
time and sync stops. Your local library stays put.

No GitHub? You can still move a library by hand: **Settings → Download
backup** on one device, **Import backup** on the other (*Merge* keeps both sides).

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
              merge + gist + sync (cloud sync)
  components/ one file per view, plus the detail sheet, covers, stars
```

## Ideas I haven't got to

- Letterboxd CSV import (export already works in roughly their shape)
- "On this day" from past diary entries
- Lists ("Best of the 70s", "Films to show my sister")

---

Film metadata © Wikipedia / Wikidata contributors (CC BY-SA / CC0). Album data
and artwork from Apple's iTunes Search API. Matinee isn't affiliated with
either.
