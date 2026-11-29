import type { Capture, CaptureFile } from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function captureId(datetime: string) {
  return `${datetime.slice(0, 10)}T${datetime.slice(11, 13)}${datetime.slice(14, 16)}`
}

export function toDate(iso: string) {
  return new Date(iso.slice(0, 10) + 'T00:00:00Z')
}

export function fmtDate(iso: string, withYear = true) {
  const d = toDate(iso)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ' ' + d.getUTCFullYear() : ''}`
}

export function fmtTime(datetime: string) {
  return `${datetime.slice(11, 16)} UTC`
}

export function daysBetween(a: string, b: string) {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000)
}

export function monthName(i: number) { return MONTHS[i] }

export function geometryText(c: Capture) {
  const orbit = c.orbit === 'descending' ? 'Descending orbit' : 'Ascending orbit'
  return `${orbit}, ${c.look} looking, incidence ${c.incidence.toFixed(0)}°`
}

export function dataLimits(meta: CaptureFile) {
  const caps = meta.captures
  const matched = caps.filter(c => c.matched_geometry)
  let maxGap = 0
  for (let i = 1; i < matched.length; i++) maxGap = Math.max(maxGap, daysBetween(matched[i - 1].date, matched[i].date))
  const maxShift = Math.max(...caps.map(c => Math.hypot(c.shift_m[0], c.shift_m[1])))
  const other = caps.length - matched.length
  const limits = [
    'These images cannot show why something changed. They cannot prove on their own that the port became less reliable.',
    `A missing detection does not prove nothing happened. Matched images are up to ${maxGap} days apart.`,
    'Bright spots in radar images are not automatically ships. Objects that cannot be identified are labelled Unclassified object.',
    `${other} of ${caps.length} images have a different viewing geometry. Tall objects, shadows and brightness look different in them.`,
  ]
  for (const e of meta.excluded) limits.push(`The image from ${fmtDate(e.date)} was excluded. ${e.reason}`)
  limits.push(
    `Images were shifted by up to ${Math.round(maxShift)} m to line up. Small offsets of a few metres may remain. These were not measured.`,
    'Bright vertical streaks over water are radar artefacts, not objects.',
    'Only the analysis area was inspected. Everything outside it is marked Not checked.',
    'Candidate changes are a manually prepared example and have not been verified.',
    `All images are from ${caps[0].date.slice(0, 4)}. They do not show the port today.`,
  )
  return limits
}

import type { Candidate, CandidateFile } from './types'

export const LAST_WITHOUT = 'Last seen without it'
export const FIRST_WITH = 'First seen with it'

function inside(pt: [number, number], poly: [number, number][]) {
  let ins = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) ins = !ins
  }
  return ins
}

export const OTHER_PLACE = { id: 'other', name: 'Other areas' }

export function placeOf(c: Candidate, cands: CandidateFile) {
  const centre: [number, number] = [(c.box[0] + c.box[2]) / 2, (c.box[1] + c.box[3]) / 2]
  return cands.places.find(p => inside(centre, p.polygon)) ?? OTHER_PLACE
}

/** Changes whose time windows overlap, by capture date. */
export function overlaps(a: { b: string; a: string }, b: { b: string; a: string }) {
  return a.b < b.a && b.b < a.a
}
