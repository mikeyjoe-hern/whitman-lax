// The shape of the plan document stored in Supabase (public.team_state.data).
// Keep it compatible with what the previous site saved.

export type AmPm = 'AM' | 'PM'

export interface Drill {
  id: number
  dur: number
  name: string
  notes: string
}

export interface DayPlan {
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

export interface PlanState {
  days: DayPlan[]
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
