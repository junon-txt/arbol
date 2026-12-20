// Tree layout built from couples. Expects members passed through `linkFamily` (family.js).
//
// Each person is drawn next to their partners (the other parents of their children), and each
// couple's children hang from the middle of the line joining them. Partners without a row are
// drawn as small placeholder nodes, so two different "Ariel" are visibly two people.
//
// Layout is a simple tidy tree: every person reserves a block as wide as their row (themselves
// plus partners) or their descendants, whichever is wider; children blocks sit side by side under
// the parent, and the parent row is centered over its children. Blocks never overlap.

import { externalName, byAge } from './family.js'

export const AVATAR     = 80    // member circle
export const EXT_AVATAR = 56    // partner without a row
export const SLOT       = 150   // px between neighbouring node centers
export const GEN_GAP    = 230   // px between generations (circle top to circle top)
export const LABEL_H    = 56    // space under a circle taken by name + years
const FAMILY_GAP = 0.35         // extra slots between groups of siblings of different parents
const ROOT_GAP   = 1            // extra slots between unrelated trees
const PAD        = 40           // px around the whole drawing
const RADIUS     = 12           // corner radius of the connectors

// Generations, with partners kept on the same row
function generations(members, partnersOf) {
  const gen = Object.fromEntries(members.map(m => [m.id, 0]))
  const real = id => gen[id] !== undefined
  for (let changed = true, guard = 0; changed && guard < 200; guard++) {
    changed = false
    const bump = (id, g) => { if (g > gen[id]) { gen[id] = g; changed = true } }
    for (const m of members) {
      const ps = m.parents.filter(real)
      if (ps.length) bump(m.id, Math.max(...ps.map(p => gen[p])) + 1)
      for (const p of partnersOf[m.id]) if (real(p)) bump(m.id, gen[p])
    }
  }
  return gen
}

export function computeLayout(members) {
  if (!members.length) return { nodes: [], lines: [], width: 0, height: 0 }

  const byId = Object.fromEntries(members.map(m => [m.id, m]))
  const real = id => !!byId[id]

  // Each child belongs to one parent's block: the first parent with a row (father, then mother)
  const primary = m => m.parents.find(real)
  const unionsOf = Object.fromEntries(members.map(m => [m.id, []]))   // id → [{ partner, children }]
  const partnersOf = Object.fromEntries(members.map(m => [m.id, new Set()]))
  for (const m of members) {
    const p = primary(m)
    if (!p) continue
    const partner = m.parents.find(k => k !== p) ?? null
    let u = unionsOf[p].find(u => u.partner === partner)
    if (!u) unionsOf[p].push(u = { partner, children: [] })
    u.children.push(m.id)
    if (partner) {
      partnersOf[p].add(partner)
      if (real(partner)) partnersOf[partner].add(p)
    }
  }

  // Siblings left to right by age (family.js `byAge`); Array.sort is stable, so ties keep sheet order
  for (const us of Object.values(unionsOf)) for (const u of us) u.children.sort((a, b) => byAge(byId[a], byId[b]))

  // A partner with a row but no parents of their own and no children of their own block
  // (e.g. a grandmother whose children are listed under the grandfather) is drawn in the
  // partner's row instead of as a separate tree.
  const absorbed = new Set()
  for (const m of members) for (const u of unionsOf[m.id]) {
    const q = u.partner
    if (q && real(q) && !absorbed.has(m.id) && !byId[q].parents.some(real) && !unionsOf[q].length) absorbed.add(q)
  }

  const gen = generations(members, Object.fromEntries(Object.entries(partnersOf).map(([k, s]) => [k, [...s]])))

  // Row order: partners alternate right, left, right… so each couple stays adjacent to the person
  const rowOf = id => {
    const shown = unionsOf[id].filter(u => u.partner && (!real(u.partner) || absorbed.has(u.partner)))
    return shown.map((u, i) => ({ u, offset: (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) }))
  }

  // Pass 1 — block widths, in slots
  const width = {}
  const measuring = new Set()
  const measure = id => {
    if (width[id] !== undefined) return width[id]
    if (measuring.has(id)) return 1   // cycle in the data: don't recurse forever
    measuring.add(id)
    const groups = orderedUnions(id)
    const kids = groups.reduce((s, u) => s + u.children.reduce((t, c) => t + measure(c), 0), 0)
      + FAMILY_GAP * Math.max(0, groups.length - 1)
    return (width[id] = Math.max(1 + rowOf(id).length, kids))
  }
  // Children groups left to right in the same order as their couples in the row
  const orderedUnions = id => {
    const off = new Map(rowOf(id).map(({ u, offset }) => [u, offset]))
    return unionsOf[id].slice().sort((a, b) => (off.get(a) ?? 0) - (off.get(b) ?? 0))
  }

  // Pass 2 — positions. xs are node centers in slots; y is the generation.
  const pos = {}          // key → { x, gen, external }
  const couples = []      // { a, b }  keys joined by a partner line
  const drops = []        // { from: anchor key info, children }
  const placed = new Set()

  const place = (id, left) => {
    if (placed.has(id)) return
    placed.add(id)
    const w = measure(id)
    const row = rowOf(id)
    const anchorOffset = offset => offset === 0 ? 0 : Math.sign(offset) * (Math.abs(offset) - 0.5)

    // Children first, centered in the block
    const groups = orderedUnions(id)
    const kidsW = groups.reduce((s, u) => s + u.children.reduce((t, c) => t + measure(c), 0), 0)
      + FAMILY_GAP * Math.max(0, groups.length - 1)
    let cursor = left + (w - kidsW) / 2
    const groupCenters = []
    for (const u of groups) {
      const start = cursor
      for (const c of u.children) { place(c, cursor); cursor += measure(c) }
      const xs = u.children.map(c => pos[c]?.x).filter(x => x !== undefined)
      groupCenters.push({ u, center: xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : (start + cursor) / 2 })
      cursor += FAMILY_GAP
    }

    // Then the row, so each couple's midpoint sits as close as possible over its children
    const offsetOf = new Map(row.map(({ u, offset }) => [u, offset]))
    let x = groupCenters.length
      ? groupCenters.reduce((s, { u, center }) => s + center - anchorOffset(offsetOf.get(u) ?? 0), 0) / groupCenters.length
      : left + w / 2
    const lo = Math.min(0, ...row.map(r => r.offset)), hi = Math.max(0, ...row.map(r => r.offset))
    x = Math.min(Math.max(x, left + 0.5 - lo), left + w - 0.5 - hi)

    pos[id] = { x, gen: gen[id] }
    for (const { u, offset } of row) {
      pos[u.partner] = { x: x + offset, gen: gen[id], external: !real(u.partner) }
      if (real(u.partner)) placed.add(u.partner)
      // Joined to the neighbour toward the person (the person itself for the first on each side)
      const inner = Math.abs(offset) === 1 ? id : row.find(r => r.offset === offset - Math.sign(offset) * 2)?.u.partner ?? id
      couples.push({ a: inner, b: u.partner })
    }
    for (const u of groups) {
      const offset = offsetOf.get(u)
      drops.push({ parent: id, partner: offset !== undefined ? u.partner : null, x: x + anchorOffset(offset ?? 0), children: u.children })
    }
  }

  // Roots: people with no parent in the tree who aren't drawn in someone else's row.
  // Then anything left over (only possible with inconsistent data).
  let left = 0
  const roots = members.filter(m => !m.parents.some(real) && !absorbed.has(m.id)).sort(byAge)
  for (const m of [...roots, ...members]) {
    if (placed.has(m.id)) continue
    place(m.id, left)
    left += measure(m.id) + ROOT_GAP
  }

  // To pixels. Circles are centered on (cx, cy).
  const minX = Math.min(...Object.values(pos).map(p => p.x))
  const px = x => (x - minX) * SLOT + SLOT / 2 + PAD
  const cy = g => g * GEN_GAP + AVATAR / 2 + PAD
  const center = key => ({ x: px(pos[key].x), y: cy(pos[key].gen) })
  const radius = key => (pos[key].external ? EXT_AVATAR : AVATAR) / 2

  const nodes = Object.entries(pos).map(([key, p]) => {
    const size = p.external ? EXT_AVATAR : AVATAR
    const c = center(key)
    const base = p.external ? { id: key, name: externalName(key), external: true } : byId[key]
    return { ...base, size, x: c.x - size / 2, y: c.y - size / 2 }
  })

  const lines = []
  for (const { a, b } of couples) {
    const A = center(a), B = center(b)
    const [l, r] = A.x < B.x ? [[A, a], [B, b]] : [[B, b], [A, a]]
    lines.push({ key: `couple:${a}+${b}`, kind: 'couple', d: `M ${l[0].x + radius(l[1])} ${A.y} H ${r[0].x - radius(r[1])}` })
  }
  for (const { parent, partner, x, children } of drops) {
    const ax = px(x)
    const P = center(parent)
    // From the couple line, or from under the parent's name when there is no partner drawn
    const ay = partner ? P.y : P.y + AVATAR / 2 + LABEL_H
    for (const c of children) {
      const C = center(c)
      const top = C.y - AVATAR / 2
      const bus = top - (GEN_GAP - AVATAR - LABEL_H) / 2 + 4
      lines.push({ key: `child:${parent}>${c}`, kind: 'child', d: elbow(ax, ay, C.x, top, bus) })
      // Second parent with a row who isn't next to the first one: link them directly
      const other = byId[c].parents.find(p => p !== parent && real(p))
      if (other && other !== partner) {
        const O = center(other)
        const oy = O.y + AVATAR / 2 + LABEL_H
        lines.push({ key: `extra:${other}>${c}`, kind: 'extra', d: `M ${O.x} ${oy} C ${O.x} ${(oy + top) / 2}, ${C.x} ${(oy + top) / 2}, ${C.x} ${top}` })
      }
    }
  }

  const drawingWidth = Math.max(...nodes.map(n => n.x + n.size)) + SLOT / 2 + PAD
  const height = Math.max(...nodes.map(n => n.y + n.size)) + LABEL_H + PAD
  return { nodes, lines, width: drawingWidth, height }
}

// Vertical, horizontal along `bus`, vertical — with rounded corners
function elbow(x1, y1, x2, y2, bus) {
  const dx = x2 - x1
  if (Math.abs(dx) < 1) return `M ${x1} ${y1} V ${y2}`
  const r = Math.min(RADIUS, Math.abs(dx) / 2, bus - y1, y2 - bus)
  const s = Math.sign(dx)
  return `M ${x1} ${y1} V ${bus - r} Q ${x1} ${bus} ${x1 + s * r} ${bus} H ${x2 - s * r} Q ${x2} ${bus} ${x2} ${bus + r} V ${y2}`
}
