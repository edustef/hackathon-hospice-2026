import { expect, test } from 'vitest'
import { screenFor, screenSchema } from '../src/voice/screen'
import { newDraft, seed } from '../src/workspace/data'

test('context uses the active record even when it opens inside Today', () => {
  const draft = {
    ...seed()[4],
    manual: { register: '987654', regulated: true, documentation: true },
  }
  const screen = screenFor({ id: draft.id }, draft)
  expect(screen).toEqual({
    page: 'today',
    record: { id: draft.id, status: 'draft', visit: draft.visit },
  })
  expect(JSON.stringify(screen)).not.toMatch(/manual|987654|documentation|regulated/)
  const correction = { ...newDraft(), revises: 'V101' }
  expect(screenFor({ page: 'drafts', id: correction.id }, correction).record?.status).toBe(
    'correction',
  )
  const visit = seed()[0]
  expect(screenFor({ page: 'visits', id: visit.id }, visit).record?.status).toBe('confirmed')
  expect(screenFor({ page: 'help' }, draft)).toEqual({ page: 'help' })
  expect(screenFor({ id: 'missing' })).toEqual({ page: 'today', missingRecord: true })
})

test('filters include effective periods but exclude free text and unknown names', () => {
  expect(screenFor({ page: 'reports', staff: 'ana', query: 'private' })).toEqual({
    page: 'reports',
    filters: { period: 'week', staff: 'Ana', hasSearch: true },
  })
  expect(
    screenFor({
      page: 'visits',
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-14',
      folder: 'archive',
      staff: 'private',
    }),
  ).toEqual({
    page: 'visits',
    filters: { period: 'custom', from: '2026-12-01', to: '2026-12-14', folder: 'archive' },
  })
})

test('automatic context rejects unapproved fields at every level', () => {
  const screen = screenFor({ id: 'V105' }, seed()[4])
  for (const candidate of [
    { ...screen, notes: 'blocked' },
    { ...screen, filters: { query: 'blocked' } },
    { ...screen, record: { ...screen.record, manual: {} } },
    { ...screen, record: { ...screen.record, id: 'arbitrary text' } },
    ...[{ medical: 'blocked' }, { staff: 'Unknown' }].map((extra) => ({
      ...screen,
      record: { ...screen.record, visit: { ...screen.record!.visit, ...extra } },
    })),
  ])
    expect(screenSchema.safeParse(candidate).success).toBe(false)
})
