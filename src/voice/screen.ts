import { z } from 'zod'
import {
  editable,
  filters,
  fold,
  pages,
  pageTitles,
  periodFor,
  type Entry,
  type View,
} from '../workspace/data'
import { storedVisit } from '../visit'
import { roster } from '../workspace/roster'

const staffName = z.enum(roster.map((person) => person.name))
const visit = storedVisit.extend({
  staff: z
    .string()
    .max(100)
    .refine(
      (value) => !value || value.split(', ').every((name) => staffName.safeParse(name).success),
    )
    .nullable(),
})

// Only the record in view and structured filters belong in automatic context.
// The search text, review fields, other records and control labels stay out.
export const screenSchema = z.strictObject({
  page: z.enum(pages),
  filters: filters
    .omit({ query: true })
    .extend({
      staff: staffName.optional(),
      folder: z.enum(['archive', 'trash']).optional(),
      hasSearch: z.boolean().optional(),
    })
    .strict()
    .optional(),
  record: z
    .strictObject({
      id: z.string().regex(/^V(?:\d{1,8}|-[a-f0-9]{8})$/),
      status: z.enum(['draft', 'correction', 'confirmed', 'readOnly']),
      visit,
    })
    .optional(),
  missingRecord: z.boolean().optional(),
})
export type Screen = z.infer<typeof screenSchema>

export function screenFor(view: View, row?: Entry, actor?: string): Screen {
  const page = view.page ?? 'today'
  const screen: Screen = { page }
  if (page === 'visits' || page === 'reports' || page === 'drafts') {
    const period = periodFor(view)
    screen.filters = {
      period,
      ...(period === 'custom' && { from: view.from, to: view.to }),
      staff: roster.find((person) => fold(person.name) === fold(view.staff ?? ''))?.name,
      kind: view.kind,
      folder: view.folder,
      hasSearch: view.query ? true : undefined,
    }
  }
  if (view.id && !row) screen.missingRecord = true
  if (row && row.id === view.id) {
    const { date, kind, staff, start, end, locality, schedule } = row.visit
    screen.record = {
      id: row.id,
      status: row.confirmed
        ? 'confirmed'
        : !editable(row, actor)
          ? 'readOnly'
          : row.revises
            ? 'correction'
            : 'draft',
      visit: { date, kind, staff, start, end, locality, schedule },
    }
  }
  // An older record with nonstandard values must not break the workspace.
  const result = screenSchema.safeParse(screen)
  return result.success ? result.data : { page }
}

export function describeScreen(screen: Screen) {
  return `Screen data (${pageTitles[screen.page]}): ${JSON.stringify(screen)}`
}

export function greeting(screen: Screen, mode: 'chat' | 'voice') {
  if (screen.record?.status === 'draft' || screen.record?.status === 'correction')
    return 'Bună! Am ciorna în față. Te ascult.'
  return mode === 'voice' ? 'Bună, te ascult.' : 'Bună! Cu ce te pot ajuta?'
}
