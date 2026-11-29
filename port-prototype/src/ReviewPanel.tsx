import type { ReactNode } from 'react'
import type { Candidate, CandidateFile, Capture, Decision, Review } from './types'
import { ShapeIcon } from './Overlay'
import { decisionLabel } from './ChangeList'
import { daysBetween, fmtDate, FIRST_WITH, geometryText, LAST_WITHOUT, overlaps, placeOf } from './util'

const CAUSES = ['Unknown', 'Normal port operations', 'Construction or works', 'Weather or sea state', 'Equipment or vessel problem', 'Other, see note']

interface Props {
  change: Candidate
  capById: Record<string, Capture>
  cands: CandidateFile
  review: Review
  onChange: (p: Partial<Review>) => void
  onClose: () => void
  onShowCapture: (id: string) => void
  onThroughTime: () => void
  onSelectChange: (id: string) => void
  context?: ReactNode
}

export default function ReviewPanel({ change, capById, cands, review, onChange, onClose, onShowCapture, onThroughTime, onSelectChange, context }: Props) {
  const b = capById[change.before], a = capById[change.after]
  const group = cands.groups.find(g => g.id === change.group)
  const place = placeOf(change, cands)
  const days = daysBetween(b.date, a.date)
  const win = (c: Candidate) => ({ b: capById[c.before].date, a: capById[c.after].date })
  const related = cands.candidates.filter(c => c.id !== change.id && overlaps(win(c), win(change)))
  const samePlace = cands.candidates.filter(c => c.id !== change.id && placeOf(c, cands).id === place.id)
  const decisions: { d: Decision; icon: string; label: string }[] = [
    { d: 'confirmed', icon: '✓', label: 'Confirm' },
    { d: 'rejected', icon: '✕', label: 'Reject' },
    { d: 'unsure', icon: '?', label: 'Unsure' },
  ]
  const shapeOf = (c: Candidate) => cands.groups.find(g => g.id === c.group)?.shape ?? 'circle'
  const relItem = (c: Candidate) => (
    <li key={c.id}>
      <button type="button" className="link-btn rel-btn" onClick={() => onSelectChange(c.id)}>
        <ShapeIcon shape={shapeOf(c)} size={11} /> <span className="mono">{c.id}</span> {c.kind}, {placeOf(c, cands).name}
      </button>
      <span className="small muted"> {fmtDate(capById[c.before].date, false)} to {fmtDate(capById[c.after].date)}</span>
    </li>
  )

  return (
    <div className="review-inner">
      <div className="review-head">
        <p className="eyebrow">{group && <ShapeIcon shape={group.shape} size={12} />} {group?.label}</p>
        <h2><span className="mono">{change.id}</span> {change.title}</h2>
        <button type="button" className="btn btn-small" onClick={onClose}>Close</button>
      </div>
      <p className="tag tag-example">Manually prepared example, not verified</p>
      <p className="small"><strong>Place:</strong> {place.name}{change.object_label && <> · <strong>Object:</strong> {change.object_label}</>}</p>

      <section>
        <h3>What is seen</h3>
        <p>{change.seen}</p>
      </section>

      <section className="ba-dates">
        <div>
          <h3>{LAST_WITHOUT}</h3>
          <p>{fmtDate(b.date)}</p>
          <p className="small muted">{geometryText(b)}</p>
          <button type="button" className="link-btn" onClick={() => onShowCapture(b.id)}>Show as single image</button>
        </div>
        <div>
          <h3>{FIRST_WITH}</h3>
          <p>{fmtDate(a.date)}</p>
          <p className="small muted">{geometryText(a)}</p>
          <button type="button" className="link-btn" onClick={() => onShowCapture(a.id)}>Show as single image</button>
        </div>
      </section>

      <section>
        <h3>When it could have happened</h3>
        <p>Between {fmtDate(b.date)} and {fmtDate(a.date)}. That is a window of {days} days with no matched image in between.</p>
        <p className="small muted">{change.window_note}</p>
        <button type="button" className="btn btn-small btn-block" onClick={onThroughTime}>See this place through time</button>
        <p className="small muted">Steps through the images around this change, three before and three after.</p>
      </section>

      <section>
        <h3>Other changes in the same window</h3>
        {related.length ? <ul className="rel-list">{related.map(relItem)}</ul> : <p className="small muted">None among the candidates. That does not mean nothing else changed.</p>}
      </section>

      {samePlace.length > 0 && (
        <section>
          <h3>Other changes at this place</h3>
          <ul className="rel-list">{samePlace.map(relItem)}</ul>
        </section>
      )}

      {context}

      <section>
        <h3>Check other sources for this window</h3>
        <p className="small muted">These are not linked to this change. Use them to narrow the window or find a cause, and record what you find in the note with its source.</p>
        <ul className="src-list">
          <li><a href="https://www.navcen.uscg.gov/local-notices-to-mariners" target="_blank" rel="noreferrer">Coast Guard local notices to mariners</a><span className="small muted"> District 11. Look for works, closures or obstructions near this place.</span></li>
          <li><a href="https://www.ncei.noaa.gov/cdo-web/" target="_blank" rel="noreferrer">NOAA daily weather records</a><span className="small muted"> Long Beach Airport station. Look for storms or strong wind in the window.</span></li>
          <li><a href="https://polb.com/business/port-statistics/" target="_blank" rel="noreferrer">Port of Long Beach statistics</a> and <a href="https://www.portoflosangeles.org/business/statistics/container-statistics" target="_blank" rel="noreferrer">Port of Los Angeles statistics</a><span className="small muted"> Monthly cargo volumes, as background only.</span></li>
          <li><a href="https://browser.dataspace.copernicus.eu/" target="_blank" rel="noreferrer">Copernicus Browser</a><span className="small muted"> Free Sentinel‑1 radar images about every 6 days. Can narrow the window for large objects.</span></li>
        </ul>
      </section>

      <section>
        <label htmlFor="cause" className="field-label">Cause</label>
        <select id="cause" value={review.cause || 'Unknown'} onChange={e => onChange({ cause: e.target.value })}>
          {CAUSES.map(c => <option key={c}>{c}</option>)}
        </select>
        <p className="small muted">The images do not show causes. Keep Unknown unless you have another source.</p>
      </section>
      <section>
        <h3 id="decision-h">Your decision</h3>
        <div className="decisions" role="group" aria-labelledby="decision-h">
          {decisions.map(x => (
            <button key={x.d} type="button" className={`decision ${x.d}`} aria-pressed={review.decision === x.d}
              onClick={() => onChange({ decision: review.decision === x.d ? undefined : x.d })}>
              <span aria-hidden="true">{x.icon}</span> {x.label}
            </button>
          ))}
        </div>
      </section>
      <section>
        <label htmlFor="note" className="field-label">Note</label>
        <textarea id="note" rows={4} value={review.note} placeholder="What did you see, and what would confirm it? Name any source you used."
          onChange={e => onChange({ note: e.target.value })} />
        <p className="small muted" role="status">{review.decision ? `Saved as ${decisionLabel(review.decision).text}. It ${review.decision === 'rejected' ? 'stays out of' : 'appears in'} the report.` : 'Not reviewed yet.'}</p>
      </section>
    </div>
  )
}
