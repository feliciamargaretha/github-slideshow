export type ContextVersion = 'automatic' | 'suggested' | 'analyst'

export const VERSIONS: { id: ContextVersion; label: string; hint: string }[] = [
  { id: 'automatic', label: 'A. Automatic', hint: 'Weather alerts appear on the timeline by themselves.' },
  { id: 'suggested', label: 'B. Suggested', hint: 'Weather alerts are offered per change. You add or dismiss them.' },
  { id: 'analyst', label: 'C. Analyst added', hint: 'You add events yourself. A source is required.' },
]

export interface Alert { id: string; type: string; start: string; end: string; zones: string[]; source: string; url: string }

export interface ContextFile {
  fetched: string
  note: string
  alerts: Alert[]
  alert_source_url: string
  weather: { station: string; source: string; url: string; units: { rain: string; gust: string }; days: { date: string; rain: number | null; gust: number | null }[] }
}

export interface AnalystEvent { id: string; start: string; end: string; what: string; source: string; change?: string }

/** One shape for anything drawn on the context track. */
export interface TrackEvent { id: string; start: string; end: string; label: string; source: string; url?: string; origin: 'feed' | 'accepted' | 'analyst' }

export const inWindow = (e: { start: string; end: string }, from: string, to: string) => e.start <= to && e.end >= from

export function weatherSummary(ctx: ContextFile, from: string, to: string) {
  const days = ctx.weather.days.filter(d => d.date >= from && d.date <= to)
  const rainy = days.filter(d => (d.rain ?? 0) >= 1).length
  const withGust = days.filter(d => d.gust != null)
  const top = withGust.reduce<{ date: string; gust: number | null } | null>((m, d) => (!m || (d.gust ?? 0) > (m.gust ?? 0) ? d : m), null)
  return { days: days.length, rainy, top }
}

const KEY = 'port-review-context-v1'
export function loadContextState(): { version: ContextVersion; events: AnalystEvent[]; suggestions: Record<string, 'added' | 'dismissed'> } {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { version: s.version ?? 'automatic', events: s.events ?? [], suggestions: s.suggestions ?? {} }
  } catch { return { version: 'automatic', events: [], suggestions: {} } }
}
export function saveContextState(s: ReturnType<typeof loadContextState>) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage unavailable */ }
}
