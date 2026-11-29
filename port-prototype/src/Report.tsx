import { useRef, useState } from 'react'
import type { CandidateFile, CaptureFile, Review } from './types'
import type { ContextVersion, TrackEvent } from './context'
import { daysBetween, fmtDate, FIRST_WITH, LAST_WITHOUT, placeOf } from './util'

interface Props {
  meta: CaptureFile
  cands: CandidateFile
  reviews: Record<string, Review>
  limits: string[]
  onClose: () => void
  context?: { version: ContextVersion; events: TrackEvent[]; fetched: string }
}

export default function Report({ meta, cands, reviews, limits, onClose, context }: Props) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'manual'>('idle')
  const textRef = useRef<HTMLTextAreaElement>(null)
  const capDate = (id: string) => meta.captures.find(c => c.id === id)?.date ?? id
  const findings = cands.candidates
    .map(c => ({ c, r: reviews[c.id] }))
    .filter(({ r }) => r?.decision === 'confirmed' || r?.decision === 'unsure')
    .sort((a, b) => (a.r.decision === b.r.decision ? 0 : a.r.decision === 'confirmed' ? -1 : 1))

  const g = meta.grid
  const centre = (box: number[]) => {
    const x = g.origin_x + ((box[0] + box[2]) / 2) * g.pixel_m
    const y = g.origin_y - ((box[1] + box[3]) / 2) * g.pixel_m
    return `${Math.round(x)} E, ${Math.round(y)} N (UTM zone 11 north)`
  }

  const first = meta.captures[0].date, last = meta.captures[meta.captures.length - 1].date
  const lines: string[] = []
  lines.push(`Findings report: ${meta.port}`)
  lines.push(`Period: ${fmtDate(first)} to ${fmtDate(last)}. ${meta.captures.length} images.`)
  lines.push(`Status of candidates: ${cands.status}.`)
  lines.push('')
  if (findings.length === 0) lines.push('No confirmed or unsure findings yet.')
  findings.forEach(({ c, r }) => {
    const b = capDate(c.before), a = capDate(c.after)
    lines.push(`${c.id}. ${c.title}`)
    lines.push(`Decision: ${r.decision === 'confirmed' ? 'Confirmed' : 'Unsure'}`)
    lines.push(`Place: ${placeOf(c, cands).name}`)
    lines.push(`${LAST_WITHOUT}: ${fmtDate(b)}. ${FIRST_WITH}: ${fmtDate(a)}. Window of ${daysBetween(b, a)} days.`)
    lines.push(`Evidence: ${c.seen}`)
    if (c.object_label) lines.push(`Object: ${c.object_label}`)
    lines.push(`Location: ${centre(c.box)}`)
    lines.push(`Cause: ${r.cause || 'Unknown'}`)
    lines.push(`Note: ${r.note?.trim() || 'None'}`)
    lines.push('')
  })
  // Context: automatic alerts are only listed inside finding windows, so the report is not flooded
  const ctxEvents = !context ? [] : context.version === 'automatic'
    ? context.events.filter(ev => findings.some(({ c }) => ev.start <= capDate(c.after) && ev.end >= capDate(c.before)))
    : context.events
  const evRange = (ev: TrackEvent) => ev.start === ev.end ? fmtDate(ev.start) : `${fmtDate(ev.start)} to ${fmtDate(ev.end)}`
  if (context) {
    lines.push(context.version === 'automatic' ? 'Weather alerts during finding windows (not linked to findings)' : 'Context events (not linked to findings)')
    if (!ctxEvents.length) lines.push('None.')
    ctxEvents.forEach(ev => lines.push(`* ${evRange(ev)}: ${ev.label}. Source: ${ev.url ?? ev.source}`))
    lines.push('')
  }
  lines.push('Data limits')
  limits.forEach(l => lines.push(`* ${l}`))
  lines.push('')
  lines.push(meta.attribution)
  lines.push(`Licence: ${meta.licence} (${meta.licence_url}). Imagery producer: ${meta.producer.replace(/\.$/, '')}.`)
  const text = lines.join('\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('done')
    } catch {
      setCopied('manual')
      textRef.current?.focus()
      textRef.current?.select()
    }
  }

  return (
    <div className="report-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="report">
        <header className="report-head">
          <div>
            <h2 id="report-title">Findings report</h2>
            <p className="muted">Confirmed and unsure findings. Rejected findings are left out.</p>
          </div>
          <div className="report-actions">
            <button type="button" className="btn btn-primary" onClick={copy}>Copy to clipboard</button>
            <button type="button" className="btn" onClick={onClose} autoFocus>Close report</button>
          </div>
        </header>
        <p className="copy-status" role="status">
          {copied === 'done' && 'Copied. Paste it into your notes or email.'}
          {copied === 'manual' && 'Your browser blocked copying. The text below is selected, so press Ctrl C or Cmd C.'}
        </p>
        <div className="report-body">
          <div className="report-cols">
            <section>
              <h3>Findings ({findings.length})</h3>
              {findings.length === 0 && <p className="muted">Nothing confirmed or marked unsure yet. Open a candidate change and record a decision.</p>}
              {findings.map(({ c, r }) => {
                const b = capDate(c.before), a = capDate(c.after)
                return (
                  <article key={c.id} className="finding">
                    <h4><span className="mono">{c.id}</span> {c.title}</h4>
                    <p><span className={`decision-chip ${r.decision}`}>{r.decision === 'confirmed' ? '✓ Confirmed' : '? Unsure'}</span></p>
                    <dl>
                      <dt>Place</dt><dd>{placeOf(c, cands).name}</dd>
                      <dt>{LAST_WITHOUT}</dt><dd>{fmtDate(b)}</dd>
                      <dt>{FIRST_WITH}</dt><dd>{fmtDate(a)} (window of {daysBetween(b, a)} days)</dd>
                      <dt>Evidence</dt><dd>{c.seen}</dd>
                      {c.object_label && <><dt>Object</dt><dd>{c.object_label}</dd></>}
                      <dt>Location</dt><dd className="mono">{centre(c.box)}</dd>
                      <dt>Cause</dt><dd>{r.cause || 'Unknown'}</dd>
                      <dt>Note</dt><dd>{r.note?.trim() || 'None'}</dd>
                    </dl>
                  </article>
                )
              })}
            </section>
            <section>
              {context && (
                <>
                  <h3>{context.version === 'automatic' ? 'Weather alerts during finding windows' : 'Context events'}</h3>
                  <p className="small muted">Not linked to the findings. Shown for background only.</p>
                  {ctxEvents.length === 0 ? <p className="small muted">None.</p> : (
                    <ul className="limits">{ctxEvents.map(ev => <li key={ev.id}>{evRange(ev)}: {ev.url ? <a href={ev.url} target="_blank" rel="noreferrer">{ev.label}</a> : ev.label}<span className="muted">. Source: {ev.source}</span></li>)}</ul>
                  )}
                </>
              )}
              <h3>Data limits</h3>
              <ul className="limits">{limits.map(l => <li key={l}>{l}</li>)}</ul>
              <h3>Source</h3>
              <p className="attribution-text">{meta.attribution}</p>
              <p className="muted">Licence: <a href={meta.licence_url} target="_blank" rel="noreferrer">{meta.licence}</a>. Imagery producer: {meta.producer.replace(/\.$/, '')}.</p>
            </section>
          </div>
          <label htmlFor="report-text" className="field-label">Report as plain text</label>
          <textarea id="report-text" ref={textRef} className="report-text" readOnly value={text} rows={10} />
        </div>
      </div>
    </div>
  )
}
