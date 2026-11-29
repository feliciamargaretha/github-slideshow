import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { View } from './types'

export const IMG_SIZE = 3912
const MAX_ZOOM = 12

interface Props {
  layers: { src: string; swipePct?: number }[]
  alt: string
  view: View
  setView: (v: View) => void
  overlay?: (k: number) => ReactNode
  caption?: ReactNode
  children?: ReactNode
  controls?: boolean
}

export function clampView(v: View): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom))
  const half = IMG_SIZE / 2 / zoom
  return {
    zoom,
    cx: Math.min(IMG_SIZE - half, Math.max(half, v.cx)),
    cy: Math.min(IMG_SIZE - half, Math.max(half, v.cy)),
  }
}

export function viewForBox(box: [number, number, number, number]): View {
  const [x0, y0, x1, y1] = box
  const span = Math.max(x1 - x0, y1 - y0) * 3.2
  return clampView({ zoom: IMG_SIZE / Math.max(span, 500), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 })
}

export default function Viewer({ layers, alt, view, setView, overlay, caption, children, controls = true }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const drag = useRef<{ x: number; y: number; v: View } | null>(null)
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fit = Math.min(size.w, size.h) / IMG_SIZE
  const k = fit * view.zoom
  const tx = size.w / 2 - view.cx * k
  const ty = size.h / 2 - view.cy * k

  // wheel zoom around pointer (non passive so the page does not scroll)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const px = (e.clientX - r.left - tx) / k
      const py = (e.clientY - r.top - ty) / k
      const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom * Math.exp(-e.deltaY * 0.0015)))
      const nk = fit * zoom
      setView(clampView({ zoom, cx: px - (e.clientX - r.left - size.w / 2) / nk, cy: py - (e.clientY - r.top - size.h / 2) / nk }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [tx, ty, k, fit, view.zoom, size, setView])

  const zoomBy = (f: number) => setView(clampView({ ...view, zoom: view.zoom * f }))
  const panBy = (dx: number, dy: number) => setView(clampView({ ...view, cx: view.cx + dx / k, cy: view.cy + dy / k }))

  const onKey = (e: React.KeyboardEvent) => {
    const step = Math.min(size.w, size.h) * 0.15
    const map: Record<string, () => void> = {
      ArrowLeft: () => panBy(-step, 0), ArrowRight: () => panBy(step, 0),
      ArrowUp: () => panBy(0, -step), ArrowDown: () => panBy(0, step),
      '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4),
      '0': () => setView({ zoom: 1, cx: IMG_SIZE / 2, cy: IMG_SIZE / 2 }),
    }
    if (map[e.key]) { e.preventDefault(); map[e.key]() }
  }

  const allLoaded = layers.every(l => loaded[l.src])

  return (
    <div className="viewer">
      <div
        ref={ref}
        className="viewer-stage"
        tabIndex={0}
        role="img"
        aria-label={`${alt}. Use arrow keys to pan, plus and minus to zoom, zero to reset.`}
        onKeyDown={onKey}
        onPointerDown={e => {
          if ((e.target as HTMLElement).closest('button')) return
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, v: view }
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          setView(clampView({ ...d.v, cx: d.v.cx - (e.clientX - d.x) / k, cy: d.v.cy - (e.clientY - d.y) / k }))
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
      >
        <div className="viewer-canvas" style={{ transform: `translate(${tx}px, ${ty}px) scale(${k})` }}>
          {layers.map((l, i) => (
            <img
              key={l.src + i}
              src={l.src}
              alt=""
              draggable={false}
              onLoad={() => setLoaded(s => ({ ...s, [l.src]: true }))}
              style={l.swipePct !== undefined ? { clipPath: `inset(0 0 0 ${Math.max(0, Math.min(100, ((l.swipePct / 100) * size.w - tx) / k / IMG_SIZE * 100))}%)` } : undefined}
            />
          ))}
          {overlay && (
            <svg className="viewer-overlay" viewBox={`0 0 ${IMG_SIZE} ${IMG_SIZE}`} width={IMG_SIZE} height={IMG_SIZE}>
              {overlay(k)}
            </svg>
          )}
        </div>
        {!allLoaded && <div className="viewer-loading" role="status">Loading image</div>}
        {children}
      </div>
      {caption && <div className="viewer-caption">{caption}</div>}
      {controls && (
        <div className="zoom-controls" aria-label="Zoom controls">
          <button type="button" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">−</button>
          <button type="button" onClick={() => setView({ zoom: 1, cx: IMG_SIZE / 2, cy: IMG_SIZE / 2 })} aria-label="Show whole image">Fit</button>
          <span className="zoom-level" aria-live="polite">{Math.round(view.zoom * 100)}%</span>
        </div>
      )}
    </div>
  )
}
