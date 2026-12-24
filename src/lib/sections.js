// Everything that differs between the film side and the record side lives
// here, so the views can stay the same.

export const SECTIONS = {
  films: {
    key: 'films',
    label: 'Films',
    noun: 'film',
    nouns: 'films',
    shelves: [
      { id: 'want', label: 'Watchlist', short: 'Watchlist' },
      { id: 'now', label: 'Watching', short: 'Watching' },
      { id: 'done', label: 'Watched', short: 'Watched' },
    ],
    creatorPrefix: 'dir.',
    logLabel: 'Log a watch',
    againLabel: 'Rewatch',
    pastVerb: 'watched',
    timeUnit: 'hours in the dark',
    searchHint: 'Search films — title, or title + year',
    suggestions: ['Paris, Texas', 'In the Mood for Love', 'Aftersun', 'Stalker', 'Past Lives', 'Seven Samurai'],
    nowEmpty: 'Nothing on the go. Halfway through a long one? Put it here.',
    coverRatio: '2 / 3',
  },
  records: {
    key: 'records',
    label: 'Records',
    noun: 'record',
    nouns: 'records',
    shelves: [
      { id: 'want', label: 'Want to hear', short: 'Want' },
      { id: 'now', label: 'On rotation', short: 'Rotation' },
      { id: 'done', label: 'Heard', short: 'Heard' },
    ],
    creatorPrefix: '',
    logLabel: 'Log a listen',
    againLabel: 'Relisten',
    pastVerb: 'heard',
    timeUnit: 'hours of listening',
    searchHint: 'Search albums — title or artist',
    suggestions: ['Blue Joni Mitchell', 'In Rainbows', 'Kind of Blue', 'Blonde Frank Ocean', 'Vespertine', 'Pink Moon'],
    nowEmpty: 'Nothing on rotation. What have you had on repeat?',
    coverRatio: '1 / 1',
  },
}

export const SECTION_KEYS = Object.keys(SECTIONS)

export function shelfLabel(section, shelfId) {
  return SECTIONS[section]?.shelves.find((s) => s.id === shelfId)?.label ?? ''
}
