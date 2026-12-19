// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { flushSync } from 'react-dom'
import { Suspense, useState } from 'react'
import { procedures, patients } from './fixtures'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { recordsOptions } from '../src/workspace/useRecords'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { Workspace } from '../src/routes/index'
import {
  dates,
  list,
  seed,
  shift,
  type LocalEntry,
  summary,
  type View,
} from '../src/workspace/data'
import { recordReducer, type RecordsApi } from '../src/workspace/records'
import { today } from '../src/visit'
import { destination, workspaceActions } from '../src/workspace/commands'
import { startCall } from '../src/voice/live'

// jsdom does not implement modal dialog methods.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function () {
  this.open = false
}

vi.mock('../src/voice/live', () => ({ startCall: vi.fn() }))

const applyChange = recordReducer(procedures, undefined, patients)
let stored: LocalEntry[] = seed()
let version = 0
const remote: RecordsApi = {
  load: async () => ({ procedures, patients, entries: stored, revision: String(version) }),
  save: async (revision, actions) => {
    expect(revision).toBe(String(version))
    stored = actions.reduce(applyChange, stored)
    return String(++version)
  },
}
afterEach(() => {
  cleanup()
  stored = seed()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
function Harness({ initial = {} }: { initial?: View }) {
  const [view, setView] = useState(initial)
  const [client] = useState(() => {
    const cache = new QueryClient()
    const revision = String(version)
    cache.setQueryData(recordsOptions(remote).queryKey, {
      entries: stored,
      patients,
      procedures,
      revision,
      generation: revision,
    })
    return cache
  })
  return (
    <QueryClientProvider client={client}>
      <Suspense>
        <Workspace
          remote={remote}
          view={view}
          navigate={async (next) => flushSync(() => setView(next))}
        />
      </Suspense>
    </QueryClientProvider>
  )
}
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))

test('weekly boundaries cover Monday through Sunday and drafts never count as visits', () => {
  const day = '2026-12-16'
  const entries = seed(day)
  expect(dates({ period: 'week' }, day)).toEqual(['2026-12-14', '2026-12-20'])
  expect(dates({ period: 'lastWeek' }, day)).toEqual(['2026-12-07', '2026-12-13'])
  expect(dates({ period: 'month' }, '2024-02-14')).toEqual(['2024-02-01', '2024-02-29'])
  expect(summary(entries).count).toBe(entries.length - 3)
  expect(summary(list(entries, { period: 'today' }, day))).toMatchObject({ count: 4, minutes: 360 })
  expect(list(entries, { period: 'week', staff: 'Eduard' }, day)).toHaveLength(6)
  expect(
    list(
      entries,
      { period: 'custom', from: day, to: day, kind: 'La domiciliu', query: '07:30' },
      day,
    ),
  ).toHaveLength(1)
  const shared = entries[0]
  shared.visit.staff = 'Eduard, Andrei, eduard'
  expect(summary([shared])).toEqual({
    count: 1,
    minutes: 90,
    people: [
      { name: 'Eduard', count: 1, minutes: 90 },
      { name: 'Andrei', count: 1, minutes: 90 },
    ],
  })
})

const liveNavigation = {
  period: null,
  from: null,
  to: null,
  staff: null,
  kind: null,
  query: null,
  page: 'reports',
  id: null,
}

test('GPT-Live null placeholders work like omitted chat filters without relaxing navigation permissions', () => {
  expect(destination.parse(liveNavigation)).toStrictEqual({ page: 'reports' })
  expect(destination.parse({ ...liveNavigation, period: 'week', staff: 'Eduard' })).toStrictEqual({
    page: 'reports',
    period: 'week',
    staff: 'Eduard',
  })
  for (const invalid of [
    { page: null },
    { page: 'confirm' },
    { medical: null },
    { period: 'unknown' },
    { from: 'bad date' },
  ]) {
    expect(destination.safeParse({ ...liveNavigation, ...invalid }).success).toBe(false)
  }
})

test('reports expose only the dated summary and open the same visits for the signed-in user', async () => {
  const entries = seed()
  let view: View = { page: 'reports' }
  const run = workspaceActions(() => ({
    view,
    entries,
    saved: true,
    go: async (target) => {
      view = target
    },
    create: vi.fn(),
    form: null,
  }))
  const initial = await run('read_workspace', {})
  expect(initial).toMatchObject({
    account: { firstName: 'Eduard', lastName: 'Stefan' },
    filters: { period: 'week' },
  })
  expect(initial).not.toHaveProperty('records')
  const personal = await run('navigate', { ...liveNavigation, staff: 'me' })
  const rows = list(entries, { page: 'visits', period: 'week', staff: 'Eduard' })
  expect(personal).toMatchObject({
    filters: { period: 'week', staff: 'Eduard' },
    totals: {
      count: rows.length,
      staffParticipants: summary(rows).people.length,
      people: [{ name: 'Eduard', count: rows.length }],
    },
  })
  expect(personal).not.toHaveProperty('records')
  expect(await run('open_staff_visits', { staff: 'Eduard Stefan' })).toMatchObject({
    page: 'visits',
    filters: { staff: 'Eduard', period: 'week' },
    records: rows,
  })
  expect(view).toEqual({ page: 'visits', period: 'week', staff: 'Eduard' })
  await run('navigate', { page: 'reports', staff: 'team', period: 'lastWeek' })
  expect(view).toEqual({ page: 'reports', period: 'lastWeek' })
  expect(await run('navigate', { page: 'reports', resetFilters: true })).toMatchObject({
    filters: { page: 'reports', period: 'week' },
  })
  expect(view.staff).toBeUndefined()
})

test('opening a colleague preserves the selected dates, type and search and checks the result', async () => {
  const entries = seed('2026-12-16')
  const initial: View = {
    page: 'reports',
    staff: 'Andrei',
    period: 'custom',
    from: '2026-12-14',
    to: '2026-12-16',
    kind: 'La domiciliu',
    query: '07:30',
  }
  let view = initial
  const run = workspaceActions(() => ({
    view,
    entries,
    saved: true,
    go: async (target) => {
      view = target
    },
    create: vi.fn(),
    form: null,
  }))
  expect(await run('open_staff_visits', { staff: null })).toMatchObject({
    ok: true,
    page: 'visits',
    matches: 1,
  })
  expect(view).toEqual({ ...initial, page: 'visits' })
  expect(await run('open_staff_visits', { staff: 'me', period: 'all' })).toMatchObject({
    ok: false,
  })
  const stale = workspaceActions(() => ({
    view,
    entries,
    saved: true,
    go: async () => {},
    create: vi.fn(),
    form: null,
  }))
  expect(await stale('open_staff_visits', { staff: 'Eduard' })).toMatchObject({ ok: false })
})

test('the same muted call can create two drafts, inspect a report, resume and correct only its target', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configured: true })),
  )
  const close = vi.fn(),
    silence = vi.fn()
  vi.mocked(startCall).mockImplementation((callbacks) => {
    callbacks.started()
    return {
      close: () => {
        close()
        callbacks.stopped()
      },
      silence,
      mute: vi.fn(),
      message: () => true,
    }
  })
  const { unmount } = render(<Harness />)
  await screen.findByLabelText('Asistent vocal')
  click('Deschide conversația')
  click('Începe apelul')
  await screen.findByLabelText('Oprește vocea asistentului')
  click('Oprește vocea asistentului')
  expect(silence).toHaveBeenCalledWith(true)
  const [callbacks] = vi.mocked(startCall).mock.calls[0]
  const action = async (name: string, args: object = {}) => {
    const result = await callbacks.action(name, args)
    return result as { ok: boolean; draftId?: string; totals?: { count: number } }
  }
  const go = (page: string, args: object = {}) => action('navigate', { page, ...args })
  const first = await go('new')
  expect(first.draftId).toBeTruthy()
  expect((button('Confirmă vizita') as HTMLButtonElement).disabled).toBe(true)
  const second = await go('new')
  expect(second.draftId).not.toEqual(first.draftId)
  const draftId = second.draftId
  expect(await action('update_visit', { draftId: first.draftId, start: '09:45' })).toMatchObject({
    ok: false,
  })
  expect(await action('update_visit', { draftId, medical: 'blocked' })).toMatchObject({ ok: false })
  expect(await action('confirm_visit', { draftId })).toMatchObject({ ok: false })
  expect(await action('delete_visit', { draftId })).toMatchObject({ ok: false })
  expect(
    await action('update_visit', {
      draftId,
      date: today(),
      staff: 'Eduard, Andrei',
      start: '13:30',
    }),
  ).toMatchObject({ ok: true, visit: { minutes: 90, end: '15:00', kind: 'La domiciliu' } })
  await screen.findByText('Până la 15:00')
  await go('help')
  await screen.findByText('Ce îi pot cere asistentului?')
  expect(await action('navigate', liveNavigation)).toMatchObject({
    ok: true,
    page: 'reports',
    filters: { page: 'reports' },
  })
  await screen.findByRole('heading', { name: 'Rapoarte' })
  const before = await action('navigate', { ...liveNavigation, period: 'week', staff: 'Eduard' })
  expect(before.totals?.count).toBeGreaterThan(0)
  expect(await action('open_staff_visits', { staff: 'me' })).toMatchObject({
    ok: true,
    page: 'visits',
    filters: { period: 'week', staff: 'Eduard' },
  })
  await screen.findByRole('heading', { name: 'Vizite' })
  expect(document.querySelectorAll('.record')).toHaveLength(before.totals!.count!)
  expect((await go('resume')).draftId).toBe(draftId)
  expect(await action('update_visit', { draftId, start: '14:00' })).toMatchObject({ ok: true })
  await screen.findByText('Până la 15:30')
  expect(screen.getByLabelText('Oprește vocea asistentului').getAttribute('aria-pressed')).toBe(
    'true',
  )
  expect(startCall).toHaveBeenCalledTimes(1)
  expect(close).not.toHaveBeenCalled()
  click('Închide')
  const labels = createAgent()
    .snapshot()
    .map((x) => x.label)
  expect(labels).toContain('Ora de început')
  expect(labels).not.toContain('Ora de terminare')
  expect(labels).not.toContain('Procedură')
  expect(document.querySelector('.sheet .kind')).toBeNull()
  expect(labels).not.toContain('Confirmă vizita')
  expect(labels).toContain('Șterge ciorna')
  expect(labels).not.toContain('Confirmă ștergerea')
  expect(labels).not.toContain('Mesaj pentru asistent')
  expect(stored[0].confirmed).toBe(false)
  unmount()
  render(<Harness initial={{ page: 'drafts', id: draftId }} />)
  await screen.findByText('Până la 15:30')
  expect((button('Confirmă vizita') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Procedură'), { target: { value: 'HC50' } })
  fireEvent.click(screen.getByLabelText('Documentație medicală și câmpuri reglementate'))
  expect((button('Confirmă vizita') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Este o vizită separată'))
  click('Confirmă vizita')
  await screen.findByText('Vizită confirmată')
  expect(screen.queryByText('Confirmă vizita')).toBeNull()
  click('Rapoarte')
  click('Vizite · Eduard')
  await waitFor(() =>
    expect(document.querySelectorAll('.record').length).toBe(before.totals!.count + 1),
  )
})

test('a late chat action is dropped after a manual switch and save failures stay visible', async () => {
  const unavailable = vi.spyOn(remote, 'save').mockRejectedValue(new Error())
  try {
    let resolve!: (r: Response) => void
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise<Response>((done) => {
          resolve = done
        }),
    )
    render(<Harness />)
    await screen.findByText('Vizită nouă')
    click('Vizită nouă')
    expect((await screen.findByRole('alert')).textContent).toContain('Acțiunea nu a fost salvată')
    await screen.findByLabelText('Asistent vocal')
    click('Deschide conversația')
    fireEvent.input(screen.getByLabelText('Mesaj pentru asistent'), {
      target: { value: 'Ciornă nouă' },
    })
    click('Trimite mesajul')
    click('Vizite')
    await act(async () =>
      resolve(Response.json({ call: { name: 'navigate', arguments: '{"page":"new"}' } })),
    )
    await screen.findByText(/Pagina sau fișa s-a schimbat/)
    expect(screen.getByRole('heading', { name: 'Vizite' })).toBeTruthy()
  } finally {
    unavailable.mockRestore()
  }
})

async function connect(initial: View = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configured: true })),
  )
  vi.mocked(startCall).mockImplementation((callbacks) => {
    callbacks.started()
    return { close: vi.fn(), silence: vi.fn(), mute: vi.fn(), message: () => true }
  })
  render(<Harness initial={initial} />)
  await screen.findByLabelText('Asistent vocal')
  click('Deschide conversația')
  click('Începe apelul')
  await screen.findByLabelText('Oprește vocea asistentului')
  const [{ action }] = vi.mocked(startCall).mock.calls[0]
  return action
}

test('Azi stays mounted when opening, editing and closing either kind of record', async () => {
  const run = await connect({ page: 'today' })
  const day = document.querySelector('.today-worklist')!
  const draft = day.querySelector<HTMLButtonElement>('.pending-list .record')!
  const visit = day.querySelector<HTMLButtonElement>('.daily .record')!
  fireEvent.click(visit)
  expect(await run('read_visit', {})).toMatchObject({ page: 'today', id: 'V101' })
  expect(visit.getAttribute('aria-current')).toBe('true')
  expect(button('Azi').getAttribute('aria-current')).toBe('page')
  expect(await run('open_row', { list: 'drafts', index: 1 })).toMatchObject({
    ok: true,
    page: 'today',
    draftId: 'V105',
  })
  expect(draft.getAttribute('aria-current')).toBe('true')
  expect(await run('update_visit', { draftId: 'V105', start: '14:15' })).toMatchObject({
    saved: true,
  })
  expect(draft.textContent).toContain('15:45')
  expect(await run('manage_records', { operation: 'trash' })).toMatchObject({ ok: true })
  click('Anulează')
  expect(await run('use_control', { ref: 'Închide detaliile' })).toMatchObject({
    ok: true,
    page: 'today',
  })
  expect(document.querySelector('.record-document')).toBeNull()
  expect(document.querySelector('.today-worklist')).toBe(day)
  expect(day.querySelector('[aria-current=true]')).toBeNull()
})

test('open a team view and move between filtered visits from the detail pane', async () => {
  const run = await connect()
  const filters = { page: 'visits', period: 'week', staff: 'Ana' } as const
  const rows = list(stored, filters)
  expect(await run('use_control', { ref: 'Vizualizări și echipă' })).toMatchObject({ ok: true })
  expect(
    await run('use_control', { ref: 'Vizitele din această săptămână · Ana Radu' }),
  ).toMatchObject({ ok: true, filters })
  expect(await run('open_row', { index: 1 })).toMatchObject({
    ok: true,
    id: rows[0].id,
    listPosition: { index: 1, count: rows.length },
  })
  const items = document.querySelectorAll<HTMLButtonElement>('.inbox-scroll button')
  expect(items).toHaveLength(rows.length)
  expect(items[0].getAttribute('aria-current')).toBe('true')
  const press = vi.spyOn(items[1], 'click')
  expect(await run('open_row', { index: 2 })).toMatchObject({
    ok: true,
    id: rows[1].id,
    filters,
    listPosition: { index: 2 },
  })
  expect(press).toHaveBeenCalledOnce()
  expect(items[1].getAttribute('aria-current')).toBe('true')
  expect(await run('use_control', { ref: 'Fișa anterioară' })).toMatchObject({
    ok: true,
    id: rows[0].id,
    filters,
  })
  expect(await run('use_control', { ref: 'Fișa următoare' })).toMatchObject({
    ok: true,
    id: rows[1].id,
    filters,
  })
  expect(await run('use_control', { ref: 'Înapoi la lista de vizite' })).toMatchObject({
    ok: true,
    filters,
    matches: rows.length,
  })
})

test('look up a breakdown without navigating, show those visits, open every row and return to the same list', async () => {
  const from = '2026-12-14',
    to = '2026-12-20'
  stored = seed('2026-12-16')
  // Historic records retain their original visit types and duration.
  Object.assign(stored[1].visit, { kind: 'Telefonică', end: '09:15' })
  const run = await connect({ page: 'reports', period: 'custom', from, to })
  const filters = { period: 'custom', from, to, staff: 'Eduard' }
  const result = await run('lookup_visits', { staff: 'me', kind: null, period: null })
  expect(result).toMatchObject({
    ok: true,
    screenChanged: false,
    filters,
    totals: { count: 6, minutes: 465 },
    byKind: [
      { kind: 'La domiciliu', count: 5, minutes: 450 },
      { kind: 'Telefonică', count: 1, minutes: 15 },
    ],
  })
  expect(screen.getByRole('heading', { name: 'Rapoarte' })).toBeTruthy()
  expect(await run('show_lookup', { kind: null })).toMatchObject({
    ok: true,
    page: 'visits',
    filters,
    matches: 6,
  })
  expect(await run('open_row', { index: 7 })).toMatchObject({ ok: false })
  const starts = ['12:00', '10:30', '09:00', '07:30', '13:30', '09:00']
  for (const [i, start] of starts.entries()) {
    const row = document.querySelectorAll<HTMLButtonElement>('.record')[i]
    const press = vi.spyOn(row, 'click')
    expect(await run('open_row', { index: i + 1, list: null })).toMatchObject({
      ok: true,
      confirmed: true,
      visit: { start },
    })
    expect(press).toHaveBeenCalledOnce()
    expect(screen.getByRole('heading', { name: 'Vizită confirmată' })).toBeTruthy()
    expect(screen.getByText(start)).toBeTruthy()
    expect(
      await run('use_control', { ref: 'Înapoi la lista de vizite', value: null }),
    ).toMatchObject({ ok: true, page: 'visits', filters, matches: 6 })
  }
  expect(await run('navigate', { page: 'open', id: 'V102' })).toMatchObject({ id: 'V102', filters })
  expect(await run('show_lookup', { kind: 'Telefonică' })).toMatchObject({
    ok: true,
    filters: { ...filters, kind: 'Telefonică' },
    matches: 1,
  })
  expect(
    await run('lookup_visits', { staff: 'team', resetFilters: true, period: 'custom', from, to }),
  ).toMatchObject({ totals: { count: 8 } })
})

// Check the rendered application independently of the SDK registry. Composite
// date/time segments share a single labelled action. Only staff can commit changes.
function checkCoverage(controls: { label: string; action: string }[]) {
  const elements = document.querySelectorAll<HTMLElement>(
    '.workspace :is(button,a[href],input:not([type=hidden]),select,textarea,summary,[contenteditable=true],[tabindex],[role=button],[role=link],[role=switch],[role=checkbox],[role=tab],[role=combobox])',
  )
  const expected = new Map<Element, string>()
  for (const el of elements) {
    if (el.closest('.assistant') || el.matches('[data-slot=select-form-input]')) continue
    const name = el.getAttribute('aria-label') ?? el.textContent?.trim()
    if (el.closest('[data-agent-hidden]')) {
      expect([
        'Confirmă vizita',
        'Schimbă contul demo',
        'Confirmă ștergerea',
        'Șterge definitiv',
        'Procedură',
        'Adaugă procedură',
        'Notițe',
        'Răspuns pentru notițe',
        'Adaugă la notițe',
        'Sari peste întrebare',
        'Documentație medicală și câmpuri reglementate',
        'Este o vizită separată',
        'Reîncarcă pagina',
        'Deconectare',
      ]).toContain(name)
      continue
    }
    const field = el.closest('.cell')
    const label = field?.querySelector('[data-slot=field-label]')?.textContent ?? name
    expect(label, el.outerHTML.slice(0, 120)).toBeTruthy()
    const action =
      field || label === 'Notițe'
        ? 'update_visit'
        : el.matches('button:not([role=combobox]),a[href]')
          ? 'press'
          : 'setValue'
    expect(
      controls.filter((c) => c.label === label && c.action === action),
      label,
    ).toHaveLength(1)
    expected.set(field ?? el, label!)
  }
  const procedureList = document.querySelector('.workspace [aria-label="Coduri proceduri"]')
  if (procedureList) {
    expected.set(procedureList, 'Coduri proceduri')
    expect(controls).toContainEqual(
      expect.objectContaining({ label: 'Coduri proceduri', action: 'update_visit' }),
    )
  }
  expect(controls.map((c) => c.label).sort()).toEqual([...expected.values()].sort())
}

test('all interactive dashboard controls have a named assistant action in every supported screen state', async () => {
  const run = await connect()
  const check = async () => {
    const view = (await run('read_workspace', {})) as {
      controls: { ref: string; label: string; action: string }[]
    }
    checkCoverage(view.controls)
    return view.controls
  }
  const use = async (ref: string, value?: string) => {
    const result = await run('use_control', { ref, value })
    expect(result, ref).toMatchObject({ ok: true })
    return result
  }
  const home = await check()
  expect(screen.getByRole('heading', { name: 'Bună, Eduard!' })).toBeTruthy()
  expect(screen.getByLabelText('Rezumatul zilei')).toBeTruthy()
  await use('Vizualizări și echipă')
  await check()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(button('Vizualizări și echipă').getAttribute('aria-expanded')).toBe('false')
  await use(home.find((c) => c.label === 'Timp în vizite azi')!.ref)
  await check()
  await use('Perioada', 'Interval ales')
  await use('De la', '2026-12-01')
  await use('Până la', '2026-12-31')
  await use('Membru al echipei', 'Eduard')
  await use('Tipul vizitei', 'Telefonică')
  await use('Caută în listă', 'inexistent')
  await check()
  await use('Șterge căutarea')
  await use('Resetează filtrele')
  await check()
  await use('Vezi vizitele')
  await check()
  await use('Ciorne')
  await check()
  await use('Hospice Emanuel, acasă')
  expect(await run('open_row', { index: 1, list: 'drafts' })).toMatchObject({ draftId: 'V105' })
  await check()
  await use('Șterge ciorna')
  expect(screen.getByRole('dialog')).toBeTruthy()
  for (const ref of [
    'Confirmă vizita',
    'Confirmă ștergerea',
    'Închide',
    'Trimite mesajul',
    'Echipa',
  ]) {
    expect(await run('use_control', { ref, value: ref === 'Echipa' ? 'Ana' : null })).toMatchObject(
      { ok: false },
    )
  }
  await use('Anulează')
  await use('Închide ciorna')
  await use('Azi')
  expect(await run('open_row', { index: 1, list: 'visits' })).toMatchObject({ id: 'V101' })
  await check()
  await use('Închide detaliile')
  await check()
  await use('Ajutor')
  await check()
  expect(
    await run('use_control', { ref: home.find((c) => c.label === 'Vezi toate')!.ref }),
  ).toMatchObject({ ok: false })
}, 15000)

test('an empty day shows earlier active visits without changing daily totals or assistant row order', async () => {
  stored = seed(shift(today(), -1))
  stored[0].folder = 'archive'
  stored[1].folder = 'trash'
  const run = await connect()
  const dashboard = (await run('read_workspace', {})) as {
    controls: { label: string; action: string }[]
    records: { id: string }[]
  }
  expect(screen.getByRole('heading', { name: 'Vizite recente' })).toBeTruthy()
  expect(document.querySelectorAll('.daily .record')).toHaveLength(5)
  expect(dashboard).toMatchObject({ totals: { count: 0, minutes: 0 }, matches: 0 })
  expect(dashboard.records.slice(0, 5).map((r) => r.id)).toEqual(
    list(stored, { page: 'visits' })
      .slice(0, 5)
      .map((r) => r.id),
  )
  checkCoverage(dashboard.controls)
  const id = dashboard.records[0].id
  expect(document.querySelector('.daily .record')?.getAttribute('aria-label')).toContain(id)
  expect(await run('open_row', { list: 'visits', index: 1 })).toMatchObject({ ok: true, id })
})

test('a missing record still offers a way back to the assistant', async () => {
  const run = await connect({ page: 'visits', id: 'missing' })
  const result = (await run('read_workspace', {})) as {
    controls: { label: string; action: string }[]
  }
  checkCoverage(result.controls)
  expect(await run('use_control', { ref: 'Înapoi la Azi' })).toMatchObject({
    ok: true,
    page: 'today',
  })
})

test('only a person can permanently delete the latest two drafts and drafts have no folders', async () => {
  const run = await connect({ page: 'drafts' })
  const ids = ['V105', 'V106']
  const manage = (operation: string, options: object = {}) =>
    run('manage_records', { operation, ...options })
  const read = () => stored
  expect(await manage('trash', { latest: 4 })).toMatchObject({ ok: false })
  expect(await manage('trash', { latest: 2, ids: null })).toMatchObject({
    ok: true,
    awaitingDeleteConfirmation: ids,
    selected: ids,
  })
  expect(read().filter((r) => r.folder)).toHaveLength(0)
  expect(await run('use_control', { ref: 'Confirmă ștergerea' })).toMatchObject({ ok: false })
  expect(await manage('restore', { ids })).toMatchObject({ ok: false })
  click('Anulează')
  expect(read().filter((r) => r.folder)).toHaveLength(0)
  expect(await manage('trash')).toMatchObject({ ok: true, awaitingDeleteConfirmation: ids })
  expect(screen.getByText(/Ștergerea este permanentă/)).toBeTruthy()
  expect(await run('use_control', { ref: 'Șterge definitiv' })).toMatchObject({ ok: false })
  click('Șterge definitiv')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(
    read()
      .filter((r) => !('confirmed' in r && r.confirmed))
      .map((r) => r.id),
  ).toEqual(['V107'])
  for (const id of ids)
    expect(await run('navigate', { page: 'open', id })).toMatchObject({ ok: false })
  for (const name of ['Active', 'Arhivă', 'Șterse recent', 'Arhivează', 'Restabilește']) {
    expect(screen.queryByRole('button', { name })).toBeNull()
  }
  for (const folder of ['archive', 'trash']) {
    expect(await run('navigate', { page: 'drafts', folder })).toMatchObject({ ok: false })
  }
  for (const operation of ['archive', 'restore']) {
    expect(await manage(operation, { ids: ['V107'] })).toMatchObject({ ok: false })
  }
})
test('visit deletion remains recoverable and removing a correction leaves the original intact', async () => {
  const run = await connect({ page: 'visits', period: 'today' })
  const ids = ['V101', 'V102']
  const manage = (operation: string, targets: string[] = ids) =>
    run('manage_records', { operation, ids: targets })
  expect(await manage('select')).toMatchObject({ ok: true, selected: ids })
  const view = (await run('read_workspace', {})) as {
    controls: { label: string; action: string }[]
  }
  checkCoverage(view.controls)
  expect(await manage('trash')).toMatchObject({ ok: true, awaitingDeleteConfirmation: ids })
  expect(screen.getByText(/Le poți recupera/)).toBeTruthy()
  click('Confirmă ștergerea')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await run('navigate', { page: 'visits', folder: 'trash' })).toMatchObject({ matches: 2 })
  expect(await manage('restore')).toMatchObject({ ok: true, matches: 0 })
  expect(await run('navigate', { page: 'visits', period: 'today' })).toMatchObject({ matches: 4 })
  const draft = (await manage('edit', ['V101'])) as { draftId: string }
  expect(await manage('trash', [draft.draftId])).toMatchObject({ ok: true })
  expect(screen.getByText(/Vizita originală rămâne neschimbată/)).toBeTruthy()
  click('Șterge definitiv')
  await screen.findByRole('heading', { name: 'Ciorne' })
  expect(await run('navigate', { page: 'open', id: 'V101' })).toMatchObject({
    confirmed: true,
    visit: { start: '07:30' },
  })
})
test('only an owned visit can be revised, sign-off and register never enter tools and human confirmation replaces the original once', async () => {
  const run = await connect({ page: 'visits', period: 'today' })
  const manage = (operation: string, ids: string[]) => run('manage_records', { operation, ids })
  for (const operation of ['edit', 'archive']) {
    expect(await manage(operation, ['V103'])).toMatchObject({ ok: false })
  }
  expect(await manage('archive', ['V103', 'V104'])).toMatchObject({ ok: false })
  expect(await manage('archive', ['V101', 'V102'])).toMatchObject({ ok: true, matches: 2 })
  await run('navigate', { page: 'visits', folder: 'archive' })
  expect(await manage('restore', ['V101', 'V102'])).toMatchObject({ ok: true })
  await run('navigate', { page: 'visits', period: 'today' })
  const { draftId } = (await manage('edit', ['V104'])) as { draftId: string }
  expect(draftId).toBeTruthy()
  expect(await run('update_visit', { draftId, staff: 'Eduard, Bogdan' })).toMatchObject({
    ok: false,
  })
  expect(
    await run('update_visit', {
      draftId,
      staff: 'Eduard Stefan, Mihai, Mihai',
      start: '11:30',
    }),
  ).toMatchObject({
    ok: true,
    visit: { staff: 'Eduard, Mihai', minutes: 90, end: '13:00' },
    scheduleError: expect.stringContaining('Eduard'),
  })
  expect(await run('lookup_visits', { period: 'today', staff: 'team' })).toMatchObject({
    totals: { count: 4, minutes: 360 },
  })
  expect((button('Confirmă vizita') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Procedură'), { target: { value: 'HC50' } })
  fireEvent.click(screen.getByLabelText('Documentație medicală și câmpuri reglementate'))
  for (const key of ['procedure', 'register', 'documentation', 'regulated', 'manual']) {
    expect(await run('update_visit', { draftId, [key]: true })).toMatchObject({ ok: false })
  }
  expect(await run('use_control', { ref: 'Procedură', value: 'HC41' })).toMatchObject({
    ok: false,
  })
  expect(screen.getByRole('alert').textContent).toContain('10:30–12:00')
  expect((button('Confirmă vizita') as HTMLButtonElement).disabled).toBe(true)
  expect(await run('update_visit', { draftId, start: '12:00' })).toMatchObject({ ok: true })
  expect(screen.queryByRole('alert')).toBeNull()
  const checkPrivate = (data: unknown) =>
    expect(JSON.stringify(data)).not.toMatch(/documentation|regulated|register|manual":/)
  checkPrivate(await run('read_workspace', {}))
  checkPrivate(await run('navigate', { page: 'drafts' }))
  expect(await run('navigate', { page: 'resume' })).toMatchObject({ draftId })
  expect((screen.getByLabelText('Procedură') as HTMLSelectElement).value).toBe('HC50')
  click('Confirmă vizita')
  await screen.findByText('Vizită confirmată')
  expect(await run('read_visit', {})).toMatchObject({
    id: 'V104',
    confirmed: true,
    visit: { end: '13:30' },
  })
  const totals = await run('lookup_visits', { period: 'today', staff: 'team' })
  checkPrivate(totals)
  expect(totals).toMatchObject({ totals: { count: 4, minutes: 360 } })
})

test('one-tap calls stay compact through speech and actions, and chat expands without reconnecting', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configured: true })),
  )
  vi.mocked(startCall).mockImplementation((callbacks) => {
    callbacks.started()
    return {
      close: () => callbacks.stopped(),
      silence: vi.fn(),
      mute: vi.fn(),
      message: () => true,
    }
  })
  render(<Harness initial={{ page: 'drafts' }} />)
  const bar = await screen.findByLabelText('Asistent vocal')
  click('Începe apelul')
  expect(bar.dataset.activity).toBe('connecting')
  await screen.findByLabelText('Închide')
  const [callbacks] = vi.mocked(startCall).mock.calls[0]
  expect(bar.dataset.open).toBeUndefined()
  expect(screen.queryByLabelText('Mesaj pentru asistent')).toBeNull()
  const bars = Array.from(bar.querySelectorAll<HTMLElement>('.mark i'))
  expect(bars).toHaveLength(6)
  const title = bar.querySelector('.bar-title')
  act(() => callbacks.level(0.7, [0, 0.2, 0.4, 0.7, 0.5, 0.1]))
  expect(bars[2].style.getPropertyValue('--energy')).toBe('0.4')
  expect(bar.dataset.activity).toBe('input')
  act(() => {
    callbacks.level(0)
    callbacks.thinking(true)
  })
  expect(bar.dataset.activity).toBe('thinking')
  act(() => {
    callbacks.thinking(false)
    callbacks.speaking(true)
  })
  expect(bar.dataset.activity).toBe('output')
  expect(bar.querySelector('.bar-title')).toBe(title)
  expect(title?.textContent).toBe('În apel')
  expect(bar.querySelector('.mark i')).toBe(bars[0])
  act(() => callbacks.speaking(false))
  const result = callbacks.action('manage_records', { operation: 'trash', latest: 2 })
  await waitFor(() => expect(['working', 'confirm']).toContain(bar.dataset.activity))
  await result
  await waitFor(() => expect(bar.dataset.activity).toBe('confirm'))
  click('Anulează')
  expect(bar.dataset.open).toBeUndefined()
  await screen.findByLabelText('Asistent vocal')
  click('Deschide conversația')
  expect(screen.getByLabelText('Mesaj pentru asistent')).toBeTruthy()
  expect(startCall).toHaveBeenCalledOnce()
  click('Minimizează')
  click('Închide')
  expect(bar.dataset.activity).toBe('idle')
  expect(bar.dataset.open).toBeUndefined()
})

test('dictation finds the existing draft before creating, asks before changing it, and can resume the same ID', async () => {
  const run = await connect()
  const visit = {
    date: today(),
    staff: 'Andrei, Eduard Stefan',
    start: '14:00',
  }
  const before = stored.length
  expect(await run('start_visit', visit)).toMatchObject({
    ok: true,
    created: false,
    possibleDuplicates: [{ id: 'V105', confirmed: false, visit: { end: '15:30' } }],
  })
  expect(stored.length).toBe(before)
  expect(await run('navigate', { page: 'open', id: 'V105' })).toMatchObject({ draftId: 'V105' })
  expect(await run('update_visit', { draftId: 'V105', start: '14:30' })).toMatchObject({
    saved: true,
    possibleDuplicates: [],
    visit: { minutes: 90 },
  })
  await run('navigate', { page: 'reports' })
  expect(await run('navigate', { page: 'resume' })).toMatchObject({
    draftId: 'V105',
    visit: { end: '16:00' },
  })
  expect(stored.length).toBe(before)
  expect(await run('start_visit', { ...visit, start: '07:30' })).toMatchObject({
    created: false,
    possibleDuplicates: [{ id: 'V101', confirmed: true }],
  })
  expect(await run('start_visit', { ...visit, start: '13:00' })).toMatchObject({
    ok: true,
    saved: true,
    visit: { start: '13:00', end: '14:30' },
  })
  expect(stored.length).toBe(before + 1)
})

test('gradual entry warns on matching participants and time, permits opening the match and keeps separate confirmation human-only', async () => {
  const run = await connect()
  const { draftId } = (await run('navigate', { page: 'new' })) as { draftId: string }
  const update = (patch: object) => run('update_visit', { draftId, ...patch })
  await update({ date: today(), start: '14:00' })
  expect(screen.queryByLabelText('Posibil duplicat')).toBeNull()
  expect(await update({ staff: 'Andrei, Eduard' })).toMatchObject({
    possibleDuplicates: [{ id: 'V105' }],
  })
  const inventory = (await run('read_workspace', {})) as {
    controls: { label: string; action: string }[]
  }
  checkCoverage(inventory.controls)
  expect(await run('use_control', { ref: 'Este o vizită separată' })).toMatchObject({ ok: false })
  expect(await update({ start: '13:00' })).toMatchObject({ possibleDuplicates: [] })
  expect(screen.queryByLabelText('Posibil duplicat')).toBeNull()
  await update({ start: '14:00' })
  expect(await run('use_control', { ref: 'Deschide ciorna V105' })).toMatchObject({
    draftId: 'V105',
  })
  expect(stored.find((entry) => entry.id === draftId)?.visit.start).toBe('14:00')
})

test('pressing the new visit control waits for the database before reporting the active draft', async () => {
  const run = await connect()
  const save = remote.save
  const delayed = vi.spyOn(remote, 'save').mockImplementation(async (...args) => {
    await new Promise((resolve) => setTimeout(resolve, 120))
    return save(...args)
  })
  try {
    expect(await run('use_control', { ref: 'Vizită nouă' })).toMatchObject({
      ok: true,
      draftId: expect.any(String),
      saved: true,
    })
  } finally {
    delayed.mockRestore()
  }
})

test('assistant uses each folder button and the new visit button, including from another page', async () => {
  const run = await connect({ page: 'visits' })
  for (const [label, folder] of [
    ['Arhivă', 'archive'],
    ['Șterse recent', 'trash'],
    ['Active', undefined],
  ] as const) {
    const press = vi.spyOn(button(label), 'click')
    const nav = vi.spyOn(button('Vizite'), 'click')
    expect(await run('navigate', { page: 'visits', folder })).toMatchObject({ ok: true })
    expect(press).toHaveBeenCalledOnce()
    expect(nav).not.toHaveBeenCalled()
  }
  await run('navigate', { page: 'reports' })
  expect(await run('navigate', { page: 'visits', folder: 'archive' })).toMatchObject({
    ok: true,
    filters: { folder: 'archive' },
  })
  const newVisit = vi.spyOn(button('Vizită nouă'), 'click')
  expect(await run('navigate', { page: 'new' })).toMatchObject({
    ok: true,
    draftId: expect.any(String),
  })
  expect(newVisit).toHaveBeenCalledOnce()
}, 15000)

test('team visit deletion and permanent removal each wait for a separate human confirmation', async () => {
  const run = await connect({ page: 'visits', period: 'today' })
  const ids = ['V103', 'V104']
  const remove = () => run('manage_records', { operation: 'trash', ids })
  expect(await remove()).toMatchObject({ awaitingDeleteConfirmation: ids })
  expect(stored.filter((e) => e.folder)).toHaveLength(0)
  click('Confirmă ștergerea')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await run('navigate', { page: 'visits', folder: 'trash' })
  expect(await remove()).toMatchObject({ awaitingDeleteConfirmation: ids })
  expect(await run('use_control', { ref: 'Șterge definitiv' })).toMatchObject({ ok: false })
  expect(stored.filter((e) => e.folder === 'trash')).toHaveLength(2)
  click('Șterge definitiv')
  await waitFor(() => expect(stored.some((e) => ids.includes(e.id))).toBe(false))
})

test('typed chat corrects the open draft and returns only administrative details', async () => {
  const draft = stored.find((row) => row.id === 'V105')!
  draft.manual = {
    procedures: [{ code: 'HC50' }],
    register: '987654',
    regulated: false,
    documentation: false,
  }
  const call = {
    name: 'update_visit',
    arguments: JSON.stringify({ draftId: draft.id, start: '14:45' }),
    call_id: 'edit',
  }
  const post = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ reply: 'Am corectat ora.' }),
  )
  post.mockResolvedValueOnce(Response.json({ call }))
  vi.stubGlobal('fetch', post)
  render(<Harness initial={{ page: 'drafts', id: draft.id }} />)
  await screen.findByLabelText('Asistent vocal')
  click('Deschide conversația')
  fireEvent.input(screen.getByLabelText('Mesaj pentru asistent'), {
    target: { value: 'Am început la 14:45.' },
  })
  click('Trimite mesajul')
  await screen.findByText('Am corectat ora.', {}, { timeout: 3000 })
  expect(post).toHaveBeenCalledTimes(2)
  const first = String(post.mock.calls[0][1].body)
  expect(first).not.toMatch(/HC50|987654|manual|V106/)
  expect(JSON.parse(first).screen).toMatchObject({
    page: 'drafts',
    record: { status: 'draft', id: 'V105', visit: { start: '14:00', end: '15:30' } },
  })
  const [url, options] = post.mock.calls[1]
  expect(url).toBe('/api/workspace')
  const body = String(options.body)
  expect(body).not.toContain('987654')
  expect(JSON.parse(body).screen.record.visit.end).toBe('16:15')
  expect(JSON.parse(JSON.parse(body).steps[0].output)).toMatchObject({ ok: true, saved: true })
  expect(stored.find((row) => row.id === draft.id)).toMatchObject({
    confirmed: false,
    visit: { start: '14:45', end: '16:15' },
    manual: draft.manual,
  })
  expect(startCall).not.toHaveBeenCalled()
})

test('a call starts on the visible draft and tracks the latest view without reopening earlier records', async () => {
  const draft = stored.find((row) => row.id === 'V105')!
  draft.manual = {
    procedures: [{ code: 'HC50' }],
    register: '987654',
    regulated: false,
    documentation: true,
  }
  const run = await connect({ id: draft.id })
  const [{ screen: current }] = vi.mocked(startCall).mock.calls[0]
  expect(screen.getByText('Bună! Am ciorna în față. Te ascult.')).toBeTruthy()
  expect(current()).toMatchObject({
    page: 'today',
    record: { id: 'V105', status: 'draft', visit: { start: '14:00' } },
  })
  expect(JSON.stringify(current())).not.toMatch(/HC50|manual|987654|V106/)
  await run('open_row', { list: 'drafts', index: 2 })
  expect(current().record?.id).toBe('V106')
  expect(await run('update_visit', { draftId: draft.id, start: '14:45' })).toMatchObject({
    ok: false,
  })
  await run('navigate', { page: 'reports', period: 'month', staff: 'Ana' })
  expect(current()).toEqual({ page: 'reports', filters: { period: 'month', staff: 'Ana' } })
  expect(startCall).toHaveBeenCalledOnce()
  expect(stored.filter((row) => !row.confirmed)).toHaveLength(3)
})

test('procedure warnings follow team edits and notes require the scoped draft tool', async () => {
  const run = await connect({ page: 'drafts', id: 'V105' })
  const select = screen.getByLabelText('Procedură')
  const confirm = button('Confirmă vizita') as HTMLButtonElement
  fireEvent.change(select, { target: { value: 'HC40' } })
  fireEvent.click(screen.getByLabelText('Documentație medicală și câmpuri reglementate'))
  expect(screen.getByRole('alert').textContent).toContain('necesar un medic')
  expect(confirm.disabled).toBe(true)
  expect(await run('update_visit', { draftId: 'V105', staff: 'Eduard, Ana' })).toMatchObject({
    ok: true,
  })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(confirm.disabled).toBe(false)
  fireEvent.input(screen.getByLabelText('Notițe'), { target: { value: 'Detaliu privat' } })
  fireEvent.change(screen.getByLabelText('Răspuns pentru notițe'), {
    target: { value: 'Coordonator fictiv' },
  })
  click('Adaugă la notițe')
  expect(screen.getByText('Ce revenire ați stabilit cu echipa?')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Răspuns pentru notițe'), {
    target: { value: 'Luni dimineața' },
  })
  click('Adaugă la notițe')
  await screen.findByText('Ciornă salvată')
  expect(stored[0].manual?.notes).toContain('Luni dimineața')
  expect(stored[0].manual?.notes).toContain('Coordonator fictiv')
  expect(stored[0].manual?.notes).toContain('Detaliu privat')
  expect(await run('read_visit', {})).toMatchObject({
    procedures: ['HC40'],
    notes: expect.stringContaining('Coordonator fictiv'),
  })
  expect(await run('update_visit', { draftId: 'V105', notes: 'Schimbat' })).toMatchObject({
    ok: true,
    saved: true,
    notes: 'Schimbat',
  })
  expect(stored[0].manual?.notes).toBe('Schimbat')
  expect(await run('use_control', { ref: 'Notițe', value: 'Schimbat' })).toMatchObject({
    ok: false,
  })

  expect(await run('update_visit', { draftId: 'V105', staff: 'Eduard' })).toMatchObject({
    ok: true,
  })
  expect(confirm.disabled).toBe(true)
  expect(stored[0].confirmed).toBe(false)
})

test('only mismatched drafts are marked across all lists until corrected', async () => {
  const run = await connect()
  expect(document.querySelectorAll('.draft-list .review-badge')).toHaveLength(2)
  expect(document.querySelectorAll('.daily .review-badge')).toHaveLength(0)
  await run('navigate', { page: 'drafts' })
  expect(document.querySelectorAll('.record .review-badge')).toHaveLength(2)
  await run('navigate', { page: 'open', id: 'V106' })
  expect(document.querySelectorAll('.inbox-list .review-badge')).toHaveLength(2)
  expect(screen.getByRole('alert').textContent).toContain('medic')
  await run('update_visit', { draftId: 'V106', staff: 'Eduard, Ana' })
  expect(document.querySelectorAll('.inbox-list .review-badge')).toHaveLength(1)
  await run('navigate', { page: 'open', id: 'V107' })
  expect(screen.getByRole('alert').textContent).toContain('fizioterapeut')
  fireEvent.change(screen.getByLabelText('Procedură'), { target: { value: 'HC41' } })
  expect(document.querySelectorAll('.review-badge')).toHaveLength(0)
  expect(stored.filter((row) => !row.confirmed)).toHaveLength(3)
})

test('personal visits and assistant identity follow the chosen demo account', async () => {
  const run = workspaceActions(() => ({
    actor: 'Ana',
    entries: seed().filter((row) => row.confirmed),
    view: {},
    saved: true,
    form: null,
    create: vi.fn(),
    go: vi.fn(),
  }))
  expect(await run('read_workspace', {})).toMatchObject({
    account: { firstName: 'Ana', role: 'Medic' },
  })
  expect(await run('lookup_visits', { staff: 'me' })).toMatchObject({ filters: { staff: 'Ana' } })
})

test('multiple procedures keep separate prompts, reject duplicates and count as one visit', async () => {
  await connect({ page: 'drafts', id: 'V105' })
  const total = summary(stored)
  fireEvent.change(screen.getByLabelText('Procedură'), { target: { value: 'HC48' } })
  click('Adaugă procedură')
  const second = screen.getByLabelText('Procedură 2')
  expect(second.querySelector('option[value="HC48"]')).toBeNull()
  fireEvent.change(second, { target: { value: 'HC40' } })
  expect(screen.getByRole('alert').textContent).toContain('HC40')
  fireEvent.change(second, { target: { value: 'HC50' } })
  click('Sari peste întrebare')
  click('Sari peste întrebare')
  expect(screen.getByText('Ce resurse pentru autoîngrijire ați lăsat?')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Documentație medicală și câmpuri reglementate'))
  click('Confirmă vizita')
  await screen.findByText('Vizită confirmată')
  expect(stored.find((r) => r.id === 'V105')?.manual?.procedures).toEqual([
    { code: 'HC48' },
    { code: 'HC50' },
  ])
  expect(summary(stored)).toMatchObject({ count: total.count + 1, minutes: total.minutes + 90 })
})

test('late and conflicting times stay editable and cannot be bypassed as separate visits', async () => {
  const draftId = 'V105'
  const run = await connect({ page: 'drafts', id: draftId })
  const update = (start: string) => run('update_visit', { draftId, start })
  const confirm = button('Confirmă vizita') as HTMLButtonElement
  fireEvent.change(screen.getByLabelText('Procedură'), { target: { value: 'HC50' } })
  fireEvent.click(screen.getByLabelText('Documentație medicală și câmpuri reglementate'))
  expect(confirm.disabled).toBe(false)
  expect(await update('14:31')).toMatchObject({
    saved: true,
    scheduleError: expect.stringContaining('16:00'),
    visit: { end: '16:01', nextStep: expect.stringContaining('14:30') },
  })
  expect(screen.getByRole('alert').textContent).toContain('16:00')
  expect(confirm.disabled).toBe(true)
  await update('07:30')
  expect(screen.getByRole('alert').textContent).toContain('07:30–09:00')
  expect(screen.queryByLabelText('Este o vizită separată')).toBeNull()
  expect(confirm.disabled).toBe(true)
  expect(await run('read_visit', {})).toMatchObject({
    scheduleError: expect.stringContaining('07:30–09:00'),
  })
  await update('14:30')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(confirm.disabled).toBe(false)
})

test('dictation fills the fictional patient, measurements, notes and all four procedures without confirming', async () => {
  const run = await connect()
  const details = {
    patient: 'David Popescu',
    date: '2026-12-19',
    staff: 'Eduard',
    start: '08:30',
    procedures: ['HC40', 'HC42', 'HC46', 'HC52'],
    bloodPressure: '80/20',
    pulse: '75',
    oxygen: '90',
    notes: 'Familia a fost informată despre necesitatea mișcării.',
  }
  const result = await run('start_visit', details)
  expect(result).toMatchObject({
    ok: true,
    saved: true,
    patient: { name: 'David Popescu', locality: 'Sânmartin', county: 'Bihor' },
    roleErrors: [expect.stringContaining('HC40')],
    visit: { end: '10:00', bloodPressure: '80/20' },
  })
  expect(stored[0]).toMatchObject({
    confirmed: false,
    visit: {
      patient: 'C001',
      locality: 'Sânmartin',
      bloodPressure: '80/20',
      pulse: '75',
      oxygen: '90',
    },
    manual: {
      procedures: details.procedures.map((code) => ({ code })),
      notes: details.notes,
      documentation: false,
      regulated: false,
    },
  })
  expect(
    (screen.getByLabelText('Documentație medicală și câmpuri reglementate') as HTMLInputElement)
      .checked,
  ).toBe(false)
})

test('patient matching resolves X, handles accents and never guesses between two patients', async () => {
  const run = await connect()
  const before = stored.length
  expect(await run('find_patient', { name: '  DARIA muresan ' })).toMatchObject({
    patient: { id: 'C003', locality: 'Borș' },
  })
  expect(await run('start_visit', { patient: 'Popescu' })).toMatchObject({
    ok: false,
    matches: [{ name: 'David Popescu' }, { name: 'Mara Popescu' }],
  })
  expect(await run('start_visit', { patient: 'Fără potrivire' })).toMatchObject({
    ok: false,
    matches: [],
  })
  expect(stored).toHaveLength(before)
  const { draftId } = (await run('start_visit', {
    patient: 'Pacientul X',
    locality: 'Oradea',
  })) as { draftId: string }
  expect(stored[0].visit).toMatchObject({ patient: 'C004', locality: 'Oradea' })
  expect(await run('update_visit', { draftId, patient: 'Popescu' })).toMatchObject({ ok: false })
  expect(stored[0].visit.patient).toBe('C004')
  expect(await run('update_visit', { draftId, patient: 'David Popescu' })).toMatchObject({
    ok: true,
    patient: { id: 'C001' },
    visit: { locality: 'Sânmartin' },
  })
  expect(await run('navigate', { page: 'drafts' })).toMatchObject({ ok: true })
  await run('navigate', { page: 'open', id: draftId })
  expect(screen.getByText(/Strada Exemplu 12/)).toBeTruthy()
  expect(await run('read_visit', {})).toMatchObject({ patient: { name: 'David Popescu' } })
  expect(() =>
    applyChange(stored, {
      type: 'visit',
      id: draftId,
      visit: { ...stored[0].visit, patient: 'C999' },
    }),
  ).toThrow()
})

test('typed chat applies a single simulated Romanian dictation action and leaves sign-off untouched', async () => {
  const args = {
    patient: 'X',
    locality: 'Sânmartin',
    staff: 'Eduard',
    date: '2026-12-19',
    start: '08:30',
    bloodPressure: '80/20',
    pulse: '75',
    oxygen: '90',
    procedures: ['HC40', 'HC42', 'HC46', 'HC52'],
    notes: 'Am discutat cu familia despre mișcare.',
  }
  const call = { name: 'start_visit', arguments: JSON.stringify(args), call_id: 'fictional' }
  const post = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ reply: 'Ciorna este salvată.' }),
  )
  post.mockResolvedValueOnce(Response.json({ call }))
  vi.stubGlobal('fetch', post)
  render(<Harness />)
  await screen.findByLabelText('Asistent vocal')
  click('Deschide conversația')
  fireEvent.input(screen.getByLabelText('Mesaj pentru asistent'), {
    target: {
      value:
        'Am fost singur la pacientul X în Sânmartin pe 19 decembrie 2026, 08:30–10:00. Proceduri 40, 42, 46, 52. Tensiune 80 cu 20, puls 75, saturație 90%. Am discutat cu familia despre mișcare.',
    },
  })
  click('Trimite mesajul')
  await screen.findByText('Ciorna este salvată.', {}, { timeout: 4000 })
  const result = JSON.parse(JSON.parse(String(post.mock.calls[1][1].body)).steps[0].output)
  expect(result).toMatchObject({
    ok: true,
    saved: true,
    patient: { id: 'C004' },
    procedures: args.procedures,
    notes: args.notes,
    visit: { end: '10:00', bloodPressure: '80/20', pulse: '75', oxygen: '90' },
  })
  expect(stored[0].confirmed).toBe(false)
  expect(await screen.findByDisplayValue(args.notes)).toBeTruthy()
})
