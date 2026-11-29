export interface Capture {
  id: string
  date: string
  datetime: string
  image: string
  platform: string
  orbit: string
  look: string
  incidence: number
  azimuth: number
  matched_geometry: boolean
  shift_m: [number, number]
  match_score: number
  source_url: string
}

export interface Excluded {
  date: string
  datetime: string
  reason: string
  source_url: string
}

export interface CaptureFile {
  port: string
  sensor: string
  product: string
  accessed: string
  reference_date: string
  grid: { crs: string; pixel_m: number; width: number; height: number; origin_x: number; origin_y: number }
  attribution: string
  licence: string
  licence_url: string
  producer: string
  captures: Capture[]
  excluded: Excluded[]
}

export type Shape = 'circle' | 'square' | 'diamond'

export interface Group { id: string; label: string; shape: Shape }

export interface Candidate {
  id: string
  group: string
  title: string
  kind: string
  object_label: string
  box: [number, number, number, number]
  seen: string
  before: string
  after: string
  window_note: string
  visible_in: string[]
}

export interface CandidateFile {
  status: string
  prepared_by: string
  analysis_area: { label: string; description: string; polygon: [number, number][] }
  suggested_first?: { id: string; reason: string }
  groups: Group[]
  places: Place[]
  places_note: string
  candidates: Candidate[]
}

export interface Place { id: string; name: string; polygon: [number, number][] }

export type Decision = 'confirmed' | 'rejected' | 'unsure'

export interface Review { decision?: Decision; cause: string; note: string }

export interface View { zoom: number; cx: number; cy: number }
