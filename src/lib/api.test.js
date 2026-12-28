import { describe, expect, it } from 'vitest'
import { bigArtwork, cleanAlbumTitle, cleanFilmTitle, parseFilmDescription } from './api.js'
import { buildHash, parseHash } from './router.js'

describe('film title + description parsing', () => {
  it('strips the disambiguation suffix', () => {
    expect(cleanFilmTitle('Paris, Texas (film)')).toBe('Paris, Texas')
    expect(cleanFilmTitle('Parasite (2019 film)')).toBe('Parasite')
    expect(cleanFilmTitle('Suspiria (1977 Italian film)')).toBe('Suspiria')
    expect(cleanFilmTitle('Stalker')).toBe('Stalker')
    // brackets that are part of the real title stay
    expect(cleanFilmTitle('(500) Days of Summer')).toBe('(500) Days of Summer')
  })

  it('pulls year and director out of the short description', () => {
    expect(parseFilmDescription('1984 film by Wim Wenders')).toEqual({ year: 1984, creator: 'Wim Wenders' })
    expect(parseFilmDescription('2019 South Korean film by Bong Joon Ho')).toEqual({ year: 2019, creator: 'Bong Joon Ho' })
    expect(parseFilmDescription('1999 film by Lana and Lilly Wachowski').creator).toBe('Lana & Lilly Wachowski')
    expect(parseFilmDescription('Indian film')).toEqual({ year: null, creator: '' })
  })
})

describe('album helpers', () => {
  it('asks iTunes for bigger artwork', () => {
    expect(bigArtwork('https://is1-ssl.mzstatic.com/image/thumb/x/y.jpg/100x100bb.jpg')).toBe('https://is1-ssl.mzstatic.com/image/thumb/x/y.jpg/600x600bb.jpg')
    expect(bigArtwork('')).toBe('')
  })
  it('drops remaster/deluxe noise from titles', () => {
    expect(cleanAlbumTitle('Abbey Road (Remastered)')).toBe('Abbey Road')
    expect(cleanAlbumTitle('Rumours (Super Deluxe Edition)')).toBe('Rumours')
    expect(cleanAlbumTitle('Dil Se (Original Motion Picture Soundtrack)')).toBe('Dil Se')
    expect(cleanAlbumTitle('Motion Sickness - Single')).toBe('Motion Sickness')
    expect(cleanAlbumTitle('(What\'s the Story) Morning Glory?')).toBe('(What\'s the Story) Morning Glory?')
  })
})

describe('router', () => {
  it('round-trips routes', () => {
    const r = { section: 'records', view: 'shelves', arg: 'now', params: {} }
    const back = parseHash(buildHash(r))
    expect(back.section).toBe('records')
    expect(back.view).toBe('shelves')
    expect(back.arg).toBe('now')
  })
  it('keeps the search query', () => {
    expect(parseHash(buildHash({ section: 'films', view: 'search', params: { q: 'paris, texas' } })).params.q).toBe('paris, texas')
  })
})
