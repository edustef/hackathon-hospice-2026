import { shift } from './seed'
export { shift, seed } from './seed'
import { z } from 'zod'
import {
  blank,
  homeVisit,
  requiredFields,
  vitals,
  storedVisit,
  finish,
  kinds,
  minutes,
  today,
  type Visit,
} from '../visit'

export const defaultActor = 'Eduard'

export type LocalEntry = Entry & { manual?: ManualReview }
const folder = z.enum(['archive', 'trash']).optional()
const metadata = {
  folder,
  owner: z.string().optional(),
  revises: z.string().optional(),
  movedAt: z.number().optional(),
}
export type Entry = { id: string; confirmed: boolean; visit: Visit } & z.infer<typeof entryMetadata>
const entryMetadata = z.object(metadata)
export function owned(row: Entry, actor = defaultActor) {
  return (
    (row.owner ??
      (row.confirmed && !row.id.startsWith('V-') ? team(row.visit)[0] : defaultActor)) === actor
  )
}
export function editable(row: Entry, actor = defaultActor) {
  return !row.confirmed && !row.folder && owned(row, actor)
}
export const operations = ['select', 'archive', 'trash', 'restore', 'edit'] as const
export type Operation = (typeof operations)[number]
export function canManage(row: Entry, operation: Operation, actor = defaultActor) {
  return (
    owned(row, actor) ||
    operation === 'select' ||
    operation === 'trash' ||
    (operation === 'restore' && row.folder === 'trash')
  )
}
export const folderLabel = (folder?: Entry['folder']) =>
  folder === 'archive' ? 'Arhivă' : folder === 'trash' ? 'Șterse recent' : 'Active'
export function deleteLabel(rows: Entry[]) {
  if (rows[0].folder === 'trash')
    return rows.length === 1 ? 'Șterge vizita definitiv' : 'Șterge selecția definitiv'
  if (rows.length > 1) return 'Șterge selecția'
  return rows[0].confirmed ? 'Șterge vizita' : 'Șterge ciorna'
}
export type Management = {
  actor?: string
  selected: string[]
  pending: string[]
  run: (operation: Operation, ids: string[]) => Promise<boolean>
  cancel: () => void
}

export const pages = ['today', 'visits', 'drafts', 'reports', 'help'] as const
export const pageTitles = {
  today: 'Azi',
  visits: 'Vizite',
  drafts: 'Ciorne',
  reports: 'Rapoarte',
  help: 'Ajutor',
}
export const periods = ['today', 'week', 'lastWeek', 'month', 'all', 'custom'] as const
export const periodNames = [
  'Azi',
  'Săptămâna aceasta',
  'Săptămâna trecută',
  'Luna aceasta',
  'Toată perioada',
  'Interval ales',
]
export const filters = z.object({
  period: z.enum(periods).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  staff: z.string().max(100).optional(),
  kind: z.enum(kinds).optional(),
  query: z.string().max(100).optional(),
})
export const locationSchema = filters
  .extend({
    folder,
    page: z.enum(pages).optional(),
    id: z.string().max(64).optional(),
  })
  .transform((view) => {
    if (view.page !== 'visits') delete view.folder
    return view
  })
export type View = z.infer<typeof locationSchema>
const procedureSelection = z
  .strictObject({
    code: z.string().regex(/^HC(?:[45]\d|6[0-4])$/),
    doctorOnly: z.boolean().optional(),
  })
  .refine((value) => !value.doctorOnly || value.code === 'HC47')
export type ProcedureSelection = z.infer<typeof procedureSelection>
export const manualSchema = z.strictObject({
  register: z
    .string()
    .regex(/^\d{0,6}$/)
    .optional(),
  procedures: z
    .array(procedureSelection)
    .max(25)
    .refine((items) => new Set(items.map((item) => item.code)).size === items.length)
    .optional(),
  notes: z.string().max(1200).optional(),
  documentation: z.boolean(),
  regulated: z.boolean(),
})

export type ManualReview = z.infer<typeof manualSchema>
export const emptyReview: ManualReview = { documentation: false, regulated: false }
export const storedEntries = z.array(
  z
    .strictObject({
      id: z.string(),
      confirmed: z.boolean(),
      visit: storedVisit,
      ...metadata,
      manual: z
        .preprocess((value) => {
          // Existing D1 records held a single selection. Upgrade it on the next save.
          if (
            !value ||
            typeof value !== 'object' ||
            !('procedure' in value || 'doctorOnly' in value)
          )
            return value
          const { procedure, doctorOnly, ...rest } = value as Record<string, unknown>
          return { ...rest, procedures: procedure ? [{ code: procedure, doctorOnly }] : [] }
        }, manualSchema)
        .optional(),
    })
    .transform((entry) => {
      // Preserve drafts saved in an earlier build without retaining draft folders.
      if (!entry.confirmed) {
        entry.visit = homeVisit(entry.visit)
        delete entry.folder
        delete entry.movedAt
      }
      return entry
    }),
)
export function complete(visit: Visit) {
  return (
    requiredFields.every((key) => visit[key]?.trim()) &&
    storedVisit.safeParse(visit).success &&
    vitals.safeParse(visit).success &&
    visit.kind === kinds[0] &&
    visit.end === finish(visit.start) &&
    (minutes(visit) ?? 0) > 0 &&
    team(visit).length > 0
  )
}
export function periodFor(view: View) {
  return view.period ?? (view.page === 'reports' ? 'week' : 'all')
}

export function reportVisits(view: View, staff = view.staff): View {
  return { ...filters.parse(view), page: 'visits', period: periodFor(view), staff }
}

export function dates(view: View, day = today()) {
  const monday = shift(day, -((new Date(day).getUTCDay() + 6) % 7))
  switch (periodFor(view)) {
    case 'today':
      return [day, day]
    case 'week':
      return [monday, shift(monday, 6)]
    case 'lastWeek':
      return [shift(monday, -7), shift(monday, -1)]
    case 'month': {
      const first = day.slice(0, 8) + '01'
      return [first, shift(shift(first, 32).slice(0, 8) + '01', -1)]
    }
    case 'custom':
      return [view.from, view.to]
    default:
      return []
  }
}
export function formatDay(date: string | null, full = false) {
  if (!date) return 'Fără dată'
  const value = new Date(date).toLocaleDateString('ro-RO', {
    timeZone: 'UTC',
    day: 'numeric',
    month: full ? 'long' : 'short',
    ...(full ? { weekday: 'long', year: 'numeric' } : {}),
  })
  return value.charAt(0).toUpperCase() + value.slice(1)
}
export function duration(total: number) {
  const hours = Math.floor(total / 60)
  return hours
    ? [hours + ' h', total % 60 ? (total % 60) + ' min' : ''].filter(Boolean).join(' ')
    : total + ' min'
}
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export function team(visit: Visit) {
  return uniqueNames(
    (visit.staff ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
}
export function uniqueNames(names: string[]) {
  const unique = new Map<string, string>()
  for (const name of names) {
    if (!unique.has(fold(name))) unique.set(fold(name), name)
  }
  return [...unique.values()]
}
export function list(entries: Entry[], view: View, day = today()) {
  const [from, to] = dates(view, day)
  const query = fold(view.query?.trim() ?? '')
  const rows = entries.filter(
    ({ visit: v, confirmed, id, folder }) =>
      folder === view.folder &&
      confirmed === (view.page !== 'drafts') &&
      (!from || (v.date && v.date >= from)) &&
      (!to || (v.date && v.date <= to)) &&
      (!view.kind || v.kind === view.kind) &&
      (!view.staff || team(v).some((name) => fold(name) === fold(view.staff!))) &&
      (!query ||
        fold([id, v.kind, v.staff, v.start, v.end, v.date, formatDay(v.date)].join(' ')).includes(
          query,
        )),
  )
  if (view.folder) return rows.sort((a, b) => (b.movedAt ?? 0) - (a.movedAt ?? 0))
  if (view.page === 'drafts') return rows
  return rows.sort((a, b) =>
    ((b.visit.date ?? '') + (b.visit.start ?? '')).localeCompare(
      (a.visit.date ?? '') + (a.visit.start ?? ''),
    ),
  )
}
export function recordLabel({ id, confirmed, visit }: Entry) {
  return [confirmed ? 'Vizită' : 'Ciornă', id, visit.date, visit.start, visit.kind, visit.staff]
    .filter(Boolean)
    .join(' · ')
}

// The dashboard and assistant must agree on which row is first, including on Azi.
export function todayLists(entries: Entry[], day = today()) {
  const rows = list(entries, { period: 'today' }, day).reverse()
  const visibleVisits = rows.length
    ? rows
    : list(entries, { period: 'custom', to: shift(day, -1) }, day).slice(0, 5)
  return { rows, visibleVisits, drafts: list(entries, { page: 'drafts' }, day) }
}

export function isToday(view: View) {
  return !view.page || view.page === 'today'
}

export function recordDestination(
  view: View,
  row: Pick<Entry, 'id' | 'confirmed' | 'folder'>,
): View {
  if (isToday(view) && !row.folder) return { ...view, id: row.id }
  const page = row.confirmed ? 'visits' : 'drafts'
  return { ...(view.page === page ? view : {}), page, folder: row.folder, id: row.id }
}

export function detailRows(entries: Entry[], view: View) {
  if (!isToday(view)) return list(entries, view)
  const { drafts, visibleVisits } = todayLists(entries)
  return [...drafts, ...visibleVisits]
}

export function summary(entries: Entry[]) {
  const people = new Map<string, { name: string; count: number; minutes: number }>()
  let total = 0,
    count = 0
  for (const { visit, confirmed } of entries) {
    if (!confirmed) continue
    count++
    const elapsed = minutes(visit) ?? 0
    total += elapsed
    for (const name of team(visit)) {
      const key = fold(name)
      const row = people.get(key) ?? { name, count: 0, minutes: 0 }
      row.count++
      row.minutes += elapsed
      people.set(key, row)
    }
  }
  return {
    count,
    minutes: total,
    people: [...people.values()].sort((a, b) => b.count - a.count || b.minutes - a.minutes),
  }
}

export function reportSummary(rows: Entry[], staff?: string) {
  const { count, minutes, people } = summary(rows)
  return {
    count,
    minutes,
    staffParticipants: people.length,
    people: staff ? people.filter((p) => fold(p.name) === fold(staff)) : people,
  }
}

export function newDraft(id = 'V-' + crypto.randomUUID().slice(0, 8), actor = defaultActor): Entry {
  return {
    id,
    confirmed: false,
    owner: actor,
    visit: { ...blank },
  }
}
