import { scheduleError } from '../workspace/schedule'
import { DeleteDialog } from '../workspace/Management'
import { useManagement } from '../workspace/useManagement'
import { MousePointer2 } from 'lucide-react'
import { Button } from '@ui-sdk/react/button'
import { createControls } from '../workspace/controls'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { screenFor } from '../voice/screen'
import { Assistant } from '../voice/Assistant'
import { recordsOptions, useRecords } from '../workspace/useRecords'
import { matches, type RecordsApi } from '../workspace/records'
import type { Action } from '../voice/tools'
import { Dashboard, Help, Navigation } from '../workspace/Dashboard'
import { RecordList, RecordPager } from '../workspace/Worklist'
import { draftDetails, hasProcedureError } from '../workspace/procedures'
import { Editor } from '../workspace/Editor'
import { workspaceActions } from '../workspace/commands'
import {
  editable,
  detailRows,
  isToday,
  recordDestination,
  locationSchema,
  newDraft,
  type View,
} from '../workspace/data'

export const Route = createFileRoute('/')({
  validateSearch: (input): View => locationSchema.safeParse(input).data ?? {},
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(recordsOptions())
  },
  pendingComponent: () => (
    <p className="frame" role="status">
      Se încarcă fișele…
    </p>
  ),
  errorComponent: () => (
    <main className="frame">
      <div role="alert" className="warning">
        Nu am putut încărca datele.
        <button className="secondary" onClick={() => window.location.reload()}>
          Reîncarcă pagina
        </button>
      </div>
    </main>
  ),
  component: Home,
})

function Home() {
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <Workspace
      view={view}
      navigate={(search, replace) =>
        navigate({
          search,
          replace,
          viewTransition:
            !!view.id &&
            !search.id &&
            isToday(view) &&
            isToday(search) &&
            !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
          resetScroll: !replace && !(isToday(view) && isToday(search)),
        })
      }
    />
  )
}

export function Workspace({
  view,
  navigate,
  remote,
}: {
  remote?: RecordsApi
  view: View
  navigate: (view: View, replace?: boolean) => Promise<void>
}) {
  const {
    actor,
    patients,
    procedures,
    entries,
    change,
    commit,
    refresh,
    flush,
    generation,
    saved,
    problem,
    busy,
  } = useRecords(remote)
  const [notice, setNotice] = useState('')
  const form = useRef<Action | null>(null)
  const lastDraft = useRef<string>(undefined)
  const row = entries.find((e) => e.id === view.id)
  const flagged = new Set(
    entries
      .filter(
        (entry) =>
          editable(entry, actor) &&
          (hasProcedureError(entry, procedures) || scheduleError(entries, entry.visit, entry)),
      )
      .map((entry) => entry.id),
  )
  const home = isToday(view)
  const dayScroll = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (!home) return
    if (row) {
      if (window.scrollY) window.scrollTo(0, 0)
    } else if (dayScroll.current !== null) {
      if (window.scrollY !== dayScroll.current) window.scrollTo(0, dayScroll.current)
      dayScroll.current = null
    }
  }, [home, row?.id])
  const siblings = row ? detailRows(entries, view) : []
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(timeout)
  }, [notice])
  async function go(target: View, replace = false) {
    if (home && !view.id && target.id && isToday(target)) dayScroll.current = window.scrollY
    if (!isToday(target)) dayScroll.current = null
    void flush()
    await navigate(target, replace)
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  }
  async function create() {
    const draft = newDraft()
    if (!(await commit({ type: 'create', id: draft.id }))) return undefined
    await go(home ? { ...view, id: draft.id } : { page: 'drafts', id: draft.id })
    return draft.id
  }
  const { management, confirmDeletion } = useManagement(entries, commit, view, go, setNotice, actor)
  const [switching, setSwitching] = useState(false)
  const blocked = busy || switching || problem === 'conflict'
  async function switchProfile(staff: string) {
    if (blocked || management.pending.length || staff === actor) return
    setSwitching(true)
    try {
      if (!(await flush())) {
        setSwitching(false)
        return
      }
      const result = await fetch('/switch-account', {
        method: 'POST',
        body: new URLSearchParams({ staff }),
        signal: AbortSignal.timeout(10000),
      })
      if (result.status !== 204) throw new Error()
      window.location.replace('/')
    } catch {
      setNotice('Contul nu a putut fi schimbat. Reîncearcă.')
      setSwitching(false)
    }
  }
  const state = useRef({
    actor,
    view,
    patients,
    procedures,
    entries,
    go,
    create,
    management,
    saved: false,
    flush,
    blocked,
  })
  useLayoutEffect(() => {
    if (row && editable(row, actor)) lastDraft.current = row.id
    state.current = {
      actor,
      view,
      patients,
      procedures,
      entries,
      go,
      create,
      management,
      saved: saved && !busy && !problem,
      flush,
      blocked,
    }
  })
  const [controls] = useState(createControls)
  const [run] = useState(() =>
    workspaceActions(() => ({
      ...state.current,
      // Only the open draft exposes its procedure codes and notes. No review flags or register.
      details: draftDetails(
        state.current.entries.find((e) => e.id === state.current.view.id),
        state.current.procedures,
        state.current.actor,
      ),
      entries: state.current.entries.map(
        ({ id, confirmed, visit, owner, revises, movedAt, folder }) => ({
          id,
          confirmed,
          visit,
          owner,
          revises,
          movedAt,
          folder,
        }),
      ),
      controls,
      lastDraft: lastDraft.current,
      form: form.current,
    })),
  )
  const action: Action = async (name, args) => {
    if (state.current.blocked) return { ok: false, error: 'Verifică salvarea fișei.' }
    return run(name, args)
  }
  return (
    <div className="workspace" inert={switching}>
      <Navigation
        actor={actor}
        onSwitch={switchProfile}
        go={go}
        view={view}
        count={entries.filter((e) => editable(e, actor)).length}
      />
      <main className="frame" key={view.page ?? 'today'}>
        {problem && (
          <div role="alert" className="warning">
            {problem === 'conflict' ? (
              <>
                Datele s-au schimbat pe alt dispozitiv.{' '}
                {saved
                  ? 'Reîncarcă pagina înainte de a continua.'
                  : 'Copiază modificările nesalvate înainte de a reîncărca pagina.'}
                {!saved &&
                  entries
                    .filter((entry) => editable(entry, actor) && entry.id === view.id)
                    .map(({ id, visit }) => (
                      <p key={id}>{Object.values(visit).filter(Boolean).join(' · ')}</p>
                    ))}
                <button
                  className="secondary"
                  data-agent-hidden=""
                  onClick={() => window.location.reload()}
                >
                  Reîncarcă pagina
                </button>
              </>
            ) : (
              <>
                {problem === 'load'
                  ? 'Nu am putut încărca datele.'
                  : saved
                    ? 'Acțiunea nu a fost salvată. Încearcă din nou.'
                    : 'Nu am putut salva. Păstrează fila deschisă.'}
                <Button className="secondary" onClick={() => void (saved ? refresh() : flush())}>
                  {saved ? 'Actualizează' : 'Reîncearcă salvarea'}
                </Button>
              </>
            )}
          </div>
        )}
        <div
          inert={blocked}
          aria-busy={busy}
          className={home ? 'today-layout' : row ? 'split-record' : undefined}
        >
          {(home || (!view.id && view.page !== 'help')) && (
            <div className={home ? 'today-worklist' : undefined}>
              <Dashboard
                flagged={flagged}
                management={management}
                entries={entries}
                view={view}
                go={go}
                create={create}
              />
            </div>
          )}
          {row ? (
            <>
              <article className="record-document">
                <Editor
                  patients={patients}
                  procedures={procedures}
                  inToday={home}
                  key={row.id + generation}
                  pager={<RecordPager rows={siblings} view={view} go={go} />}
                  bridge={form}
                  row={row}
                  management={management}
                  saved={saved}
                  failed={!!problem}
                  scheduleIssue={editable(row, actor) ? scheduleError(entries, row.visit, row) : ''}
                  duplicates={editable(row, actor) ? matches(entries, row.visit, row, actor) : []}
                  open={(item) => go(recordDestination(view, item))}
                  change={(visit) => change({ type: 'visit', id: row.id, visit })}
                  review={(manual) => change({ type: 'review', id: row.id, manual })}
                  back={() => go({ ...view, id: undefined })}
                  confirm={async (separate) => {
                    if (!(await commit({ type: 'confirm', id: row.id, separate }))) return
                    const id = row.revises ?? row.id
                    setNotice(
                      row.revises
                        ? 'Vizită actualizată.'
                        : 'Vizită confirmată și inclusă în rapoarte.',
                    )
                    void go(home ? { ...view, id } : { page: 'visits', id }, true)
                  }}
                />
              </article>

              {!home && <RecordList flagged={flagged} rows={siblings} view={view} go={go} />}
            </>
          ) : view.id ? (
            <section className="page-title">
              <h1>Fișa nu a fost găsită</h1>
              <Button className="secondary" onClick={() => go({})}>
                Înapoi la Azi
              </Button>
            </section>
          ) : view.page === 'help' ? (
            <Help />
          ) : null}
        </div>
        <footer>Date fictive · Asistent OpenAI</footer>
      </main>
      {management.pending.length > 0 && (
        <DeleteDialog
          rows={entries.filter((e) => management.pending.includes(e.id))}
          cancel={management.cancel}
          confirm={async () => {
            await confirmDeletion()
            management.cancel()
          }}
        />
      )}
      {notice && (
        <p className="notification" role="status">
          {notice}
        </p>
      )}
      <div className="agent-pointer" aria-hidden="true">
        <span />
        <MousePointer2 />
      </div>
      <Assistant
        confirming={management.pending.length > 0}
        screen={screenFor(view, row, actor)}
        changeKey={() =>
          JSON.stringify([
            state.current.view,
            state.current.entries.find((e) => e.id === state.current.view.id),
          ])
        }
        action={action}
        notice={setNotice}
      />
    </div>
  )
}
