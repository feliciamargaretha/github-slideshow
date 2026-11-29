import type { Candidate, Capture, Excluded } from './types'
import { daysBetween, fmtDate, geometryText, monthName, toDate } from './util'

interface Props {
  captures: Capture[]
  excluded: Excluded[]
  selectedId: string
  onSelect: (id: string) => void
  change?: Candidate
}

const GAP_DAYS = 30

export default function Timeline({ captures, excluded, selectedId, onSelect, change }: Props) {
  // Range: first day of first month to last day of last month
  const first = toDate(captures[0].date)
  const last = toDate(captures[captures.length - 1].date)
  const start = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1))
  const end = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1))
  const span = end.getTime() - start.getTime()
  const pct = (iso: string) => ((toDate(iso).getTime() - start.getTime()) / span) * 100

  const months: { label: string; left: number }[] = []
  for (let d = new Date(start); d < end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    months.push({ label: monthName(d.getUTCMonth()) + (d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''), left: ((d.getTime() - start.getTime()) / span) * 100 })
  }

  const matched = captures.filter(c => c.matched_geometry)
  const other = captures.filter(c => !c.matched_geometry)
  const gaps = matched.slice(1).map((c, i) => ({ a: matched[i].date, b: c.date, days: daysBetween(matched[i].date, c.date) })).filter(g => g.days > GAP_DAYS)

  // Stagger marks that sit too close together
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
  const beforeCap = change && captures.find(c => c.id === change.before)
  const afterCap = change && captures.find(c => c.id === change.after)

  const mark = ({ c, left, lane }: { c: Capture; left: number; lane: number }) => {
    const sel = c.id === selectedId
    const isBA = change && (c.id === change.before || c.id === change.after)
    return (
      <button
        key={c.id}
        type="button"
        className={`tl-mark ${c.matched_geometry ? 'matched' : 'other'}${sel ? ' selected' : ''}${isBA ? ' ba' : ''}`}
        style={{ left: `${left}%`, top: lane * 13 }}
        onClick={() => onSelect(c.id)}
        aria-pressed={sel}
        aria-label={`${fmtDate(c.date)}. ${c.matched_geometry ? 'Matched viewing geometry' : 'Different viewing geometry'}. ${geometryText(c)}${isBA ? (c.id === change!.before ? '. Before image for selected change' : '. After image for selected change') : ''}`}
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
      </div>
      <div className="tl-body">
        <div className="tl-rowlabels" aria-hidden="true">
          <span>Matched</span>
          <span>Different geometry</span>
        </div>
        <div className="tl-track">
          {months.map(m => (
            <div key={m.label} className="tl-month" style={{ left: `${m.left}%` }}><span>{m.label}</span></div>
          ))}
          {change && beforeCap && afterCap && (
            <div className="tl-window" style={{ left: `${pct(beforeCap.date)}%`, width: `${pct(afterCap.date) - pct(beforeCap.date)}%` }}>
              <span>Change window {daysBetween(beforeCap.date, afterCap.date)} days</span>
            </div>
          )}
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
        </div>
      </div>
      <ul className="tl-legend" aria-label="Timeline legend">
        <li><span className="lg lg-matched" aria-hidden="true" />Matched viewing geometry ({matched.length})</li>
        <li><span className="lg lg-other" aria-hidden="true" />Different viewing geometry ({other.length})</li>
        <li><span className="lg lg-excluded" aria-hidden="true">✕</span>Excluded ({excluded.length})</li>
        <li><span className="lg lg-gap" aria-hidden="true" />Gap over {GAP_DAYS} days between matched images</li>
        {change && <li><span className="lg lg-window" aria-hidden="true" />Time window of selected change</li>}
      </ul>
    </section>
  )
}
