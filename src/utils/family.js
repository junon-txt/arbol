// Family relationships, resolved once for the whole list.
//
// A parent ID without its own row (an in-law, e.g. "ariel") is not a global person: two
// unrelated men can both be entered as "ariel". So such a parent is scoped to the other
// parent: "ariel" with Claudia and "ariel" with Noemí become two different people, and
// their children are cousins, not siblings. Parents with a row are matched by ID as usual.

const SEP = '::'

export const isExternal = key => key.includes(SEP)

// "olga-mercedes::rosa-peñaloza" → "Olga Mercedes"
export function externalName(key) {
  return key.split(SEP)[0]
    .split(/[-_\s]+/).filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1))
    .join(' ')
}

// Replaces each member's `parents` with resolved keys: the ID of a parent with a row, or a
// scoped key for one without. Siblings share a key; children list their parent's key.
export function linkFamily(members) {
  const ids = new Set(members.map(m => m.id))
  const key = (id, other) => (ids.has(id) ? id : `${id}${SEP}${other || '-'}`)
  return members.map(m => ({
    ...m,
    parents: [m.fatherId && key(m.fatherId, m.motherId), m.motherId && key(m.motherId, m.fatherId)].filter(Boolean),
  }))
}

// A stand-in for a parent without a row, shaped enough like a member to render
const externalPerson = key => ({ id: key, name: externalName(key), external: true })

export function relativesOf(member, all) {
  const byId = Object.fromEntries(all.map(m => [m.id, m]))
  const person = key => byId[key] ?? (isExternal(key) ? externalPerson(key) : null)
  const mine = member.parents ?? []

  const children = all.filter(m => m.parents.includes(member.id)).sort(byAge)
  const partnerKeys = [...new Set(children.flatMap(c => c.parents.filter(p => p !== member.id)))]

  return {
    parents: mine.map(person).filter(Boolean),
    siblings: all.filter(m => m.id !== member.id && m.parents.some(p => mine.includes(p))).sort(byAge),
    partners: partnerKeys.map(person).filter(Boolean),
    children,
  }
}

// Birth dates are free text ("07/03/1993", "1993", "02/04"). Returns a sortable yyyymmdd number,
// or null when there is no year (day and month alone can't be compared across years).
export function birthKey(m) {
  const text = String(m.born ?? '')
  const year = text.match(/\b(1[89]|20)\d{2}\b/)?.[0]
  if (!year) return null
  const dm = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](1[89]|20)\d{2}\b/)
  const [day, month] = dm ? [+dm[1], +dm[2]] : [0, 0]
  return +year * 10000 + month * 100 + day
}

// Oldest first (left), youngest last (right). Dates without a year keep their sheet order, after the known.
export const YOUNGEST_FIRST = false

export function byAge(a, b) {
  const ka = birthKey(a), kb = birthKey(b)
  if (ka === null || kb === null) return (ka === null) - (kb === null)
  return YOUNGEST_FIRST ? kb - ka : ka - kb
}
