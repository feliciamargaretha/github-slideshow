import type { Candidate, CandidateFile, Shape } from './types'
import { IMG_SIZE } from './Viewer'

export function ShapeIcon({ shape, size = 14, filled = false }: { shape: Shape; size?: number; filled?: boolean }) {
  const s = size, h = s / 2
  const common = { fill: filled ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 2 }
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" className="shape-icon">
      {shape === 'circle' && <circle cx={h} cy={h} r={h - 1.5} {...common} />}
      {shape === 'square' && <rect x={1.5} y={1.5} width={s - 3} height={s - 3} {...common} />}
      {shape === 'diamond' && <polygon points={`${h},1 ${s - 1},${h} ${h},${s - 1} 1,${h}`} {...common} />}
    </svg>
  )
}

function badgeShape(shape: Shape, x: number, y: number, r: number, props: React.SVGProps<SVGElement>) {
  if (shape === 'circle') return <circle cx={x} cy={y} r={r} {...(props as React.SVGProps<SVGCircleElement>)} />
  if (shape === 'square') return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...(props as React.SVGProps<SVGRectElement>)} />
  return <polygon points={`${x},${y - r * 1.3} ${x + r * 1.3},${y} ${x},${y + r * 1.3} ${x - r * 1.3},${y}`} {...(props as React.SVGProps<SVGPolygonElement>)} />
}

interface Props {
  k: number
  data: CandidateFile
  selectedId?: string
  onSelect?: (id: string) => void
  only?: Candidate
  showArea?: boolean
}

export default function Overlay({ k, data, selectedId, onSelect, only, showArea = true }: Props) {
  const px = (n: number) => n / k // convert screen pixels to image pixels
  const poly = data.analysis_area.polygon
  const polyPath = 'M' + poly.map(p => p.join(',')).join(' L') + ' Z'
  const outer = `M0,0 H${IMG_SIZE} V${IMG_SIZE} H0 Z`
  const shapeOf = (c: Candidate) => data.groups.find(g => g.id === c.group)?.shape ?? 'circle'
  const list = only ? [only] : data.candidates

  // candidates that share a box get their badges side by side
  const seen = new Map<string, number>()
  const notCheckedLabels: [number, number][] = [[3250, 1700], [1450, 520], [3200, 3400]]

  return (
    <g>
      <defs>
        <pattern id="hatch" width={px(10)} height={px(10)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={px(10)} height={px(10)} fill="rgba(14,19,24,0.55)" />
          <line x1="0" y1="0" x2="0" y2={px(10)} stroke="rgba(255,255,255,0.22)" strokeWidth={px(2)} />
        </pattern>
      </defs>
      {showArea && (
        <g>
          <path d={outer + ' ' + polyPath} fill="url(#hatch)" fillRule="evenodd" />
          <path d={polyPath} fill="none" stroke="#E8EEF3" strokeWidth={px(2)} strokeDasharray={`${px(8)} ${px(5)}`} />
          <text x={poly[0][0] + px(8)} y={poly[0][1] + px(20)} className="svg-label" fontSize={px(13)}>Analysis area</text>
          {notCheckedLabels.map(([x, y]) => (
            <g key={`${x}${y}`}>
              <rect x={x - px(46)} y={y - px(15)} width={px(92)} height={px(22)} rx={px(3)} fill="rgba(14,19,24,0.85)" />
              <text x={x} y={y} textAnchor="middle" className="svg-label" fontSize={px(13)}>Not checked</text>
            </g>
          ))}
        </g>
      )}
      {list.map(c => {
        const [x0, y0, x1, y1] = c.box
        const key = c.box.join(',')
        const idx = seen.get(key) ?? 0
        seen.set(key, idx + 1)
        const sel = c.id === selectedId
        const r = px(13)
        const bx = x0 + idx * px(34) + r
        const by = y0 - px(20)
        return (
          <g
            key={c.id}
            className={'marker' + (sel ? ' selected' : '')}
            onClick={onSelect ? () => onSelect(c.id) : undefined}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
            aria-hidden="true"
          >
            <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none"
              stroke={sel ? '#FFFFFF' : '#FFC83D'} strokeWidth={px(sel ? 3 : 2)}
              strokeDasharray={sel ? undefined : `${px(6)} ${px(4)}`} />
            {badgeShape(shapeOf(c), bx, by, r, { fill: sel ? '#FFC83D' : '#0E1318', stroke: '#FFC83D', strokeWidth: px(2) })}
            <text x={bx} y={by + px(4)} textAnchor="middle" fontSize={px(11)} fontWeight={600}
              fill={sel ? '#0E1318' : '#FFC83D'} fontFamily="IBM Plex Mono, monospace">{c.id}</text>
          </g>
        )
      })}
    </g>
  )
}
