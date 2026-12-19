import type { Patient } from './patients'
import { vitals } from '../visit'
import { ReviewBadge, VisitProperties } from './Worklist'
import { RecordActions } from './Management'
import { Button } from '@ui-sdk/react/button'
import {
  ArrowLeft,
  X,
  Check,
  CheckCheck,
  CircleCheck,
  ClipboardPenLine,
  ChevronRight,
  LockKeyhole,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react'
import { VisitFields, useVisitForm } from '../VisitFields'
import { ProcedureFields } from './ProcedureFields'
import { hasProcedureError, readyToConfirm, restrictedManeuver, type Procedure } from './procedures'
import { VisitNotes } from './VisitNotes'
import { requiredFields, homeVisit, minutes, nextStep, type ReportKey, type Visit } from '../visit'
import { createVisitActions, type Action } from '../voice/tools'
import {
  editable,
  type Management,
  complete,
  emptyReview,
  formatDay,
  type Entry,
  type LocalEntry,
  type ManualReview,
} from './data'

export function Editor({
  row,
  patients,
  procedures,
  inToday,
  pager,
  scheduleIssue,
  duplicates,
  open,
  review,
  bridge,
  back,
  change,
  confirm,
  management,
  saved,
  failed,
}: {
  inToday: boolean
  pager: ReactNode
  patients: Patient[]
  procedures: Procedure[]
  row: LocalEntry
  scheduleIssue: string
  duplicates: Entry[]
  open: (row: Entry) => Promise<void>
  review: (value: ManualReview) => void
  bridge: RefObject<Action | null>
  back: () => void
  change: (visit: Visit) => void
  confirm: (separate: boolean) => void
  management: Management
  saved: boolean
  failed: boolean
}) {
  const [highlight, setHighlight] = useState<ReportKey[]>([])
  const editing = editable(row, management.actor)
  const [error, setError] = useState('')
  const form = useVisitForm(row.visit)
  useLayoutEffect(() => {
    if (!editing) return
    const action: Action = createVisitActions(
      () => homeVisit(form.state.values),
      setError,
      () => bridge.current === action,
    )
    bridge.current = action
    return () => {
      bridge.current = null
    }
  }, [bridge, form, editing])
  useEffect(() => {
    if (!highlight.length) return
    const timeout = setTimeout(() => setHighlight([]), 1700)
    return () => clearTimeout(timeout)
  }, [highlight])
  const [accepted, accept] = useState('')
  const signature = JSON.stringify([row.visit, duplicates.map((item) => item.id)])
  const separate = duplicates.length > 0 && accepted === signature
  const manual = row.manual ?? emptyReview
  const selected = (manual.procedures ?? []).flatMap((item) => {
    const procedure = procedures.find((p) => p.code === item.code)
    return procedure
      ? [{ ...procedure, label: item.doctorOnly ? restrictedManeuver : procedure.label }]
      : []
  })
  const mismatch = hasProcedureError(row, procedures)
  const ready =
    !scheduleIssue &&
    readyToConfirm(row, procedures, management.actor) &&
    (!duplicates.length || separate)
  const total = minutes(row.visit)
  return (
    <>
      <div className="document-toolbar">
        {inToday ? (
          <>
            <Button
              className="close-detail"
              aria-label="Închide detaliile"
              title="Închide detaliile"
              onClick={back}
            >
              <X />
            </Button>
            <span className="crumb">{row.id}</span>
          </>
        ) : (
          <>
            {' '}
            <Button
              className="back"
              aria-label={row.confirmed ? 'Înapoi la lista de vizite' : 'Înapoi la lista de ciorne'}
              onClick={back}
            >
              <ArrowLeft /> {row.confirmed ? 'Vizite' : 'Ciorne'}
            </Button>
            <span className="crumb">
              <ChevronRight />
              {row.id}
            </span>
          </>
        )}
        {pager}
        <RecordActions rows={[row]} management={management} />
      </div>
      <div className="page-title">
        <div>
          <h1>
            {row.confirmed
              ? 'Vizită confirmată'
              : row.revises
                ? 'Corectează vizita'
                : 'Fișa vizitei'}
          </h1>
          <p>
            {!editing ? (
              formatDay(row.visit.date, true)
            ) : saved ? (
              <>
                <CheckCheck /> Ciornă salvată {(mismatch || scheduleIssue) && <ReviewBadge />}
              </>
            ) : failed ? (
              'Modificări nesalvate'
            ) : (
              'Se salvează…'
            )}
          </p>
        </div>
      </div>
      {row.revises && (
        <p className="correction-note">
          Corectezi fișa {row.revises}. Vizita originală rămâne în rapoarte până confirmi
          modificările.
        </p>
      )}
      {duplicates.length > 0 && (
        <section className="warning duplicates" aria-label="Posibil duplicat">
          <div role="status">
            <strong>Verifică dacă este aceeași vizită</strong>
            <p>
              {formatDay(row.visit.date)} · {row.visit.start} · {row.visit.kind} · {row.visit.staff}
            </p>
          </div>
          {duplicates.map((item) => (
            <Button className="secondary" key={item.id} onClick={() => open(item)}>
              {item.confirmed ? 'Deschide vizita' : 'Deschide ciorna'} {item.id}
            </Button>
          ))}
          {!scheduleIssue && (
            <label data-agent-hidden="">
              <input
                type="checkbox"
                aria-label="Este o vizită separată"
                checked={separate}
                onChange={(event) => accept(event.target.checked ? signature : '')}
              />
              Este o vizită separată
            </label>
          )}
        </section>
      )}
      <div className="columns editor">
        <section className="card sheet">
          <h2>{editing ? 'Detaliile vizitei' : row.visit.kind}</h2>
          {!editing ? (
            <VisitProperties row={row} patient={patients.find((c) => c.id === row.visit.patient)} />
          ) : (
            <>
              <VisitFields
                form={form}
                patients={patients}
                highlight={highlight}
                change={(key, value, source) => {
                  if (form.state.values[key] === value) return
                  setError('')
                  form.setFieldValue(key, value)
                  if (key === 'patient' && source !== 'agent') {
                    const patient = patients.find((c) => c.id === value)
                    if (patient) form.setFieldValue('locality', patient.locality)
                  }
                  setHighlight((keys) => [
                    ...keys.filter((k) => k !== key),
                    ...(source === 'agent' ? [key] : []),
                  ])
                  change(homeVisit(form.state.values))
                }}
              />
              {!vitals.safeParse(row.visit).success && (
                <p role="alert" className="error">
                  Verifică valorile. Scrie tensiunea în formatul 120/80, pulsul în cifre și
                  saturația între 0 și 100.
                </p>
              )}
              {scheduleIssue && (
                <p className="error" role="alert" id="schedule-error">
                  {scheduleIssue}
                </p>
              )}
              <ProcedureFields row={row} catalog={procedures} review={review} />
              <VisitNotes
                procedures={selected}
                notes={manual.notes ?? ''}
                change={(notes) => review({ ...manual, notes })}
              />
              <p className="hint">Demo · Folosește doar pacienți și date fictive.</p>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </>
          )}
        </section>
        <aside className="card review">
          <h2>
            {!editing ? (
              <>
                <CircleCheck />{' '}
                {row.folder
                  ? row.folder === 'archive'
                    ? 'În arhivă'
                    : 'Ștearsă recent'
                  : 'Vizită înregistrată'}
              </>
            ) : (
              <>
                <ClipboardPenLine /> Verifică fișa
              </>
            )}
          </h2>
          {editing && (
            <p aria-live="polite">
              {scheduleIssue
                ? 'Verifică intervalul vizitei înainte de confirmare.'
                : ready
                  ? 'Verifică datele înainte de confirmare. După confirmare, vizita intră în rapoarte.'
                  : duplicates.length && !separate
                    ? 'Verifică fișa găsită înainte de confirmare.'
                    : complete(row.visit)
                      ? 'Verifică procedurile și documentația înainte de confirmare.'
                      : requiredFields.every((key) => row.visit[key]?.trim()) && (total ?? 0) > 0
                        ? 'Verifică numele colegilor.'
                        : nextStep(row.visit)}
            </p>
          )}
          {editing ? (
            <section className="manual" data-agent-hidden="">
              <h3>
                <LockKeyhole />
                Completare manuală
              </h3>
              <label>
                <input
                  type="checkbox"
                  aria-label="Documentație medicală și câmpuri reglementate"
                  checked={manual.documentation && manual.regulated}
                  onChange={(event) =>
                    review({
                      ...manual,
                      documentation: event.target.checked,
                      regulated: event.target.checked,
                    })
                  }
                />
                Am completat separat documentația medicală și câmpurile reglementate.
              </label>
            </section>
          ) : (
            row.manual && (
              <div className="manual" data-agent-hidden="">
                <h3>
                  <LockKeyhole />
                  Proceduri
                </h3>
                {selected.map((p) => (
                  <p key={p.code}>
                    {p.code} · {p.label}
                  </p>
                ))}
                {manual.notes && <p className="saved-notes">{manual.notes}</p>}
                {manual.register && <p>Registru nr. {manual.register}</p>}
                {manual.documentation && manual.regulated && (
                  <p>Verificările manuale au fost confirmate.</p>
                )}
              </div>
            )
          )}
          {!editing ? (
            <Button className="secondary" onClick={back}>
              {inToday ? 'Înapoi la Azi' : row.confirmed ? 'Înapoi la vizite' : 'Înapoi la ciorne'}
            </Button>
          ) : (
            <>
              <button
                data-agent-hidden=""
                className="primary"
                aria-describedby={scheduleIssue ? 'schedule-error' : undefined}
                disabled={!ready}
                onClick={() => confirm(separate)}
              >
                <Check /> Confirmă vizita
              </button>
              <Button className="secondary" onClick={back}>
                Închide ciorna
              </Button>
            </>
          )}
        </aside>
      </div>
    </>
  )
}
