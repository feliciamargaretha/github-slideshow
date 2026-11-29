import { useEffect, useRef, useState } from 'react'
import type { Candidate, CandidateFile, Capture, Excluded, Review } from './types'
import type { ContextVersion, TrackEvent } from './context'
import { ShapeIcon } from './Overlay'
import { daysBetween, fmtDate, FIRST_WITH, geometryText, LAST_WITHOUT, monthName, placeOf, toDate } from './util'

interface Props {
  captures: Capture[]
  excluded: Excluded[]
  selectedId: string
  onSelect: (id: string) => void
  change?: Candidate
  cands: CandidateFile
  reviews: Record<string, Review>
  onSelectChange: (id: string) => void
  context?: { version: ContextVersion; switcher?: React.ReactNode; events: TrackEvent[]; onAdd?: () => void }
}

const GAP_DAYS = 30

export default function Timeline({ captures, excluded, selectedId, onSelect, change, cands, reviews, onSelectChange, context }: Props) {
  const first = toDate(captures[0].date)
  const last = toDate(captures[captures.length - 1].date)
  const start = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1))
  const end = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1))
  const span = end.getTime() - start.getTime()
  const pct = (iso: string) => ((toDate(iso).getTime() - start.getTime()) / span) * 100
  const capById = Object.fromEntries(captures.map(c => [c.id, c]))

  const months: { label: string; left: number }[] = []
  for (let d = new Date(start); d < end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    months.push({ label: monthName(d.getUTCMonth()) + (d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''), left: ((d.getTime() - start.getTime()) / span) * 100 })
  }

  const matched = captures.filter(c => c.matched_geometry)
  const other = captures.filter(c => !c.matched_geometry)
  const intervals = matched.slice(1).map((c, i) => ({ a: matched[i].date, b: c.date, days: daysBetween(matched[i].date, c.date) }))
  const gaps = intervals.filter(g => g.days > GAP_DAYS)

  // Changes found in each gap between two matched images. Rejected changes drop out.
  const live = cands.candidates.filter(c => reviews[c.id]?.decision !== 'rejected')
  const shapeOf = (c: Candidate) => cands.groups.find(g => g.id === c.group)?.shape ?? 'circle'
  const stacks = intervals.map(iv => ({
    ...iv,
    items: live.filter(c => capById[c.before].date < iv.b && iv.a < capById[c.after].date),
  })).filter(s => s.items.length)

  // Keep stacks from overlapping when gaps are narrow: nudge each one right of the previous
  const trackRef = useRef<HTMLDivElement>(null)
  const [trackW, setTrackW] = useState(900)
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setTrackW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  let prevRight = -Infinity
  const placed = stacks.map(st => {
    const w = st.items.length * 22 + 26
    let centre = ((pct(st.a) + pct(st.b)) / 2 / 100) * trackW
    if (centre - w / 2 < prevRight + 4) centre = prevRight + 4 + w / 2
    prevRight = centre + w / 2
    return { ...st, left: centre }
  })

  const lanes = (list: Capture[]) => {
    let lastLeft = -100, lane = 0
    return list.map(c => {
      const left = pct(c.date)
      lane = left - lastLeft < 1.6 ? (lane + 1) % 2 : 0
      lastLeft = left
      return { c, left, lane }
    })
  }

  const selected = captures.find(c => c.id === selectedId)
  const beforeCap = change && capById[change.before]
  const afterCap = change && capById[change.after]

  const mark = ({ c, left, lane }: { c: Capture; left: number; lane: number }) => {
    const sel = c.id === selectedId
    const role = change ? (c.id === change.before ? LAST_WITHOUT : c.id === change.after ? FIRST_WITH : '') : ''
    return (
      <button
        key={c.id}
        type="button"
        className={`tl-mark ${c.matched_geometry ? 'matched' : 'other'}${sel ? ' selected' : ''}${role ? ' ba' : ''}`}
        style={{ left: `${left}%`, top: lane * 13 }}
        onClick={() => onSelect(c.id)}
        aria-pressed={sel}
        aria-label={`${fmtDate(c.date)}. ${c.matched_geometry ? 'Matched viewing geometry' : 'Different viewing geometry'}. ${geometryText(c)}${role ? `. ${role} for ${change!.id}` : ''}`}
        title={`${fmtDate(c.date)}: ${geometryText(c)}`}
      >
        <span className="tl-glyph" aria-hidden="true" />
      </button>
    )
  }

  return (
    <section className="timeline" aria-label="Capture timeline">
      <div className="tl-head">
        <h2 className="tl-title">Captures</h2>
        <p className="tl-selected" aria-live="polite">
          Showing <strong>{selected ? fmtDate(selected.date) : ''}</strong>
          {selected && <span className="muted"> · {geometryText(selected)}{!selected.matched_geometry && <span className="tag tag-warn"><span aria-hidden="true">◇ </span>Different viewing geometry</span>}</span>}
        </p>
        {context?.switcher}
      </div>
      <div className="tl-body">
        <div className="tl-rowlabels" aria-hidden="true">
          <span className="rl-changes">Changes found</span>
          <span className="rl-matched">Matched</span>
          <span className="rl-other">Different geometry</span>
          {context && <span className="rl-context">{context.version === 'automatic' ? 'Weather alerts' : 'Context'}</span>}
        </div>
        <div className="tl-track" ref={trackRef}>
          {months.map(m => (
            <div key={m.label} className="tl-month" style={{ left: `${m.left}%` }}><span>{m.label}</span></div>
          ))}
          {change && beforeCap && afterCap && (
            <div className="tl-window" style={{ left: `${pct(beforeCap.date)}%`, width: `${pct(afterCap.date) - pct(beforeCap.date)}%` }}>
              <span>{change.id} window {daysBetween(beforeCap.date, afterCap.date)} days</span>
            </div>
          )}
          <div className="tl-row tl-row-changes">
            {placed.map(st => (
              <div key={st.a} className="tl-stack" style={{ left: st.left }}
                role="group" aria-label={`${st.items.length} ${st.items.length === 1 ? 'change' : 'changes'} found between ${fmtDate(st.a)} and ${fmtDate(st.b)}, ${st.days} days`}>
                {st.items.map(c => {
                  const unsure = reviews[c.id]?.decision === 'unsure'
                  return (
                    <button key={c.id} type="button" className={`tl-chg${c.id === change?.id ? ' on' : ''}`} onClick={() => onSelectChange(c.id)}
                      aria-label={`${c.id}, ${c.kind}, ${placeOf(c, cands).name}${unsure ? ', marked unsure' : ''}`}
                      title={`${c.id} ${c.kind}, ${placeOf(c, cands).name}`}>
                      <ShapeIcon shape={shapeOf(c)} size={13} filled={!unsure} />
                    </button>
                  )
                })}
                <span className="tl-stack-n" aria-hidden="true">{st.items.length}</span>
              </div>
            ))}
          </div>
          <div className="tl-row tl-row-matched">
            <div className="tl-line" />
            {gaps.map(g => (
              <div key={g.a} className="tl-gap" style={{ left: `${pct(g.a)}%`, width: `${pct(g.b) - pct(g.a)}%` }}>
                {!(beforeCap && afterCap && beforeCap.date === g.a && afterCap.date === g.b) && <span>{g.days} day gap</span>}
              </div>
            ))}
            {excluded.map(e => (
              <div key={e.date} className="tl-excluded" style={{ left: `${pct(e.date)}%` }} title={`${fmtDate(e.date)} excluded: ${e.reason}`}>
                <span aria-hidden="true">✕</span>
                <span className="sr-only">{fmtDate(e.date)} excluded. {e.reason}</span>
              </div>
            ))}
            {lanes(matched).map(mark)}
          </div>
          <div className="tl-row tl-row-other">
            <div className="tl-line" />
            {lanes(other).map(mark)}
          </div>
          {context && (
            <div className={`tl-row tl-row-context v-${context.version}`}>
              <div className="tl-line" />
              {context.version === 'automatic' && <p className="sr-only">{context.events.length} weather alerts drawn here. The review panel lists the ones in a selected change's window.</p>}
              {context.events.map(ev => {
                const l = pct(ev.start), r = pct(ev.end) + (100 / ((end.getTime() - start.getTime()) / 86400000))
                const common = { className: `tl-ctx o-${ev.origin}`, style: { left: `${l}%`, width: `${Math.max(0.35, r - l)}%` }, title: `${ev.label}, ${fmtDate(ev.start)}${ev.end !== ev.start ? ' to ' + fmtDate(ev.end) : ''}. Source: ${ev.source}` }
                return context.version === 'automatic'
                  ? <span key={ev.id} {...common} aria-hidden="true" />
                  : <span key={ev.id} {...common} role="img" aria-label={common.title} tabIndex={0} />
              })}
              {context.version !== 'automatic' && context.events.length === 0 && (
                <span className="tl-ctx-empty">{context.version === 'suggested' ? 'Nothing added yet. Open a change to see suggestions.' : 'No events yet.'}</span>
              )}
              {context.onAdd && <button type="button" className="tl-ctx-add" onClick={context.onAdd}>+ Add event</button>}
            </div>
          )}
        </div>
      </div>
      <ul className="tl-legend" aria-label="Timeline legend">
        <li><span className="lg lg-matched" aria-hidden="true" />Matched viewing geometry ({matched.length})</li>
        <li><span className="lg lg-other" aria-hidden="true" />Different viewing geometry ({other.length})</li>
        <li><span className="lg lg-excluded" aria-hidden="true">✕</span>Excluded ({excluded.length})</li>
        <li><span className="lg lg-gap" aria-hidden="true" />Gap over {GAP_DAYS} days</li>
        {change && <li><span className="lg lg-window" aria-hidden="true" />Window of {change.id}</li>}
        {context && <li><span className={`lg lg-ctx o-${context.version === 'automatic' ? 'feed' : context.version === 'suggested' ? 'accepted' : 'analyst'}`} aria-hidden="true" />{context.version === 'automatic' ? `Weather alert (${context.events.length}), from the National Weather Service` : context.version === 'suggested' ? 'Weather alert you added' : 'Event you added, with source'}. Not linked to changes.</li>}
        <li className="lg-note">Changes found sit in the gap between the two matched images they fall in. Longer gaps can hold more changes. Outlined shapes are marked unsure. Rejected changes are left out.</li>
      </ul>
    </section>
  )
}
