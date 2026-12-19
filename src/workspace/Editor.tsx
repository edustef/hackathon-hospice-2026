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
import { procedureError, readyToConfirm, restrictedManeuver, type Procedure } from './procedures'
import { VisitNotes } from './VisitNotes'
import { reportFields, homeVisit, minutes, nextStep, type ReportKey, type Visit } from '../visit'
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
  procedures,
  inToday,
  pager,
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
  procedures: Procedure[]
  row: LocalEntry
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
  const procedure = procedures.find((p) => p.code === manual.procedure)
  const mismatch = procedureError(row, procedure)
  const ready = readyToConfirm(row, procedure, management.actor) && (!duplicates.length || separate)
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
                <CheckCheck /> Ciornă salvată {mismatch && <ReviewBadge />}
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
          <label data-agent-hidden="">
            <input
              type="checkbox"
              aria-label="Este o vizită separată"
              checked={separate}
              onChange={(event) => accept(event.target.checked ? signature : '')}
            />
            Este o vizită separată
          </label>
        </section>
      )}
      <div className="columns editor">
        <section className="card sheet">
          <h2>{editing ? 'Detaliile vizitei' : row.visit.kind}</h2>
          {!editing ? (
            <VisitProperties row={row} />
          ) : (
            <>
              <VisitFields
                form={form}
                highlight={highlight}
                change={(key, value, source) => {
                  if (form.state.values[key] === value) return
                  setError('')
                  form.setFieldValue(key, value)
                  setHighlight((keys) => [
                    ...keys.filter((k) => k !== key),
                    ...(source === 'agent' ? [key] : []),
                  ])
                  change(homeVisit(form.state.values))
                }}
              />
              <div data-agent-hidden="">
                <label className="procedure">
                  Procedură
                  <select
                    aria-label="Procedură"
                    aria-invalid={!!mismatch}
                    aria-describedby={mismatch ? 'procedure-error' : undefined}
                    value={manual.doctorOnly ? 'HC47-med' : (manual.procedure ?? '')}
                    onChange={(event) => {
                      const value = event.target.value
                      const doctorOnly = value === 'HC47-med'
                      review({
                        ...manual,
                        ...emptyReview,
                        procedure: doctorOnly ? 'HC47' : value || undefined,
                        doctorOnly,
                      })
                    }}
                  >
                    <option value="">Alege procedura</option>
                    {procedures.map(({ code, label }) =>
                      code === 'HC47' ? (
                        <optgroup key={code} label={label}>
                          <option value="HC47-med">HC47 · {restrictedManeuver}</option>
                          <option value="HC47">
                            HC47 · Alte manevre diagnostice și terapeutice
                          </option>
                        </optgroup>
                      ) : (
                        <option key={code} value={code}>
                          {code} · {label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                {mismatch && (
                  <p className="procedure-error" id="procedure-error" role="alert">
                    {mismatch}
                  </p>
                )}
              </div>
              <VisitNotes
                key={manual.procedure}
                procedure={procedure}
                notes={manual.notes ?? ''}
                change={(notes) => review({ ...manual, notes })}
              />
              <p className="hint">
                Folosește doar date fictive. Nu introduce date despre pacienți.
              </p>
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
              {ready
                ? 'Verifică datele înainte de confirmare. După confirmare, vizita intră în rapoarte.'
                : duplicates.length && !separate
                  ? 'Verifică fișa găsită înainte de confirmare.'
                  : complete(row.visit)
                    ? 'Verifică procedura și documentația înainte de confirmare.'
                    : reportFields.every((key) => row.visit[key]?.trim()) && (total ?? 0) > 0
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
                  {procedure
                    ? procedure.code +
                      ' · ' +
                      (manual.doctorOnly ? restrictedManeuver : procedure.label)
                    : 'Completare manuală'}
                </h3>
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
