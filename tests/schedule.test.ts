import { expect, test } from 'vitest'
import { homeVisit } from '../src/visit'
import { seed, shift, type LocalEntry } from '../src/workspace/data'
import { recordReducer } from '../src/workspace/records'
import { scheduleError } from '../src/workspace/schedule'
import { procedures } from './fixtures'

const apply = recordReducer(procedures)
const day = '2026-12-19'
const [, source] = seed(day)
function draft(start: string, staff = 'Eduard'): LocalEntry {
  return {
    ...source,
    id: 'draft',
    confirmed: false,
    visit: homeVisit({ ...source.visit, date: day, start, staff }),
  }
}
const confirm = { type: 'confirm', id: 'draft', separate: true } as const
const existing = {
  ...draft('10:00', 'Ana, Andrei'),
  id: 'other',
  owner: 'Ana',
  confirmed: true,
}

test('a visit may finish at 16:00 but a later or overnight interval stays a draft', () => {
  expect(apply([draft('14:30')], confirm)[0].confirmed).toBe(true)
  for (const start of ['14:31', '16:00', '23:45']) {
    const row = draft(start)
    const saved = apply([row], {
      type: 'visit',
      id: row.id,
      visit: { ...row.visit, end: '16:00' },
    })
    expect(saved[0].visit).toEqual(row.visit)
    expect(scheduleError([], row.visit)).toContain('16:00')
    expect(() => apply(saved, confirm)).toThrow()
  }
})

test('one shared professional blocks even a separate visit, regardless of record owner', () => {
  for (const start of ['08:31', '10:00', '11:29']) {
    const row = draft(start, 'Eduard, Andrei')
    expect(scheduleError([existing], row.visit)).toContain('Andrei')
    expect(() => apply([existing, row], confirm)).toThrow()
  }
  const exact = { ...source, visit: draft('10:00').visit }
  expect(() => apply([exact, draft('10:00')], confirm)).toThrow()
  for (const row of [draft('08:30', 'Andrei'), draft('11:30', 'Andrei'), draft('10:00')]) {
    expect(apply([existing, row], confirm)[1].confirmed).toBe(true)
  }
})

test('other dates, drafts and inactive visits leave the interval free', () => {
  const row = draft('09:30', 'Eduard, Andrei')
  const entries: LocalEntry[] = [
    { ...existing, visit: { ...existing.visit, date: shift(day, -1) } },
    { ...existing, id: 'unconfirmed', confirmed: false },
    { ...existing, id: 'archive', folder: 'archive' },
    { ...existing, id: 'trash', folder: 'trash' },
  ]
  expect(apply([row, ...entries], confirm)[0].confirmed).toBe(true)
})

test('corrections may replace their own interval but cannot overlap a teammate’s visit', () => {
  const row = { ...draft('09:15'), revises: source.id }
  expect(apply([source, row], confirm)).toMatchObject([{ id: source.id, confirmed: true }])
  expect(() =>
    apply([source, existing, { ...row, visit: draft('09:15', 'Eduard, Ana').visit }], confirm),
  ).toThrow()
})

test('restoring visits checks active rows, the end time and conflicts within a batch', () => {
  const archived = { ...source, folder: 'archive' as const }
  const deleted = { ...draft('10:00'), folder: 'trash' as const, confirmed: true }
  const restore = (...ids: string[]) => ({ type: 'move', ids, movedAt: 1 }) as const
  expect(() => apply([archived, deleted], restore(archived.id, deleted.id))).toThrow()
  expect(() => apply([source, deleted], restore(deleted.id))).toThrow()
  expect(() => apply([{ ...deleted, visit: draft('15:00').visit }], restore(deleted.id))).toThrow()
  expect(apply([archived, deleted], restore(archived.id))[0].folder).toBeUndefined()
})
