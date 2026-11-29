import type { Candidate, CandidateFile, Capture, View } from './types'
import Viewer from './Viewer'
import Overlay from './Overlay'
import { daysBetween, fmtDate, fmtTime, FIRST_WITH, LAST_WITHOUT } from './util'

interface Props {
  captures: Capture[]
  capById: Record<string, Capture>
  cands: CandidateFile
  change?: Candidate
  pair: [string, string]
  setPair: (p: [string, string]) => void
  view: View
  setView: (v: View) => void
  compareMode: 'side' | 'swipe'
  swipe: number
  setSwipe: (n: number) => void
  onSelectChange: (id: string) => void
}

export default function Compare({ captures, capById, cands, change, pair, setPair, view, setView, compareMode, swipe, setSwipe, onSelectChange }: Props) {
  const [l, r] = [capById[pair[0]], capById[pair[1]]]
  const isChangePair = !!change && pair[0] === change.before && pair[1] === change.after
  const days = Math.abs(daysBetween(l.date, r.date))
  const geoDiffers = l.matched_geometry !== r.matched_geometry || !l.matched_geometry

  const label = (_c: Capture, side: 0 | 1) => {
    if (isChangePair) return side === 0 ? LAST_WITHOUT : FIRST_WITH
    return side === 0 ? 'Left' : 'Right'
  }
  const caption = (c: Capture, side: 0 | 1) => (
    <>
      <strong>{label(c, side)}: {fmtDate(c.date)}</strong> <span className="muted-dark">{fmtTime(c.datetime)}</span>
      {!c.matched_geometry && <span className="tag tag-warn on-dark"><span aria-hidden="true">◇ </span>Different viewing geometry</span>}
    </>
  )
  const overlay = (k: number) => change
    ? <Overlay k={k} data={cands} only={change} selectedId={change.id} showArea={false} />
    : <Overlay k={k} data={cands} onSelect={onSelectChange} />

  const option = (c: Capture) => (
    <option key={c.id} value={c.id}>{fmtDate(c.date)}{c.matched_geometry ? '' : ' (different geometry)'}</option>
  )

  return (
    <div className="compare">
      <div className="compare-pick" role="group" aria-label="Choose two images">
        <label>Left image
          <select value={pair[0]} onChange={e => setPair([e.target.value, pair[1]])}>{captures.map(option)}</select>
        </label>
        <button type="button" className="pc-btn" onClick={() => setPair([pair[1], pair[0]])} aria-label="Swap left and right images">⇄ Swap</button>
        <label>Right image
          <select value={pair[1]} onChange={e => setPair([pair[0], e.target.value])}>{captures.map(option)}</select>
        </label>
        <span className="compare-info">
          {pair[0] === pair[1] ? 'Same image on both sides.' : `${days} days apart.`}
          {geoDiffers && pair[0] !== pair[1] && <span className="warn-text"> Viewing geometry differs, so shapes and shadows will not match.</span>}
        </span>
        {change && !isChangePair && (
          <button type="button" className="pc-btn" onClick={() => setPair([change.before, change.after])}>Back to {change.id} images</button>
        )}
      </div>

      {compareMode === 'side' ? (
        <div className="compare-side">
          <Viewer layers={[{ src: l.image }]} alt={`${label(l, 0)} image, ${fmtDate(l.date)}`} view={view} setView={setView} overlay={overlay} controls={false}
            caption={caption(l, 0)} />
          <Viewer layers={[{ src: r.image }]} alt={`${label(r, 1)} image, ${fmtDate(r.date)}`} view={view} setView={setView} overlay={overlay}
            caption={caption(r, 1)} />
        </div>
      ) : (
        <div className="compare-swipe">
          <Viewer layers={[{ src: l.image }, { src: r.image, swipePct: swipe }]} alt={`Swipe between ${fmtDate(l.date)} and ${fmtDate(r.date)}`}
            view={view} setView={setView} overlay={overlay}
            caption={<><strong>{label(l, 0)}: {fmtDate(l.date)}</strong> left of the line, <strong>{label(r, 1)}: {fmtDate(r.date)}</strong> right of the line.</>}>
            <div className="swipe-line" style={{ left: `${swipe}%` }} aria-hidden="true"><span>{fmtDate(l.date, false)}</span><span>{fmtDate(r.date, false)}</span></div>
          </Viewer>
          <div className="swipe-control">
            <label htmlFor="swipe-range">Swipe position</label>
            <input id="swipe-range" type="range" min={0} max={100} value={swipe} onChange={e => setSwipe(Number(e.target.value))}
              aria-valuetext={`${swipe} percent ${fmtDate(l.date)}, ${100 - swipe} percent ${fmtDate(r.date)}`} />
          </div>
        </div>
      )}
    </div>
  )
}
