import type { PlanState } from '../types'
import { serializePlan } from './plan'
import { WEEKDAYS } from './week'

/**
 * The plan is saved as one document, but coaches think in sections. When two coaches
 * save around the same time, sections only one of them touched are merged
 * automatically; only a section both changed needs a person to choose.
 */
export type SectionId = `day:${number}` | 'week' | 'depth' | 'library'

function sectionsOf(plan: PlanState): Map<SectionId, string> {
  const s = serializePlan(plan)
  const out = new Map<SectionId, string>()
  out.set('week', s.weekStart)
  s.days.forEach((d, i) => out.set(`day:${i}`, JSON.stringify(d)))
  out.set('depth', JSON.stringify(s.depthData))
  out.set('library', JSON.stringify({ drillLibrary: s.drillLibrary, nextLid: s.nextLid }))
  return out
}

export function sectionLabel(id: SectionId): string {
  if (id === 'depth') return 'the depth chart'
  if (id === 'library') return 'the drill library'
  if (id === 'week') return 'which week is on screen'
  return WEEKDAYS[Number(id.slice(4))] ?? 'a day'
}

/** Copy the given sections from `source` into a new plan based on `target`. */
export function takeSections(target: PlanState, source: PlanState, ids: SectionId[]): PlanState {
  const out: PlanState = { ...target, days: [...target.days] }
  for (const id of ids) {
    if (id === 'depth') out.depthData = source.depthData
    else if (id === 'week') out.weekStart = source.weekStart
    else if (id === 'library') {
      out.drillLibrary = source.drillLibrary
      out.nextLid = source.nextLid
    } else {
      const i = Number(id.slice(4))
      if (source.days[i]) out.days[i] = source.days[i]
    }
  }
  return out
}

export interface MergeResult {
  /** Mine, plus every section only they changed. Conflicting sections keep mine. */
  plan: PlanState
  /** Sections both sides changed differently. */
  conflicts: SectionId[]
  /** Sections taken from theirs. */
  merged: SectionId[]
}

/** Three-way merge by section: `base` is the copy both sides started from. */
export function mergePlans(base: PlanState, mine: PlanState, theirs: PlanState): MergeResult {
  const b = sectionsOf(base)
  const m = sectionsOf(mine)
  const t = sectionsOf(theirs)
  const conflicts: SectionId[] = []
  const merged: SectionId[] = []
  for (const id of t.keys()) {
    const theyChanged = t.get(id) !== b.get(id)
    if (!theyChanged || t.get(id) === m.get(id)) continue
    if (m.get(id) === b.get(id)) merged.push(id)
    else conflicts.push(id)
  }
  return { plan: takeSections(mine, theirs, merged), conflicts, merged }
}

/** True when two plans hold the same content (ignores client-only keys). */
export function samePlan(a: PlanState, b: PlanState): boolean {
  return JSON.stringify(serializePlan(a)) === JSON.stringify(serializePlan(b))
}
