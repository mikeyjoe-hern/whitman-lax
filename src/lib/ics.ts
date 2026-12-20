import type { DayPlan, PlanState } from '../types'
import { blankDay } from './week'

/** A game read from a calendar file (.ics), like the one the school's schedule site exports. */
export interface ImportedGame {
  date: string // yyyy-mm-dd, local to the team
  startTime: string // "7:15"
  startAmPm: 'AM' | 'PM'
  opponent: string
  homeAway: 'home' | 'away' | ''
  location: string
}

/** The team plays in Maryland; times in the file are converted to Eastern time. */
const TEAM_TIME_ZONE = 'America/New_York'

/** Lines of the file, with folded lines (continued on a line starting with a space) joined. */
function unfold(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

const unescape = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim()

/** "20270322T231500Z" (UTC), "20270322T191500" (local) or "20270322" (all day). */
function readStart(value: string): { date: string; minutes: number | null } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/)
  if (!m) return null
  const [, y, mo, d, hh, mm, utc] = m
  if (!hh) return { date: `${y}-${mo}-${d}`, minutes: null }
  if (!utc) return { date: `${y}-${mo}-${d}`, minutes: Number(hh) * 60 + Number(mm) }
  const at = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm)))
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TEAM_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

/** "Boys Varsity Lacrosse vs. Winston Churchill High School" → Winston Churchill, home. */
function readSummary(summary: string): { opponent: string; homeAway: ImportedGame['homeAway'] } {
  const m = summary.match(/\s(vs\.?|@|at)\s+(.+)$/i)
  if (!m) return { opponent: summary.trim(), homeAway: '' }
  const opponent = m[2]
    .replace(/\s+(High School|H\.?S\.?)$/i, '')
    .trim()
  return { opponent, homeAway: /^vs/i.test(m[1]) ? 'home' : 'away' }
}

/** Every game in a calendar file, in date order. Cancelled events are skipped. */
export function parseIcs(text: string): ImportedGame[] {
  const games: ImportedGame[] = []
  let ev: Record<string, string> | null = null
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') ev = {}
    else if (line === 'END:VEVENT') {
      if (ev && ev.DTSTART && ev.SUMMARY && !/CANCELLED/i.test(ev.STATUS ?? '')) {
        const start = readStart(ev.DTSTART)
        if (start) {
          const mins = start.minutes ?? 19 * 60
          const h = Math.floor(mins / 60)
          games.push({
            date: start.date,
            startTime: `${h % 12 || 12}:${String(mins % 60).padStart(2, '0')}`,
            startAmPm: h >= 12 ? 'PM' : 'AM',
            ...readSummary(unescape(ev.SUMMARY)),
            location: unescape(ev.LOCATION ?? ''),
          })
        }
      }
      ev = null
    } else if (ev) {
      const i = line.indexOf(':')
      if (i > 0) ev[line.slice(0, i).split(';')[0].toUpperCase()] = line.slice(i + 1)
    }
  }
  return games.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** What importing a game does to its day. */
export type ImportChange = 'new' | 'update' | 'same' | 'over-practice'

export function importChange(plan: PlanState, g: ImportedGame): ImportChange {
  const d = plan.days[g.date]
  if (!d) return 'new'
  const next = withGame(d, g)
  if (JSON.stringify(next) === JSON.stringify(d)) return 'same'
  if (d.kind === 'game') return 'update'
  return d.kind === 'practice' && d.drills.length > 0 ? 'over-practice' : 'new'
}

/**
 * The day as a game day with the file's details. Scores and game notes stay, so a
 * schedule can be imported again after a change; drills stay too, in case it's switched back.
 */
function withGame(d: DayPlan, g: ImportedGame): DayPlan {
  return {
    ...d,
    kind: 'game',
    startTime: g.startTime,
    startAmPm: g.startAmPm,
    game: { ...d.game, opponent: g.opponent, homeAway: g.homeAway, location: g.location },
  }
}

/** Put the games on their dates. */
export function applyImport(plan: PlanState, games: ImportedGame[]): PlanState {
  const days = { ...plan.days }
  for (const g of games) {
    const d = days[g.date] ?? blankDay(g.date)
    days[g.date] = withGame(d, g)
  }
  return { ...plan, days }
}
