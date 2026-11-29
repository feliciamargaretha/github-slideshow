import type { Candidate, Capture } from './types'
import { fmtDate } from './util'

export default function VisibilityNotice({ change, capture, capById, onCompare, onShow }: {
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
          <p><strong>{change.id} is not visible in the image from {fmtDate(capture.date)}.</strong> Compare the images on either side of it instead.</p>
          <div className="notice-actions">
            <button type="button" className="btn btn-small" onClick={onCompare}>Compare the two images</button>
            <button type="button" className="btn btn-small" onClick={() => onShow(before.id)}>Last seen without it ({fmtDate(before.date, false)})</button>
            <button type="button" className="btn btn-small" onClick={() => onShow(after.id)}>First seen with it ({fmtDate(after.date, false)})</button>
          </div>
        </>
      )}
    </div>
  )
}
