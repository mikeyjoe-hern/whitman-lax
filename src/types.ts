// The shape of the plan document stored in Supabase (public.team_state.data).
// Older saves (one Monday–Sunday week, or three numbered days) are upgraded by normalizePlan.

export type AmPm = 'AM' | 'PM'

export interface Drill {
  id: number
  dur: number
  name: string
  notes: string
}

/** What happens on a day of the week. */
export type DayKind = 'practice' | 'game' | 'off'

export interface Game {
  opponent: string
  homeAway: 'home' | 'away' | ''
  location: string
  /** Final score; null until it's entered. */
  us: number | null
  them: number | null
  notes: string
}

export interface DayPlan {
  kind: DayKind
  /** Game details. Kept when a day switches to practice and back, so nothing typed is lost. */
  game: Game
  drills: Drill[]
  nextId: number
  startAmPm: AmPm
  startTime: string // "4:00"
  dateValue: string // "2026-05-06"
  dateDisplay: string // "Wednesday, May 6, 2026"
  coachNotes: string
  overallNote: string
  focusText: string
  pquote: string
}

export interface Player {
  name: string
  injured: boolean
  /** Marked as a starter. Only saved when true. */
  starter?: boolean
  /** Client-only key for drag and drop; stripped before saving. */
  key?: string
}

export interface DepthGroup {
  cls: string // att | mid | def | gol | fo
  players: Player[]
}

export interface LibraryDrill {
  lid: number
  name: string
  dur: number
  type: string
}

/** First and last day of the season (yyyy-mm-dd). */
export interface Season {
  start: string
  end: string
}

export interface PlanState {
  season: Season
  /**
   * Every day that has been planned, by date (yyyy-mm-dd). A date with no entry is a
   * blank day: a practice with no drills, or an off day on Sundays.
   */
  days: Record<string, DayPlan>
  depthData: Record<string, DepthGroup>
  drillLibrary: LibraryDrill[]
  nextLid: number
}

export const DRILL_TYPES = [
  'Groundballs',
  'Transition/Odd Numbers',
  'Stickwork',
  'O Skills',
  'D Skills',
  'Man to Man',
  'Ride/Clear',
  'Goalie',
  'Faceoff',
] as const
