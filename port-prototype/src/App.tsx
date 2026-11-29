import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Candidate, CandidateFile, Capture, CaptureFile, Decision, Review, View } from './types'
import { captureId, dataLimits, daysBetween, fmtDate, fmtTime, geometryText } from './util'
import Viewer, { IMG_SIZE, viewForBox } from './Viewer'
import Overlay, { ShapeIcon } from './Overlay'
import Timeline from './Timeline'
import Report from './Report'
import Strip from './Strip'

const STORE_KEY = 'port-review-decisions-v1'
const CAUSES = ['Unknown', 'Normal port operations', 'Construction or works', 'Weather or sea state', 'Equipment or vessel problem', 'Other, see note']
const FULL: View = { zoom: 1, cx: IMG_SIZE / 2, cy: IMG_SIZE / 2 }

function loadReviews(): Record<string, Review> {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') } catch { return {} }
}

export default function App() {
  const [meta, setMeta] = useState<CaptureFile | null>(null)
  const [cands, setCands] = useState<CandidateFile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([fetch('data/captures.json').then(r => r.json()), fetch('data/candidates.json').then(r => r.json())])
      .then(([m, c]: [CaptureFile, CandidateFile]) => {
        m.captures.forEach(cap => { cap.id = captureId(cap.datetime) })
        setMeta(m); setCands(c)
      })
      .catch(() => setError('The image list could not be loaded. Check that the data folder was published with the page.'))
  }, [])

  if (error) return <main className="fatal" role="alert">{error}</main>
  if (!meta || !cands) return <main className="fatal" role="status">Loading port data</main>
  return <Workspace meta={meta} cands={cands} />
}

function Workspace({ meta, cands }: { meta: CaptureFile; cands: CandidateFile }) {
  const caps = meta.captures
  const capById = useMemo(() => Object.fromEntries(caps.map(c => [c.id, c])), [caps])
  const [captureSel, setCaptureSel] = useState(caps.find(c => c.matched_geometry)?.id ?? caps[0].id)
  const [changeSel, setChangeSel] = useState<string | undefined>()
  const [mode, setMode] = useState<'single' | 'compare' | 'strip'>('single')
  const [compareMode, setCompareMode] = useState<'side' | 'swipe'>('side')
  const [swipe, setSwipe] = useState(50)
  const [view, setView] = useState<View>(FULL)
  const [reviews, setReviews] = useState<Record<string, Review>>(loadReviews)
  const [showLimits, setShowLimits] = useState(false)
  const [showReport, setShowReport] = useState(false)

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(reviews)) } catch { /* storage unavailable */ } }, [reviews])

  const limits = useMemo(() => dataLimits(meta), [meta])
  const capture = capById[captureSel]
  const change = cands.candidates.find(c => c.id === changeSel)
  const first = caps[0].date, last = caps[caps.length - 1].date
  const matchedCount = caps.filter(c => c.matched_geometry).length

  const selectChange = useCallback((id: string) => {
    const c = cands.candidates.find(x => x.id === id)
    if (!c) return
    setChangeSel(id)
    setMode('compare')
    setView(viewForBox(c.box))
  }, [cands])

  const closeChange = () => { setChangeSel(undefined); if (mode === 'compare') setMode('single') }
  const review = (id: string): Review => reviews[id] ?? { cause: 'Unknown', note: '' }
  const updateReview = (id: string, patch: Partial<Review>) => setReviews(r => ({ ...r, [id]: { ...review(id), ...patch } }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (showReport) setShowReport(false); else if (showLimits) setShowLimits(false) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showReport, showLimits])

  return (
    <div className={`app${change ? ' with-review' : ''}`}>
      <header className="app-header">
        <div className="hd-title">
          <h1>{meta.port.replace(', California, United States', '')}</h1>
          <p className="muted">California, United States</p>
        </div>
        <dl className="hd-facts">
          <div><dt>Period</dt><dd>{fmtDate(first)} to {fmtDate(last)}</dd></div>
          <div><dt>Sensor</dt><dd>Umbra spotlight radar, X band</dd></div>
          <div><dt>Images</dt><dd>{caps.length} used, {matchedCount} with matched geometry, {meta.excluded.length} excluded</dd></div>
        </dl>
        <div className="hd-actions">
          <div className="limits-wrap">
            <button type="button" className="btn btn-warn" aria-expanded={showLimits} aria-controls="limits-panel" onClick={() => setShowLimits(s => !s)}>
              <span aria-hidden="true">⚠</span> Data limits ({limits.length})
            </button>
            {showLimits && (
              <div id="limits-panel" className="limits-panel" role="region" aria-label="Data limits">
                <h2>What these images can and cannot tell you</h2>
                <ul className="limits">{limits.map(l => <li key={l}>{l}</li>)}</ul>
                <button type="button" className="btn" onClick={() => setShowLimits(false)}>Close</button>
              </div>
            )}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setShowReport(true)}>Open report</button>
        </div>
      </header>

      <aside className="changes" aria-label="Candidate changes">
        <ChangeList cands={cands} capById={capById} reviews={reviews} selected={changeSel} onSelect={selectChange} />
      </aside>

      <main className="center">
        <div className="stage-bar">
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>Single image</button>
            <button type="button" aria-pressed={mode === 'compare'} disabled={!change} onClick={() => setMode('compare')}
              title={change ? undefined : 'Select a candidate change first'}>Before and after</button>
            <button type="button" aria-pressed={mode === 'strip'} onClick={() => setMode('strip')}>Through time</button>
          </div>
          {mode === 'compare' && change && (
            <div className="seg" role="group" aria-label="Comparison mode">
              <button type="button" aria-pressed={compareMode === 'side'} onClick={() => setCompareMode('side')}>Side by side</button>
              <button type="button" aria-pressed={compareMode === 'swipe'} onClick={() => setCompareMode('swipe')}>Swipe</button>
            </div>
          )}
          <p className="stage-hint muted">{mode === 'strip' ? 'Step through dates or select one to open it.' : 'Drag to pan. Scroll or use + and − to zoom.'}</p>
        </div>

        <div className="stage">
          {mode === 'strip' ? (
            <Strip captures={caps} excluded={meta.excluded} view={view} setView={setView} cands={cands} pixelM={meta.grid.pixel_m} change={change}
              selectedId={captureSel} onOpen={id => { setCaptureSel(id); setMode('single') }} onFrame={setCaptureSel} />
          ) : mode === 'single' || !change ? (
            <Viewer
              layers={[{ src: capture.image }]}
              alt={`Radar image from ${fmtDate(capture.date)}`}
              view={view}
              setView={setView}
              overlay={k => <Overlay k={k} data={cands} selectedId={changeSel} onSelect={selectChange} />}
              caption={<>
                <strong>Image: {fmtDate(capture.date)}.</strong> Markers show changes from {fmtDate(first)} to {fmtDate(last)}.
                {!capture.matched_geometry && <span className="tag tag-warn on-dark"><span aria-hidden="true">◇ </span>Different viewing geometry</span>}
                <span className="tag on-dark">Manually prepared example, not verified</span>
              </>}
            >
              {change && <VisibilityNotice change={change} capture={capture} capById={capById}
                onCompare={() => setMode('compare')} onShow={id => setCaptureSel(id)} />}
            </Viewer>
          ) : (
            <Compare change={change} capById={capById} cands={cands} view={view} setView={setView}
              compareMode={compareMode} swipe={swipe} setSwipe={setSwipe} />
          )}
        </div>

        <Timeline captures={caps} excluded={meta.excluded} selectedId={captureSel}
          onSelect={id => { setCaptureSel(id); setMode('single') }} change={change} />

        <footer className="attribution">
          <span className="attribution-text">{meta.attribution}</span>
          <span className="muted"> Imagery by {meta.producer} Licensed <a href={meta.licence_url} target="_blank" rel="noreferrer">{meta.licence}</a>. Processed for this prototype.</span>
        </footer>
      </main>

      {change && (
        <aside className="review" aria-label={`Review ${change.id}`}>
          <ReviewPanel change={change} capById={capById} cands={cands} review={review(change.id)}
            onChange={p => updateReview(change.id, p)} onClose={closeChange}
            onShowCapture={id => { setCaptureSel(id); setMode('single') }} />
        </aside>
      )}

      <p className="narrow-note" role="note">This prototype is designed for desktop screens 1280 pixels wide or more.</p>
      {showReport && <Report meta={meta} cands={cands} reviews={reviews} limits={limits} onClose={() => setShowReport(false)} />}
    </div>
  )
}

function decisionLabel(d?: Decision) {
  if (d === 'confirmed') return { icon: '✓', text: 'Confirmed' }
  if (d === 'rejected') return { icon: '✕', text: 'Rejected' }
  if (d === 'unsure') return { icon: '?', text: 'Unsure' }
  return { icon: '○', text: 'Not reviewed' }
}

function ChangeList({ cands, capById, reviews, selected, onSelect }: {
  cands: CandidateFile; capById: Record<string, Capture>; reviews: Record<string, Review>; selected?: string; onSelect: (id: string) => void
}) {
  const sug = cands.suggested_first && cands.candidates.find(c => c.id === cands.suggested_first!.id)
  return (
    <div className="changes-inner">
      <div className="changes-head">
        <h2>Candidate changes</h2>
        <p className="tag tag-example">Manually prepared example, not verified</p>
        <p className="muted small">{cands.candidates.length} candidates in {cands.groups.length} groups. {cands.prepared_by}</p>
      </div>
      {sug && (
        <section className="suggest" aria-label="Suggested first review">
          <h3>Suggested first review</h3>
          <button type="button" className="suggest-btn" onClick={() => onSelect(sug.id)} aria-pressed={selected === sug.id}>
            <span className="mono">{sug.id}</span> {sug.title}
          </button>
          <p className="small"><strong>Why:</strong> {cands.suggested_first!.reason}</p>
        </section>
      )}
      {cands.groups.map(g => {
        const items = cands.candidates.filter(c => c.group === g.id)
        return (
          <section key={g.id} className="group" aria-labelledby={`grp-${g.id}`}>
            <h3 id={`grp-${g.id}`}><ShapeIcon shape={g.shape} /> {g.label} <span className="count">{items.length}</span></h3>
            <ul>
              {items.map(c => {
                const d = decisionLabel(reviews[c.id]?.decision)
                const b = capById[c.before]?.date, a = capById[c.after]?.date
                return (
                  <li key={c.id}>
                    <button type="button" className="change-item" aria-pressed={selected === c.id} onClick={() => onSelect(c.id)}>
                      <span className="ci-top"><span className="mono ci-id">{c.id}</span><span className="ci-title">{c.title}</span></span>
                      <span className="ci-meta">
                        <span>{b && a ? `${fmtDate(b, false)} to ${fmtDate(a)}` : ''}</span>
                        <span className={`decision-chip ${reviews[c.id]?.decision ?? 'none'}`}><span aria-hidden="true">{d.icon}</span> {d.text}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function VisibilityNotice({ change, capture, capById, onCompare, onShow }: {
  change: Candidate; capture: Capture; capById: Record<string, Capture>; onCompare: () => void; onShow: (id: string) => void
}) {
  const visible = change.visible_in.includes(capture.id)
  const after = capById[change.after], before = capById[change.before]
  return (
    <div className={`notice ${visible ? 'notice-ok' : 'notice-warn'}`} role="status">
      {visible ? (
        <p><strong>{change.id} is visible in this image.</strong></p>
      ) : (
        <>
          <p><strong>{change.id} is not visible in the image from {fmtDate(capture.date)}.</strong> Use its before and after images instead.</p>
          <div className="notice-actions">
            <button type="button" className="btn btn-small" onClick={onCompare}>Compare before and after</button>
            <button type="button" className="btn btn-small" onClick={() => onShow(before.id)}>Show before ({fmtDate(before.date, false)})</button>
            <button type="button" className="btn btn-small" onClick={() => onShow(after.id)}>Show after ({fmtDate(after.date, false)})</button>
          </div>
        </>
      )}
    </div>
  )
}

function Compare({ change, capById, cands, view, setView, compareMode, swipe, setSwipe }: {
  change: Candidate; capById: Record<string, Capture>; cands: CandidateFile; view: View; setView: (v: View) => void
  compareMode: 'side' | 'swipe'; swipe: number; setSwipe: (n: number) => void
}) {
  const b = capById[change.before], a = capById[change.after]
  const overlay = (k: number) => <Overlay k={k} data={cands} only={change} selectedId={change.id} showArea={false} />
  if (compareMode === 'side') {
    return (
      <div className="compare-side">
        <Viewer layers={[{ src: b.image }]} alt={`Before image, ${fmtDate(b.date)}`} view={view} setView={setView} overlay={overlay} controls={false}
          caption={<><strong>Before: {fmtDate(b.date)}</strong> <span className="muted-dark">{fmtTime(b.datetime)}</span></>} />
        <Viewer layers={[{ src: a.image }]} alt={`After image, ${fmtDate(a.date)}`} view={view} setView={setView} overlay={overlay}
          caption={<><strong>After: {fmtDate(a.date)}</strong> <span className="muted-dark">{fmtTime(a.datetime)}</span></>} />
      </div>
    )
  }
  return (
    <div className="compare-swipe">
      <Viewer layers={[{ src: b.image }, { src: a.image, swipePct: swipe }]} alt={`Swipe between before ${fmtDate(b.date)} and after ${fmtDate(a.date)}`}
        view={view} setView={setView} overlay={overlay}
        caption={<><strong>Before: {fmtDate(b.date)}</strong> on the left, <strong>after: {fmtDate(a.date)}</strong> on the right of the line.</>}>
        <div className="swipe-line" style={{ left: `${swipe}%` }} aria-hidden="true"><span>Before</span><span>After</span></div>
      </Viewer>
      <div className="swipe-control">
        <label htmlFor="swipe-range">Swipe position</label>
        <input id="swipe-range" type="range" min={0} max={100} value={swipe} onChange={e => setSwipe(Number(e.target.value))}
          aria-valuetext={`${swipe} percent before, ${100 - swipe} percent after`} />
      </div>
    </div>
  )
}

function ReviewPanel({ change, capById, cands, review, onChange, onClose, onShowCapture }: {
  change: Candidate; capById: Record<string, Capture>; cands: CandidateFile; review: Review
  onChange: (p: Partial<Review>) => void; onClose: () => void; onShowCapture: (id: string) => void
}) {
  const b = capById[change.before], a = capById[change.after]
  const group = cands.groups.find(g => g.id === change.group)
  const days = daysBetween(b.date, a.date)
  const decisions: { d: Decision; icon: string; label: string }[] = [
    { d: 'confirmed', icon: '✓', label: 'Confirm' },
    { d: 'rejected', icon: '✕', label: 'Reject' },
    { d: 'unsure', icon: '?', label: 'Unsure' },
  ]
  return (
    <div className="review-inner">
      <div className="review-head">
        <p className="eyebrow">{group && <ShapeIcon shape={group.shape} size={12} />} {group?.label}</p>
        <h2><span className="mono">{change.id}</span> {change.title}</h2>
        <button type="button" className="btn btn-small" onClick={onClose}>Close</button>
      </div>
      <p className="tag tag-example">Manually prepared example, not verified</p>
      {change.object_label && <p className="small"><strong>Object:</strong> {change.object_label}</p>}
      <section>
        <h3>What is seen</h3>
        <p>{change.seen}</p>
      </section>
      <section className="ba-dates">
        <div>
          <h3>Before</h3>
          <p>{fmtDate(b.date)}</p>
          <p className="small muted">{geometryText(b)}</p>
          <button type="button" className="link-btn" onClick={() => onShowCapture(b.id)}>Show as single image</button>
        </div>
        <div>
          <h3>After</h3>
          <p>{fmtDate(a.date)}</p>
          <p className="small muted">{geometryText(a)}</p>
          <button type="button" className="link-btn" onClick={() => onShowCapture(a.id)}>Show as single image</button>
        </div>
      </section>
      <section>
        <h3>When it could have happened</h3>
        <p>Between {fmtDate(b.date)} and {fmtDate(a.date)}. That is a window of {days} days with no matched image in between.</p>
        <p className="small muted">{change.window_note}</p>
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
        <textarea id="note" rows={4} value={review.note} placeholder="What did you see, and what would confirm it?"
          onChange={e => onChange({ note: e.target.value })} />
        <p className="small muted" role="status">{review.decision ? `Saved as ${decisionLabel(review.decision).text}. It ${review.decision === 'rejected' ? 'stays out of' : 'appears in'} the report.` : 'Not reviewed yet.'}</p>
      </section>
    </div>
  )
}
