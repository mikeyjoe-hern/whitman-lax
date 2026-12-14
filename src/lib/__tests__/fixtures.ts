/** A stored week plan (as saved in the database) with the given days filled in from Monday. */
export function storedWeek(days: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  return { weekStart: '2027-03-01', days: Array.from({ length: 7 }, (_, i) => days[i] ?? {}), ...extra }
}
