import { useState } from 'react'
import type { Candidate } from './types'
import type { AnalystEvent } from './context'

interface Props {
  min: string
  max: string
  initial?: { start: string; end: string; change?: string }
  candidates: Candidate[]
  onSave: (e: AnalystEvent) => void
  onCancel: () => void
}

/** Dialog for an analyst to record a dated context event. A source is required. */
export default function ContextForm({ min, max, initial, candidates, onSave, onCancel }: Props) {
  const [start, setStart] = useState(initial?.start ?? min)
  const [end, setEnd] = useState(initial?.end ?? '')
  const [what, setWhat] = useState('')
  const [source, setSource] = useState('')
  const [change, setChange] = useState(initial?.change ?? '')
  const [tried, setTried] = useState(false)

  const errors: Record<string, string> = {}
  if (!start) errors.start = 'Enter the date the event started.'
  if (end && end < start) errors.end = 'The end date must be on or after the start date.'
  if (!what.trim()) errors.what = 'Describe what happened in a few words.'
  if (!source.trim()) errors.source = 'Add a source, such as a link or a document name. Events without a source cannot be saved.'

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return
    onSave({ id: `ev-${Date.now()}`, start, end: end || start, what: what.trim(), source: source.trim(), change: change || undefined })
  }
  const err = (k: string) => tried && errors[k] ? <p id={`err-${k}`} className="field-error">{errors[k]}</p> : null

  return (
    <div className="report-backdrop" role="dialog" aria-modal="true" aria-labelledby="ctx-form-title">
      <form className="ctx-form" onSubmit={save} noValidate>
        <h2 id="ctx-form-title">Add context event</h2>
        <p className="small muted">Record something that happened at or near the port, such as a closure, storm or strike. It will not be linked to any change unless you say so in the change's note.</p>
        <div className="ctx-form-row">
          <label>Start date
            <input type="date" value={start} min={min} max={max} onChange={e => setStart(e.target.value)} aria-invalid={!!(tried && errors.start)} aria-describedby="err-start" autoFocus />
          </label>
          <label>End date <span className="muted">(optional)</span>
            <input type="date" value={end} min={min} max={max} onChange={e => setEnd(e.target.value)} aria-invalid={!!(tried && errors.end)} aria-describedby="err-end" />
          </label>
        </div>
        {err('start')}{err('end')}
        <label>What happened
          <input type="text" value={what} onChange={e => setWhat(e.target.value)} placeholder="For example: Berth closed for crane repair" aria-invalid={!!(tried && errors.what)} aria-describedby="err-what" />
        </label>
        {err('what')}
        <label>Source <span className="req">(required)</span>
          <input type="text" value={source} onChange={e => setSource(e.target.value)} placeholder="Link, notice number or document name" aria-invalid={!!(tried && errors.source)} aria-describedby="err-source" />
        </label>
        {err('source')}
        <label>Related change <span className="muted">(optional, for your own reference)</span>
          <select value={change} onChange={e => setChange(e.target.value)}>
            <option value="">None</option>
            {candidates.map(c => <option key={c.id} value={c.id}>{c.id} {c.kind}</option>)}
          </select>
        </label>
        <div className="report-actions">
          <button type="submit" className="btn btn-primary">Save event</button>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
