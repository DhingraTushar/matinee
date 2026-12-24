// Merging two copies of the library: this device's and the cloud's (or a
// backup file's). The rules, in order:
//
//   1. Deleted items stay deleted: a tombstone beats any copy of the item
//      last touched *before* the delete. Re-adding later wins again.
//   2. Otherwise the copy of an item touched most recently wins its fields...
//   3. ...but diary entries are unioned, so logging on the phone and the laptop
//      the same evening keeps both. Deleted entries are remembered per item.
//   4. Goals travel as one block; the most recently edited block wins.
//
// It never looks at settings. Theme and layout are per device.

function logKey(l) {
  return l.id || `${l.date}|${l.note || ''}`
}

function mergeItem(a, b) {
  const winner = (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a
  const removed = [...new Set([...(a.removedLogs || []), ...(b.removedLogs || [])])]
  const gone = new Set(removed)
  const seen = new Set()
  const logs = [...a.logs, ...b.logs]
    .filter((l) => {
      const k = logKey(l)
      if (gone.has(k) || seen.has(k)) return false
      seen.add(k)
      return true
    })
    .sort((x, y) => x.date.localeCompare(y.date))
  const out = { ...winner, logs }
  if (removed.length) out.removedLogs = removed
  else delete out.removedLogs
  return out
}

// a and b are normalized states (see reducer.normalize). On a tie, a wins.
export function mergeLibraries(a, b) {
  const deleted = { ...a.deleted }
  for (const [id, ts] of Object.entries(b.deleted || {})) {
    if (!(deleted[id] >= ts)) deleted[id] = ts
  }

  const items = {}
  const ids = new Set([...Object.keys(a.items), ...Object.keys(b.items)])
  for (const id of ids) {
    const x = a.items[id]
    const y = b.items[id]
    const item = x && y ? mergeItem(x, y) : (x || y)
    if (deleted[id] && deleted[id] >= (item.updatedAt || 0)) continue
    items[id] = item
  }

  const bGoalsNewer = (b.goalsUpdatedAt || 0) > (a.goalsUpdatedAt || 0)
  return {
    items,
    deleted,
    goals: bGoalsNewer ? b.goals : a.goals,
    goalsUpdatedAt: Math.max(a.goalsUpdatedAt || 0, b.goalsUpdatedAt || 0),
  }
}

// What actually gets synced, in a key order that doesn't depend on insertion
// order, so two equal libraries always serialise to the same string.
export function syncPayload(state) {
  const sortObj = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))
  return {
    items: sortObj(state.items),
    deleted: sortObj(state.deleted || {}),
    goals: { films: sortObj(state.goals.films || {}), records: sortObj(state.goals.records || {}) },
    goalsUpdatedAt: state.goalsUpdatedAt || 0,
  }
}

// JSON.stringify with every object's keys sorted, all the way down, so
// {a, b} and {b, a} compare equal however they were built.
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

export function itemFingerprint(item) {
  return stable(item)
}

export function fingerprint(state) {
  return stable(syncPayload(state))
}
