import { homeMinutes, minutes, type Visit } from '../visit'
import { fold, shift, team, type Entry } from './data'
import { resolveParticipants } from './roster'

function participants(visit: Visit) {
  return team(visit).map((name) => resolveParticipants(name)?.[0] ?? name)
}

// Times are zero-padded local HH:mm. Intervals include the start and exclude the end.
export function scheduleError(entries: Entry[], visit: Visit, current?: Entry) {
  const { date, start, end } = visit
  if (!start || !end) return ''
  if (end <= start || end > '16:00') {
    return (
      'Vizita trebuie să se încheie până la ora 16:00.' +
      (minutes(visit) === homeMinutes
        ? ' Pentru 90 de minute, ultima oră de început este 14:30.'
        : '')
    )
  }
  if (!date || !visit.staff) return ''
  const selected = new Set(participants(visit).map(fold))
  for (const other of entries) {
    if (
      !other.confirmed ||
      other.folder ||
      other.id === current?.id ||
      other.id === current?.revises
    )
      continue
    const { date: day, start: from, end: to } = other.visit
    if (!day || !from || !to) continue
    // Older confirmed visits may extend into the next day.
    const overnight = to < from
    const overlaps =
      day === date
        ? from < end && (overnight || start < to)
        : overnight && shift(day, 1) === date && start < to
    if (!overlaps) continue
    const person = participants(other.visit).find((name) => selected.has(fold(name)))
    if (person)
      return (
        person +
        ' are deja o vizită în intervalul ' +
        from +
        '–' +
        to +
        '. Verifică data, ora și echipa.'
      )
  }
  return ''
}

export function restoreError(entries: Entry[], targets: Entry[]) {
  // Check the whole selection together, including conflicts between restored visits.
  const active = entries.filter((row) => row.confirmed && !row.folder)
  for (const target of targets) {
    const error = scheduleError(active, target.visit)
    if (error) return 'Nu se poate restabili vizita ' + target.id + '. ' + error
    active.push({ ...target, folder: undefined })
  }
  return ''
}
