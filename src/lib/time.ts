import type { AmPm, DayPlan } from '../types'

/** Minutes after midnight for the day's start time. Falls back to 10:00 AM. */
export function startMinutes(day: Pick<DayPlan, 'startTime' | 'startAmPm'>): number {
  const m = day.startTime.trim().match(/^(\d{1,2}):(\d{2})/)
  if (!m) return 600
  let h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  if (day.startAmPm === 'PM' && h < 12) h += 12
  if (day.startAmPm === 'AM' && h === 12) h = 0
  return h * 60 + min
}

export function to12h(total: number): string {
  let h = Math.floor(total / 60) % 24 // practices that run past midnight wrap to AM
  const m = total % 60
  const ap = h >= 12 ? 'PM' : 'AM'
  if (h > 12) h -= 12
  if (h === 0) h = 12
  return `${h}:${String(m).padStart(2, '0')} ${ap}`
}

export interface ParsedStart {
  time: string // "4:30"
  ampm?: AmPm // set when the text says AM/PM or uses a 24-hour time
}

/**
 * Read what a coach typed as a start time: "4", "4:30", "430", "4:30pm", "16:30".
 * Returns null when it isn't a time.
 */
export function parseStartInput(text: string): ParsedStart | null {
  const t = text.trim().toLowerCase().replace(/\./g, '')
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?$/)
  if (!m) return null
  let h = parseInt(m[1], 10)
  const min = m[2] ? parseInt(m[2], 10) : 0
  if (min > 59 || h > 23) return null
  let ampm: AmPm | undefined = m[3] ? (m[3].startsWith('p') ? 'PM' : 'AM') : undefined
  if (h === 0) {
    if (ampm === 'PM') return null
    h = 12
    ampm = 'AM'
  } else if (h > 12) {
    if (ampm === 'AM') return null
    h -= 12
    ampm = 'PM'
  }
  return { time: `${h}:${String(min).padStart(2, '0')}`, ampm }
}

export interface Slot {
  start: string
  end: string
}

export function drillSlots(day: DayPlan): Slot[] {
  let cursor = startMinutes(day)
  return day.drills.map((d) => {
    const s = cursor
    cursor += Number(d.dur) || 0
    return { start: to12h(s), end: to12h(cursor) }
  })
}

export function totalMinutes(day: DayPlan): number {
  return day.drills.reduce((a, d) => a + (Number(d.dur) || 0), 0)
}

export function durationLabel(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h > 0 ? `${h}h ${m > 0 ? `${m}m` : ''}`.trim() : `${m} min`
}

export function formatLongDate(iso: string): string {
  const [y, mo, d] = iso.split('-').map(Number)
  if (!y || !mo || !d) return ''
  return new Date(y, mo - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function formatShortDate(iso: string): string {
  const [y, mo, d] = iso.split('-').map(Number)
  return y && mo && d ? `${mo}/${d}/${y}` : ''
}
