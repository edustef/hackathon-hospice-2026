import type { Patient } from './patients'
import { restoreError, scheduleError } from './schedule'
import { z } from 'zod'
import { homeVisit, storedVisit, type Visit } from '../visit'
import {
  canManage,
  defaultActor,
  editable,
  emptyReview,
  fold,
  manualSchema,
  newDraft,
  owned,
  team,
  type Entry,
  type LocalEntry,
} from './data'
import { readyToConfirm, type Procedure } from './procedures'
import { resolveParticipants } from './roster'

export function matches(entries: Entry[], visit: Visit, current?: Entry, actor = defaultActor) {
  const people = team(visit).map(fold).sort().join(',')
  if (!visit.date || !visit.start || !visit.kind || !people) return []
  return entries.filter(
    (row) =>
      row.id !== current?.id &&
      row.id !== current?.revises &&
      !row.folder &&
      (row.confirmed || editable(row, actor)) &&
      row.visit.date === visit.date &&
      row.visit.start === visit.start &&
      row.visit.kind === visit.kind &&
      (!row.visit.patient || !visit.patient || row.visit.patient === visit.patient) &&
      team(row.visit).map(fold).sort().join(',') === people,
  )
}

const id = z.string().min(1).max(64)
const ids = z.array(id).min(1).max(500)
export const changeSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('create'),
    id: z.string().regex(/^V-[a-f0-9]{8}$/),
    revises: id.optional(),
  }),
  z.strictObject({ type: z.literal('visit'), id, visit: storedVisit }),
  z.strictObject({ type: z.literal('review'), id, manual: manualSchema }),
  z.strictObject({ type: z.literal('confirm'), id, separate: z.boolean() }),
  z.strictObject({
    type: z.literal('move'),
    ids,
    folder: z.enum(['archive', 'trash']).optional(),
    movedAt: z.number().int().positive(),
  }),
  z.strictObject({ type: z.literal('deleteDrafts'), ids }),
  z.strictObject({ type: z.literal('purgeVisits'), ids }),
])
export const saveInput = z.strictObject({
  revision: z.uuid(),
  expectedActor: z.string().max(40).optional(),
  changes: z.array(changeSchema).min(1).max(100),
})
export type SaveInput = z.infer<typeof saveInput>
export type Change = z.infer<typeof changeSchema>

export type Snapshot = {
  actor?: string
  patients?: Patient[]
  procedures: Procedure[]
  entries: LocalEntry[]
  revision: string
}
export type RecordsApi = {
  load: (signal?: AbortSignal) => Promise<Snapshot>
  save: (revision: string, changes: Change[], expectedActor?: string) => Promise<string>
}

export function recordReducer(
  procedures: Procedure[],
  actor = defaultActor,
  patients: Patient[] = [],
) {
  return function applyChange(entries: LocalEntry[], change: Change): LocalEntry[] {
    const reject = (): never => {
      throw new Error('Modificare nepermisă.')
    }
    if ('ids' in change) {
      const targets = entries.filter((row) => change.ids.includes(row.id))
      if (targets.length !== change.ids.length) return reject()
      if (change.type === 'purgeVisits') {
        if (!targets.every((row) => row.confirmed && row.folder === 'trash')) return reject()
        return entries
          .filter((row) => !targets.includes(row))
          .map((row) =>
            row.revises && change.ids.includes(row.revises) ? { ...row, revises: undefined } : row,
          )
      }
      if (change.type === 'deleteDrafts') {
        if (targets.some((row) => row.confirmed || row.folder || !owned(row, actor)))
          return reject()
        return entries.filter((row) => !targets.includes(row))
      }
      if (
        targets.some(
          (row) =>
            !canManage(row, change.folder ?? 'restore', actor) ||
            !row.confirmed ||
            (change.folder
              ? row.folder === 'trash' || (row.folder && change.folder === 'archive')
              : !row.folder),
        )
      )
        return reject()
      if (!change.folder && restoreError(entries, targets)) return reject()
      return entries.map((row) =>
        targets.includes(row) ? { ...row, folder: change.folder, movedAt: change.movedAt } : row,
      )
    }
    const row = entries.find((item) => item.id === change.id)
    if (change.type === 'create') {
      if (row) return reject()
      const draft: LocalEntry = newDraft(change.id, actor)
      if (change.revises) {
        const original = entries.find((item) => item.id === change.revises)
        if (
          !original?.confirmed ||
          original.folder ||
          !owned(original, actor) ||
          entries.some((item) => item.revises === original.id)
        )
          return reject()
        draft.revises = original.id
        draft.visit = homeVisit(original.visit)
        draft.manual = {
          ...original.manual,
          ...emptyReview,
        }
      }
      return [draft, ...entries]
    }
    if (!row || !editable(row, actor)) return reject()
    if (change.type === 'visit') {
      const { date, staff, start } = change.visit
      const visit = homeVisit({ ...row.visit, date, staff, start })
      for (const key of ['locality', 'patient', 'bloodPressure', 'pulse', 'oxygen'] as const) {
        if (change.visit[key] !== undefined) visit[key] = change.visit[key]
      }
      if (visit.patient && !patients.some((c) => c.id === visit.patient)) return reject()
      if (visit.staff) {
        const people = resolveParticipants(visit.staff)
        if (!people) return reject()
        visit.staff = people.join(', ')
      }
      return [{ ...row, visit }, ...entries.filter((item) => item !== row)]
    }
    if (change.type === 'review') {
      if (change.manual.procedures?.some((item) => !procedures.some((p) => p.code === item.code)))
        return reject()
      return [{ ...row, manual: change.manual }, ...entries.filter((item) => item !== row)]
    }

    if (
      (row.visit.patient && !patients.some((c) => c.id === row.visit.patient)) ||
      !readyToConfirm(row, procedures, actor) ||
      scheduleError(entries, row.visit, row) ||
      (!change.separate && matches(entries, row.visit, row, actor).length)
    )
      return reject()
    const original = entries.find((item) => item.id === row.revises)
    if (row.revises && (!original?.confirmed || original.folder || !owned(original, actor)))
      return reject()
    return entries
      .filter((item) => item !== original)
      .map((item) =>
        item === row
          ? { ...row, id: original?.id ?? row.id, confirmed: true, revises: undefined }
          : item,
      )
  }
}
