import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CandidateFile, CaptureFile, Review, View } from './types'
import { captureId, dataLimits, fmtDate } from './util'
import Viewer, { IMG_SIZE, viewForBox } from './Viewer'
import Overlay from './Overlay'
import Timeline from './Timeline'
import Report from './Report'
import Strip from './Strip'
import ChangeList from './ChangeList'
import ReviewPanel from './ReviewPanel'
import Compare from './Compare'
import VisibilityNotice from './VisibilityNotice'
import ContextPanel from './ContextPanel'
import ContextForm from './ContextForm'
import type { AnalystEvent, ContextFile, TrackEvent } from './context'
import { loadContextState, saveContextState, VERSIONS } from './context'

const STORE_KEY = 'port-review-decisions-v1'
const FULL: View = { zoom: 1, cx: IMG_SIZE / 2, cy: IMG_SIZE / 2 }

function loadReviews(): Record<string, Review> {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') } catch { return {} }
}

export default function App() {
  const [meta, setMeta] = useState<CaptureFile | null>(null)
  const [cands, setCands] = useState<CandidateFile | null>(null)
  const [ctx, setCtx] = useState<ContextFile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([fetch('data/captures.json').then(r => r.json()), fetch('data/candidates.json').then(r => r.json())])
      .then(([m, c]: [CaptureFile, CandidateFile]) => {
        m.captures.forEach(cap => { cap.id = captureId(cap.datetime) })
        setMeta(m); setCands(c)
      })
      .then(() => fetch('data/context.json').then(r => r.json()).then(setCtx).catch(() => setCtx(null)))
      .catch(() => setError('The image list could not be loaded. Check that the data folder was published with the page.'))
  }, [])

  if (error) return <main className="fatal" role="alert">{error}</main>
  if (!meta || !cands) return <main className="fatal" role="status">Loading port data</main>
  return <Workspace meta={meta} cands={cands} ctx={ctx} />
}

export type Mode = 'single' | 'compare' | 'strip'

function Workspace({ meta, cands, ctx }: { meta: CaptureFile; cands: CandidateFile; ctx: ContextFile | null }) {
  const caps = meta.captures
  const matched = useMemo(() => caps.filter(c => c.matched_geometry), [caps])
  const capById = useMemo(() => Object.fromEntries(caps.map(c => [c.id, c])), [caps])
  const [captureSel, setCaptureSel] = useState(matched[0]?.id ?? caps[0].id)
  const [changeSel, setChangeSel] = useState<string | undefined>()
  const [mode, setMode] = useState<Mode>('single')
  const [compareMode, setCompareMode] = useState<'side' | 'swipe'>('side')
  const [pair, setPair] = useState<[string, string]>([matched[0].id, matched[1].id])
  const [swipe, setSwipe] = useState(50)
  const [view, setView] = useState<View>(FULL)
  const [stripLayout, setStripLayout] = useState<'grid' | 'player'>('grid')
  const [aroundOnly, setAroundOnly] = useState(false)
  const [reviews, setReviews] = useState<Record<string, Review>>(loadReviews)
  const [showLimits, setShowLimits] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [ctxState, setCtxState] = useState(loadContextState)
  const [formFor, setFormFor] = useState<{ start: string; end: string; change?: string } | null>(null)
  useEffect(() => saveContextState(ctxState), [ctxState])
  const version = ctxState.version
  const setSuggestion = (id: string, v: 'added' | 'dismissed' | undefined) =>
    setCtxState(s => { const next = { ...s.suggestions }; if (v) next[id] = v; else delete next[id]; return { ...s, suggestions: next } })
  const addEvent = (e: AnalystEvent) => { setCtxState(s => ({ ...s, events: [...s.events, e] })); setFormFor(null) }
  const deleteEvent = (id: string) => setCtxState(s => ({ ...s, events: s.events.filter(e => e.id !== id) }))

  // What the context track on the timeline shows, per test version
  const track: TrackEvent[] = !ctx ? [] : version === 'automatic'
    ? ctx.alerts.map(a => ({ id: a.id, start: a.start, end: a.end, label: a.type, source: a.source, url: a.url, origin: 'feed' as const }))
    : version === 'suggested'
      ? ctx.alerts.filter(a => ctxState.suggestions[a.id] === 'added').map(a => ({ id: a.id, start: a.start, end: a.end, label: a.type, source: a.source, url: a.url, origin: 'accepted' as const }))
      : ctxState.events.map(e => ({ id: e.id, start: e.start, end: e.end, label: e.what, source: e.source, origin: 'analyst' as const }))

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(reviews)) } catch { /* storage unavailable */ } }, [reviews])

  const limits = useMemo(() => dataLimits(meta), [meta])
  const capture = capById[captureSel]
  const change = cands.candidates.find(c => c.id === changeSel)
  const first = caps[0].date, last = caps[caps.length - 1].date

  const selectChange = useCallback((id: string) => {
    const c = cands.candidates.find(x => x.id === id)
    if (!c) return
    setChangeSel(id)
    setPair([c.before, c.after])
    setAroundOnly(false)
    setMode('compare')
    setView(viewForBox(c.box))
  }, [cands])

  const openCompare = () => {
    if (!change) {
      // Compare the image in view with the next matched image
      const i = matched.findIndex(c => c.id === captureSel)
      const a = i >= 0 ? matched[i] : matched[0]
      const b = matched[Math.min(matched.length - 1, (i >= 0 ? i : 0) + 1)]
      setPair(a.id === b.id ? [matched[matched.length - 2].id, a.id] : [a.id, b.id])
    }
    setMode('compare')
  }

  const placeThroughTime = () => {
    if (!change) return
    setView(viewForBox(change.box))
    setAroundOnly(true)
    setStripLayout('player')
    setMode('strip')
  }

  const closeChange = () => { setChangeSel(undefined); setAroundOnly(false) }
  const review = (id: string): Review => reviews[id] ?? { cause: 'Unknown', note: '' }
  const updateReview = (id: string, patch: Partial<Review>) => setReviews(r => ({ ...r, [id]: { ...review(id), ...patch } }))
  const showSingle = (id: string) => { setCaptureSel(id); setMode('single') }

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
          <div><dt>Images</dt><dd>{caps.length} used, {matched.length} with matched geometry, {meta.excluded.length} excluded</dd></div>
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
        <ChangeList cands={cands} capById={capById} matched={matched} reviews={reviews} selected={changeSel} onSelect={selectChange} />
      </aside>

      <main className="center">
        <div className="stage-bar">
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>Single image</button>
            <button type="button" aria-pressed={mode === 'compare'} onClick={openCompare}>Compare two images</button>
            <button type="button" aria-pressed={mode === 'strip'} onClick={() => setMode('strip')}>Through time</button>
          </div>
          {mode === 'compare' && (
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
              layout={stripLayout} setLayout={setStripLayout} aroundOnly={aroundOnly} setAroundOnly={setAroundOnly}
              selectedId={captureSel} onOpen={showSingle} onFrame={setCaptureSel} />
          ) : mode === 'single' ? (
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
                onCompare={() => { setPair([change.before, change.after]); setMode('compare') }} onShow={id => setCaptureSel(id)} />}
            </Viewer>
          ) : (
            <Compare captures={caps} capById={capById} cands={cands} change={change} pair={pair} setPair={setPair}
              view={view} setView={setView} compareMode={compareMode} swipe={swipe} setSwipe={setSwipe} onSelectChange={selectChange} />
          )}
        </div>

        <Timeline captures={caps} excluded={meta.excluded} selectedId={captureSel} onSelect={showSingle}
          change={change} cands={cands} reviews={reviews} onSelectChange={selectChange}
          context={ctx ? { version, switcher: (
            <label className="test-switch" title={VERSIONS.find(v => v.id === version)?.hint}>
              <span className="test-tag">Test version</span>
              <span className="sr-only">Context events version</span>
              <select value={version} onChange={e => setCtxState(s => ({ ...s, version: e.target.value as typeof version }))}>
                {VERSIONS.map(v => <option key={v.id} value={v.id}>Context: {v.label}</option>)}
              </select>
            </label>
            ), events: track, onAdd: version === 'analyst' ? () => setFormFor({ start: caps[0].date, end: '' }) : undefined } : undefined} />

        <footer className="attribution">
          <span className="attribution-text">{meta.attribution}</span>
          <span className="muted"> Imagery by {meta.producer} Licensed <a href={meta.licence_url} target="_blank" rel="noreferrer">{meta.licence}</a>. Processed for this prototype.</span>
        </footer>
      </main>

      {change && (
        <aside className="review" aria-label={`Review ${change.id}`}>
          <ReviewPanel change={change} capById={capById} cands={cands} review={review(change.id)}
            onChange={p => updateReview(change.id, p)} onClose={closeChange}
            onShowCapture={showSingle} onThroughTime={placeThroughTime} onSelectChange={selectChange}
            context={ctx ? (
              <ContextPanel version={version} ctx={ctx} change={change} from={capById[change.before].date} to={capById[change.after].date}
                events={ctxState.events} suggestions={ctxState.suggestions} setSuggestion={setSuggestion}
                onAddEvent={() => setFormFor({ start: capById[change.before].date, end: capById[change.after].date, change: change.id })}
                onDeleteEvent={deleteEvent} />
            ) : undefined} />
        </aside>
      )}

      <p className="narrow-note" role="note">This prototype is designed for desktop screens 1280 pixels wide or more.</p>
      {showReport && <Report meta={meta} cands={cands} reviews={reviews} limits={limits} onClose={() => setShowReport(false)}
        context={ctx ? { version, events: track, fetched: ctx.fetched } : undefined} />}
      {formFor && <ContextForm min={caps[0].date} max={caps[caps.length - 1].date} initial={formFor} candidates={cands.candidates}
        onSave={addEvent} onCancel={() => setFormFor(null)} />}
    </div>
  )
}
