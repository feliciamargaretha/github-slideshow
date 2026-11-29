import { Fragment, useState } from 'react'
import type { Candidate, Capture, Excluded, View } from './types'
import { IMG_SIZE } from './Viewer'
import { daysBetween, fmtDate, geometryText } from './util'

const GAP_DAYS = 30
const TILE = 200

interface Props {
  captures: Capture[]
  excluded: Excluded[]
  view: View
  pixelM: number
  change?: Candidate
  selectedId: string
  onOpen: (id: string) => void
}

type Item = { kind: 'cap'; c: Capture } | { kind: 'excluded'; e: Excluded }

export default function Strip({ captures, excluded, view, pixelM, change, selectedId, onOpen }: Props) {
  const [showOther, setShowOther] = useState(false)
  const side = IMG_SIZE / view.zoom
  const x0 = view.cx - side / 2, y0 = view.cy - side / 2
  const s = TILE / side

  const shown = captures.filter(c => c.matched_geometry || showOther)
  const items: Item[] = [
    ...shown.map(c => ({ kind: 'cap' as const, c })),
    ...excluded.map(e => ({ kind: 'excluded' as const, e })),
  ].sort((a, b) => (a.kind === 'cap' ? a.c.date : a.e.date).localeCompare(b.kind === 'cap' ? b.c.date : b.e.date))
  const dateOf = (i: Item) => (i.kind === 'cap' ? i.c.date : i.e.date)
  const hiddenOther = captures.length - captures.filter(c => c.matched_geometry).length

  return (
    <div className="strip">
      <div className="strip-bar">
        <p>
          <strong>Same area on every date, oldest first.</strong>{' '}
          <span className="muted-dark">Area in view is about {Math.round(side * pixelM)} m across. Pan or zoom in Single image to change it.</span>
        </p>
        <label className="strip-toggle">
          <input type="checkbox" checked={showOther} onChange={e => setShowOther(e.target.checked)} />
          Include {hiddenOther} images with different viewing geometry
        </label>
      </div>
      <ol className="strip-grid" aria-label="Images in date order">
        {items.map((it, i) => {
          const prev = items[i - 1]
          const gap = prev ? daysBetween(dateOf(prev), dateOf(it)) : 0
          const gapEl = gap > GAP_DAYS && (
            <li className="strip-gap" aria-label={`${gap} days with no image shown`}>
              <span>{gap} days</span><span>no image</span>
            </li>
          )
          if (it.kind === 'excluded') {
            return (
              <Fragment key={it.e.date}>
                {gapEl}
                <li className="strip-excluded">
                  <p className="strip-date">{fmtDate(it.e.date)}</p>
                  <p><span aria-hidden="true">✕ </span>Excluded</p>
                  <p className="small">{it.e.reason.split('.')[0]}.</p>
                </li>
              </Fragment>
            )
          }
          const c = it.c
          const role = change ? (c.id === change.before ? 'Before' : c.id === change.after ? 'After' : '') : ''
          return (
            <Fragment key={c.id}>
              {gapEl}
              <li>
                <button
                  type="button"
                  className={`strip-tile${c.id === selectedId ? ' selected' : ''}${role ? ' ba' : ''}`}
                  onClick={() => onOpen(c.id)}
                  aria-label={`${fmtDate(c.date)}. ${c.matched_geometry ? 'Matched' : 'Different'} viewing geometry.${role ? ' ' + role + ' image of ' + change!.id + '.' : ''} Open as single image.`}
                  title={geometryText(c)}
                >
                  <span className="strip-img" style={{ width: TILE, height: TILE }}>
                    <img src={c.image} alt="" loading="lazy" draggable={false}
                      style={{ width: IMG_SIZE * s, height: IMG_SIZE * s, left: -x0 * s, top: -y0 * s }} />
                    {change && (
                      <span className="strip-box" style={{
                        left: (change.box[0] - x0) * s, top: (change.box[1] - y0) * s,
                        width: (change.box[2] - change.box[0]) * s, height: (change.box[3] - change.box[1]) * s,
                      }} />
                    )}
                    {role && <span className="strip-role">{role}</span>}
                  </span>
                  <span className="strip-label">
                    <span aria-hidden="true" className={c.matched_geometry ? 'g-matched' : 'g-other'} />
                    <span className="strip-date">{fmtDate(c.date)}</span>
                    {!c.matched_geometry && <span className="strip-geo">Different geometry</span>}
                  </span>
                </button>
              </li>
            </Fragment>
          )
        })}
      </ol>
    </div>
  )
}
