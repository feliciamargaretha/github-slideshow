import { useEffect, useRef, useState } from 'react'
import type { Candidate, CandidateFile, Capture, Excluded, View } from './types'
import Viewer from './Viewer'
import Overlay from './Overlay'
import { daysBetween, fmtDate, geometryText } from './util'

interface Props {
  frames: Capture[]
  excluded: Excluded[]
  view: View
  setView: (v: View) => void
  cands: CandidateFile
  change?: Candidate
  startId: string
  onOpen: (id: string) => void
  onFrame?: (id: string) => void
  inWindow: (date: string) => boolean
  roleOf: (c: Capture) => string
}

const SPEEDS = [{ label: 'Slow', ms: 2500 }, { label: 'Normal', ms: 1500 }, { label: 'Fast', ms: 800 }]

export default function Player({ frames, excluded, view, setView, cands, change, startId, onOpen, onFrame, inWindow, roleOf }: Props) {
  const startIdx = Math.max(0, frames.findIndex(f => f.id === startId))
  const [idx, setIdx] = useState(startIdx)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [holdGaps, setHoldGaps] = useState(true)
  const timer = useRef<number | undefined>(undefined)

  const i = Math.min(idx, frames.length - 1)
  const f = frames[i]
  const prev = frames[i - 1]
  const next = frames[i + 1]
  const gap = prev ? daysBetween(prev.date, f.date) : 0
  const excludedBetween = prev ? excluded.filter(e => e.date > prev.date && e.date < f.date) : []
  const role = roleOf(f)
  const inWin = inWindow(f.date)

  // Keep frame in range if the list changes
  useEffect(() => { if (idx > frames.length - 1) setIdx(frames.length - 1) }, [frames.length, idx])

  // Keep the timeline below in step with the frame shown
  useEffect(() => { onFrame?.(f.id) }, [f.id, onFrame])

  // Preload the next image so stepping is smooth
  useEffect(() => { if (next) { const im = new Image(); im.src = next.image } }, [next])

  // Automatic play. Long gaps hold the next frame longer, so time does not look even.
  useEffect(() => {
    window.clearTimeout(timer.current)
    if (!playing) return
    if (!next) { setPlaying(false); return }
    const nextGap = daysBetween(f.date, next.date)
    const base = SPEEDS[speed].ms
    const ms = holdGaps ? base * Math.min(4, Math.max(1, nextGap / 15)) : base
    timer.current = window.setTimeout(() => setIdx(n => n + 1), ms)
    return () => window.clearTimeout(timer.current)
  }, [playing, i, speed, holdGaps, next, f.date])

  const go = (n: number) => { setPlaying(false); setIdx(Math.max(0, Math.min(frames.length - 1, n))) }
  const togglePlay = () => {
    if (!playing && !next) setIdx(0)
    setPlaying(p => !p)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'SELECT' || (e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1) }
    else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay() }
  }

  return (
    <div className="player">
      <Viewer
        layers={[{ src: f.image }]}
        alt={`Radar image ${i + 1} of ${frames.length}, ${fmtDate(f.date)}`}
        view={view}
        setView={setView}
        overlay={k => <Overlay k={k} data={cands} only={change} selectedId={change?.id} showArea={!change} />}
        caption={<>
          <strong>Image: {fmtDate(f.date)}.</strong>
          <span className="muted-dark">{i + 1} of {frames.length}</span>
          {role && <span className="tag tag-role">{role}, {change!.id}</span>}
          {inWin && <span className="tag tag-role">Inside change window of {change!.id}</span>}
          {!f.matched_geometry && <span className="tag tag-warn on-dark"><span aria-hidden="true">◇ </span>Different viewing geometry</span>}
        </>}
      >
        <div className={`player-gap${gap > 30 ? ' long' : ''}`} aria-live="polite">
          {prev ? <>
            <strong>+{gap} days</strong> since previous image ({fmtDate(prev.date, false)})
            {excludedBetween.length > 0 && <span className="player-excl"><span aria-hidden="true">✕ </span>{excludedBetween.length} excluded image in between</span>}
          </> : <strong>First image</strong>}
        </div>
      </Viewer>

      <div className="player-controls" role="group" aria-label="Step through images" onKeyDown={onKey}>
        <button type="button" className="pc-btn" onClick={() => go(0)} disabled={i === 0} aria-label="First image">⏮</button>
        <button type="button" className="pc-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous image">◀ Previous</button>
        <button type="button" className="pc-btn pc-play" onClick={togglePlay} aria-pressed={playing}>
          {playing ? 'Pause' : !next ? 'Play again' : 'Play'}
        </button>
        <button type="button" className="pc-btn" onClick={() => go(i + 1)} disabled={!next} aria-label="Next image">Next ▶</button>
        <button type="button" className="pc-btn" onClick={() => go(frames.length - 1)} disabled={!next} aria-label="Last image">⏭</button>

        <ol className="pc-dots" aria-label="Jump to image">
          {frames.map((fr, n) => (
            <li key={fr.id}>
              <button type="button" className={`pc-dot${n === i ? ' on' : ''}${fr.matched_geometry ? '' : ' other'}${roleOf(fr) || inWindow(fr.date) ? ' win' : ''}`}
                onClick={() => go(n)} aria-current={n === i ? 'true' : undefined}
                aria-label={`${fmtDate(fr.date)}${fr.matched_geometry ? '' : ', different viewing geometry'}${roleOf(fr) ? ', ' + roleOf(fr) : ''}`} title={`${fmtDate(fr.date)}: ${geometryText(fr)}`} />
            </li>
          ))}
        </ol>

        <label className="pc-field">Speed
          <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s, n) => <option key={s.label} value={n}>{s.label}</option>)}
          </select>
        </label>
        <label className="pc-field pc-check">
          <input type="checkbox" checked={holdGaps} onChange={e => setHoldGaps(e.target.checked)} />
          Hold longer after long gaps
        </label>
        <button type="button" className="pc-btn" onClick={() => onOpen(f.id)}>Open in Single image</button>
      </div>
      <p className="sr-only">Use left and right arrow keys on the controls to step, space to play or pause.</p>
    </div>
  )
}
