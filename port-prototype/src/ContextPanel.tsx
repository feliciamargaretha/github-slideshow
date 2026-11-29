import { useState } from 'react'
import type { Candidate } from './types'
import type { AnalystEvent, ContextFile, ContextVersion } from './context'
import { inWindow, weatherSummary } from './context'
import { fmtDate } from './util'

interface Props {
  version: ContextVersion
  ctx: ContextFile
  change: Candidate
  from: string
  to: string
  events: AnalystEvent[]
  suggestions: Record<string, 'added' | 'dismissed'>
  setSuggestion: (id: string, v: 'added' | 'dismissed' | undefined) => void
  onAddEvent: () => void
  onDeleteEvent: (id: string) => void
}

const range = (s: string, e: string) => (s === e ? fmtDate(s) : `${fmtDate(s, false)} to ${fmtDate(e)}`)

/** Review panel section: context for the selected change's window, in one of three test versions. */
export default function ContextPanel({ version, ctx, change, from, to, events, suggestions, setSuggestion, onAddEvent, onDeleteEvent }: Props) {
  const [showDismissed, setShowDismissed] = useState(false)
  const alerts = ctx.alerts.filter(a => inWindow(a, from, to))
  const w = weatherSummary(ctx, from, to)
  const mine = events.filter(e => inWindow(e, from, to))

  const weather = (
    <div className="ctx-weather">
      <p className="small"><strong>Weather at the airport in this window:</strong> rain of 1 mm or more on {w.rainy} of {w.days} days.
        {w.top && w.top.gust != null && <> Strongest gust {w.top.gust} m/s on {fmtDate(w.top.date)}.</>}</p>
      <p className="small muted">Source: <a href={ctx.weather.url} target="_blank" rel="noreferrer">{ctx.weather.source}</a>, {ctx.weather.station.replace(', CA US', '')}. The airport is about 11 km from the harbour.</p>
    </div>
  )

  return (
    <section className="ctx">
      <h3>Context in this window</h3>
      <p className="small ctx-warn"><span aria-hidden="true">⚠ </span>Context is not linked to {change.id}. Events happening in the same window do not show a cause.</p>
      {weather}

      {version === 'automatic' && (
        <>
          <p className="small"><strong>{alerts.length} weather alerts</strong> for the harbour waters and county beaches overlap this window. They are also drawn on the timeline.</p>
          <ul className="ctx-list">
            {alerts.map(a => (
              <li key={a.id}><a href={a.url} target="_blank" rel="noreferrer">{a.type}</a> <span className="small muted">{range(a.start, a.end)}</span></li>
            ))}
          </ul>
          <p className="small muted">Source: National Weather Service Los Angeles office, via the Iowa Environmental Mesonet archive.</p>
        </>
      )}

      {version === 'suggested' && (() => {
        const visible = alerts.filter(a => suggestions[a.id] !== 'dismissed')
        const dismissed = alerts.filter(a => suggestions[a.id] === 'dismissed')
        return (
          <>
            <p className="small"><strong>{visible.length} suggested</strong> from weather alerts in this window. Add the ones you think matter. Added ones appear on the timeline and in the report.</p>
            <ul className="ctx-list">
              {visible.map(a => {
                const added = suggestions[a.id] === 'added'
                return (
                  <li key={a.id} className="ctx-sug">
                    <span><a href={a.url} target="_blank" rel="noreferrer">{a.type}</a> <span className="small muted">{range(a.start, a.end)}</span></span>
                    <span className="ctx-actions">
                      {added
                        ? <><span className="tag tag-added">✓ On timeline</span><button type="button" className="link-btn" onClick={() => setSuggestion(a.id, undefined)}>Remove</button></>
                        : <><button type="button" className="btn btn-small" onClick={() => setSuggestion(a.id, 'added')}>Add</button>
                          <button type="button" className="btn btn-small" onClick={() => setSuggestion(a.id, 'dismissed')}>Dismiss</button></>}
                    </span>
                  </li>
                )
              })}
            </ul>
            {dismissed.length > 0 && (
              <>
                <button type="button" className="link-btn" onClick={() => setShowDismissed(s => !s)} aria-expanded={showDismissed}>
                  {showDismissed ? 'Hide' : 'Show'} {dismissed.length} dismissed
                </button>
                {showDismissed && (
                  <ul className="ctx-list">
                    {dismissed.map(a => (
                      <li key={a.id} className="ctx-sug muted">
                        <span>{a.type} <span className="small">{range(a.start, a.end)}</span></span>
                        <button type="button" className="link-btn" onClick={() => setSuggestion(a.id, undefined)}>Undo</button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )
      })()}

      {version === 'analyst' && (
        <>
          {mine.length === 0
            ? <p className="small muted">No events added for this window yet.</p>
            : (
              <ul className="ctx-list">
                {mine.map(e => (
                  <li key={e.id} className="ctx-sug">
                    <span><strong>{e.what}</strong> <span className="small muted">{range(e.start, e.end)}</span><br />
                      <span className="small">Source: {/^https?:\/\//.test(e.source) ? <a href={e.source} target="_blank" rel="noreferrer">{e.source}</a> : e.source}</span></span>
                    <button type="button" className="link-btn" onClick={() => onDeleteEvent(e.id)}>Delete</button>
                  </li>
                ))}
              </ul>
            )}
          <button type="button" className="btn btn-small btn-block" onClick={onAddEvent}>Add context event</button>
        </>
      )}
    </section>
  )
}
