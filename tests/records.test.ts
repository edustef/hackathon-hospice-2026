// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { procedures } from './fixtures'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { seed, type LocalEntry } from '../src/workspace/data'
import {
  recordReducer,
  matches,
  saveInput,
  type Change,
  type RecordsApi,
} from '../src/workspace/records'
import { Conflict, recordsOptions, useRecords } from '../src/workspace/useRecords'

const applyChange = recordReducer(procedures)
afterEach(cleanup)

async function openWorkspace(remote: RecordsApi) {
  const client = new QueryClient()
  const options = recordsOptions(remote)
  await client.ensureQueryData(options)
  const { result } = renderHook(() => useRecords(remote), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  })
  return {
    snapshot: () => result.current,
    cached: () => client.getQueryData(options.queryKey),
    change: (action: Change) => act(() => result.current.change(action)),
    refresh: () =>
      act(async () => {
        await result.current.refresh()
      }),
    flush: () => act(async () => result.current.flush()),
    commit: (action: Change) => act(async () => result.current.commit(action)),
  }
}

const entries = seed('2026-12-16')
const draft = entries[4]
const visit = { ...draft.visit, end: '15:30' }
const edit: Change = { type: 'visit', id: draft.id, visit }

test('a stale client keeps unsaved changes until review, and a clean client sees saved drafts on return', async () => {
  let records = entries
  let version = 0
  const remote: RecordsApi = {
    load: async () => ({ procedures, revision: String(version), entries: records }),
    save: async (revision, actions) => {
      if (revision !== String(version)) throw new Conflict()
      records = actions.reduce(applyChange, records)
      return String(++version)
    },
  }
  const a = await openWorkspace(remote)
  const b = await openWorkspace(remote)
  a.change(edit)
  expect(a.snapshot().saved).toBe(false)
  expect(await a.flush()).toBe(true)
  await b.refresh()
  await waitFor(() => expect(b.snapshot().entries[0].visit).toEqual(visit))
  b.change({ ...edit, visit: { ...visit, start: '14:30', end: '16:00' } })
  await b.flush()
  a.change({ ...edit, visit: { ...visit, start: '15:30', end: '17:00' } })
  expect(await a.flush()).toBe(false)
  await a.refresh()
  expect(a.snapshot()).toMatchObject({ problem: 'conflict', saved: false })
  expect(a.snapshot().entries[0].visit.end).toBe('17:00')
  expect(records[0].visit.end).toBe('16:00')
})

test('a delayed refresh cannot clobber edits, retries preserve order and a failed confirmation never moves the row', async () => {
  let stored = { procedures, entries, revision: '1' }
  const load = async () => stored
  let resolve!: (value: Awaited<ReturnType<typeof load>>) => void
  const pending = new Promise<Awaited<ReturnType<typeof load>>>((done) => {
    resolve = done
  })
  const save = vi
    .fn<RecordsApi['save']>()
    .mockRejectedValueOnce(new Error())
    .mockImplementationOnce(async (_, actions) => {
      stored = { procedures, entries: actions.reduce(applyChange, entries), revision: '3' }
      return stored.revision
    })
    .mockRejectedValueOnce(new Error())
  const store = await openWorkspace({
    load: vi
      .fn(load)
      .mockImplementationOnce(load)
      .mockImplementationOnce(() => pending),
    save,
  })
  const refreshing = store.snapshot().refresh()
  store.change(edit)
  resolve({ procedures, entries, revision: '2' })
  await act(async () => {
    await refreshing
  })
  expect(await store.flush()).toBe(false)
  expect(store.snapshot().problem).toBe('save')
  expect(store.snapshot().entries[0].visit).toEqual(visit)
  store.change({
    type: 'review',
    id: draft.id,
    manual: { procedures: [{ code: 'HC41' }], register: '1', regulated: true, documentation: true },
  })
  expect(await store.flush()).toBe(true)
  expect(save.mock.calls[1][0]).toBe('1')
  expect(save.mock.calls[1][1].map((c) => c.type)).toEqual(['visit', 'review'])
  expect(await store.commit({ type: 'confirm', id: draft.id, separate: false })).toBe(false)
  expect(save.mock.calls[2][0]).toBe('3')
  expect(store.snapshot().entries[0]).toMatchObject({ id: draft.id, confirmed: false })
})

test('duplicates exclude the original under correction, inactive visits and inaccessible drafts', () => {
  const confirmed = entries[0]
  const copy = { ...draft, visit: confirmed.visit, revises: confirmed.id }
  expect(matches(entries, copy.visit, copy)).toEqual([])
  expect(
    matches(
      [
        { ...confirmed, folder: 'archive' },
        { ...confirmed, folder: 'trash' },
        { ...draft, owner: 'Ana' },
      ],
      visit,
    ),
  ).toEqual([])
  expect(matches(entries, { ...visit, kind: 'Telefonică' })).toEqual([])
  expect(matches(entries, { ...visit, staff: 'Eduard' })).toEqual([])
  expect(matches(entries, { ...visit, date: null })).toEqual([])
})

test('server mutations enforce ownership, human review and duplicate acknowledgement even for a stale UI', () => {
  const id = 'V-ab123456'
  const copy: LocalEntry = {
    ...draft,
    id,
    visit,
    manual: { procedures: [{ code: 'HC41' }], register: '2', documentation: true, regulated: true },
  }
  const list = [copy, ...entries]
  expect(() => applyChange(list, { type: 'confirm', id, separate: false })).toThrow()
  expect(() => applyChange(list, { type: 'confirm', id: draft.id, separate: true })).toThrow()
  expect(() => applyChange(list, { type: 'create', id: 'V-ab123457', revises: 'V103' })).toThrow()
  expect(() => applyChange(list, { type: 'deleteDrafts', ids: ['V101'] })).toThrow()
  const next = applyChange(list, { type: 'confirm', id, separate: true })
  expect(next[0].confirmed).toBe(true)
  expect(() => applyChange(next, { type: 'confirm', id, separate: true })).toThrow()
})

test('the server function validator rejects unknown fields, oversized batches and disguised confirmations', () => {
  const revision = crypto.randomUUID()
  expect(saveInput.parse({ revision, changes: [edit] }).changes).toEqual([edit])
  for (const key of ['manual', 'patient', 'confirmed', 'owner']) {
    expect(
      saveInput.safeParse({
        revision,
        changes: [{ ...edit, visit: { ...visit, [key]: true } }],
      }).success,
    ).toBe(false)
  }
  expect(saveInput.safeParse({ revision, changes: Array(101).fill(edit) }).success).toBe(false)
  expect(saveInput.safeParse({ revision: 'bad', changes: [edit] }).success).toBe(false)
})

test('the loader cache is reused and edits during a save drain in revision order without remounting the form', async () => {
  let records = entries
  let revision = '1'
  let release!: () => void
  const first = new Promise<void>((resolve) => {
    release = resolve
  })
  const load = vi.fn(async () => ({ procedures, entries: records, revision }))
  const save = vi.fn<RecordsApi['save']>(async (base, actions) => {
    if (base === '1') await first
    records = actions.reduce(applyChange, records)
    revision = String(Number(base) + 1)
    return revision
  })
  const store = await openWorkspace({ load, save })
  expect(load).toHaveBeenCalledTimes(1)
  store.change(edit)
  const saving = store.snapshot().flush()
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  const later = { ...edit, visit: { ...visit, start: '15:30', end: '17:00' } }
  store.change(later)
  await store.refresh()
  expect(load).toHaveBeenCalledTimes(1)
  expect(store.cached()?.revision).toBe('1')
  expect(store.snapshot().entries[0].visit.end).toBe('17:00')
  release()
  expect(await act(async () => saving)).toBe(true)
  expect(save.mock.calls).toEqual([
    ['1', [edit]],
    ['2', [later]],
  ])
  expect(store.cached()).toMatchObject({ revision: '3', generation: '1' })
  expect(store.snapshot().saved).toBe(true)
  expect(load).toHaveBeenCalledTimes(2)
  revision = '4'
  window.dispatchEvent(new Event('focus'))
  await waitFor(() => expect(store.snapshot().generation).toBe('4'))
})

test('confirmation drains edits first and refreshes the workspace only after the commit', async () => {
  let records = entries
  let revision = '1'
  const load = vi.fn(async () => ({ procedures, entries: records, revision }))
  const save = vi.fn<RecordsApi['save']>(async (base, changes) => {
    if (base !== revision) throw new Conflict()
    records = changes.reduce(applyChange, records)
    revision = String(Number(base) + 1)
    return revision
  })
  const store = await openWorkspace({ load, save })
  store.change(edit)
  store.change({
    type: 'review',
    id: draft.id,
    manual: {
      procedures: [{ code: 'HC41' }],
      register: '123',
      regulated: true,
      documentation: true,
    },
  })
  window.dispatchEvent(new Event('focus'))
  expect(load).toHaveBeenCalledOnce()
  expect(await store.commit({ type: 'confirm', id: draft.id, separate: true })).toBe(true)
  expect(
    save.mock.calls.map(([base, changes]) => [base, changes.map((item) => item.type)]),
  ).toEqual([
    ['1', ['visit', 'review']],
    ['2', ['confirm']],
  ])
  expect(load).toHaveBeenCalledTimes(2)
  expect(store.cached()?.entries[0]).toMatchObject({ id: draft.id, confirmed: true, visit })
})

test('the active profile owns new drafts and cannot change or delete another profile’s draft', () => {
  const asAna = recordReducer(procedures, 'Ana')
  const id = 'V-10101010'
  const records = asAna(entries, { type: 'create', id })
  expect(records[0].owner).toBe('Ana')
  expect(() => applyChange(records, { type: 'visit', id, visit })).toThrow()
  expect(() => asAna(records, { type: 'deleteDrafts', ids: [draft.id] })).toThrow()
  expect(() => asAna(records, { type: 'create', id: 'V-20202020', revises: 'V101' })).toThrow()
  expect(asAna(records, { type: 'create', id: 'V-20202020', revises: 'V103' })[0].revises).toBe(
    'V103',
  )
})
