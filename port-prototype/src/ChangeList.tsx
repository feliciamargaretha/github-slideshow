import { useState } from 'react'
import type { Candidate, CandidateFile, Capture, Decision, Review } from './types'
import { ShapeIcon } from './Overlay'
import { fmtDate, OTHER_PLACE, placeOf } from './util'

export function decisionLabel(d?: Decision) {
  if (d === 'confirmed') return { icon: '✓', text: 'Confirmed' }
  if (d === 'rejected') return { icon: '✕', text: 'Rejected' }
  if (d === 'unsure') return { icon: '?', text: 'Unsure' }
  return { icon: '○', text: 'Not reviewed' }
}

interface Props {
  cands: CandidateFile
  capById: Record<string, Capture>
  matched: Capture[]
  reviews: Record<string, Review>
  selected?: string
  onSelect: (id: string) => void
}

type Bucket = { id: string; name: string; items: Candidate[] }

export default function ChangeList({ cands, capById, reviews, selected, onSelect }: Props) {
  const [by, setBy] = useState<'place' | 'type'>('place')
  const sug = cands.suggested_first && cands.candidates.find(c => c.id === cands.suggested_first!.id)
  const places = [...cands.places, OTHER_PLACE]
  const placeId = (c: Candidate) => placeOf(c, cands).id

  const outer: Bucket[] = by === 'place'
    ? places.map(p => ({ id: p.id, name: p.name, items: cands.candidates.filter(c => placeId(c) === p.id) }))
    : cands.groups.map(g => ({ id: g.id, name: g.label, items: cands.candidates.filter(c => c.group === g.id) }))
  const innerOf = (items: Candidate[]): Bucket[] => by === 'place'
    ? cands.groups.map(g => ({ id: g.id, name: g.label, items: items.filter(c => c.group === g.id) })).filter(b => b.items.length)
    : places.map(p => ({ id: p.id, name: p.name, items: items.filter(c => placeId(c) === p.id) })).filter(b => b.items.length)
  const shapeOf = (groupId: string) => cands.groups.find(g => g.id === groupId)?.shape ?? 'circle'

  const breakdown = (items: Candidate[]) => {
    const kinds = [...new Set(items.map(c => c.kind))]
    if (kinds.length < 2) return ''
    const times = (k: string) => { const n = items.filter(c => c.kind === k).length; return n === 1 ? 'once' : `${n} times` }
    return ': ' + kinds.map(k => `${k.toLowerCase()} ${times(k)}`).join(', ')
  }
  const windowText = (c: Candidate) => `${fmtDate(capById[c.before].date, false)} to ${fmtDate(capById[c.after].date)}`

  return (
    <div className="changes-inner">
      <div className="changes-head">
        <h2>Candidate changes</h2>
        <p className="tag tag-example">Manually prepared example, not verified</p>
        <p className="muted small">{cands.candidates.length} candidates. {cands.prepared_by}</p>
        <p className="small list-note"><span aria-hidden="true">ⓘ </span>This list may not include every change.</p>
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

      <div className="groupby">
        <span id="groupby-label" className="field-label">Group by</span>
        <div className="seg seg-small" role="group" aria-labelledby="groupby-label">
          <button type="button" aria-pressed={by === 'place'} onClick={() => setBy('place')}>Place</button>
          <button type="button" aria-pressed={by === 'type'} onClick={() => setBy('type')}>Type of change</button>
        </div>
      </div>
      <p className="small muted">"Seen" counts episodes found in the images. Matched images are weeks apart, so more may have happened in between.</p>

      {outer.map(o => (
        <section key={o.id} className="place" aria-labelledby={`outer-${o.id}`}>
          <h3 id={`outer-${o.id}`} className="place-h">
            {by === 'type' && <ShapeIcon shape={shapeOf(o.id)} />}
            <span>{o.name}</span>
            <span className="count">{o.items.length}</span>
          </h3>
          {o.items.length === 0 ? (
            <p className="small muted empty">None found.</p>
          ) : innerOf(o.items).map(inn => {
            const n = inn.items.length
            const groupId = by === 'place' ? inn.id : o.id
            return (
              <div key={inn.id} className="subgroup">
                <h4 className="sub-h">
                  {by === 'place' && <ShapeIcon shape={shapeOf(inn.id)} size={12} />}
                  <span>{inn.name}</span>
                </h4>
                <p className="freq">Seen {n === 1 ? 'once' : `${n} times`}{breakdown(inn.items)}</p>
                <ul>
                  {inn.items.map(c => {
                    const d = decisionLabel(reviews[c.id]?.decision)
                    return (
                      <li key={c.id}>
                        <button type="button" className="change-item" aria-pressed={selected === c.id} onClick={() => onSelect(c.id)}
                          aria-label={`${c.id}, ${c.kind}, ${windowText(c)}, ${d.text}`}>
                          <span className="ci-top">
                            <ShapeIcon shape={shapeOf(groupId)} size={11} />
                            <span className="mono ci-id">{c.id}</span>
                            <span className="ci-title">{c.kind}</span>
                          </span>
                          <span className="ci-meta">
                            <span>{windowText(c)}</span>
                            <span className={`decision-chip ${reviews[c.id]?.decision ?? 'none'}`}><span aria-hidden="true">{d.icon}</span> {d.text}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </section>
      ))}
      <p className="small muted not-checked-note"><strong>Not checked:</strong> everything outside the analysis area, including the east terminal, the city to the north and the outer water.</p>
    </div>
  )
}
