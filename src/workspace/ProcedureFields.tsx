import { procedureLabel } from '../visit'
import { ProcedureControl } from './ProcedureControl'
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { emptyReview, type LocalEntry, type ManualReview } from './data'
import { procedureError, restrictedManeuver, type Procedure } from './procedures'

export function ProcedureFields({
  row,
  catalog,
  review,
}: {
  row: LocalEntry
  catalog: Procedure[]
  review: (value: ManualReview) => void
}) {
  const [adding, setAdding] = useState(false)
  const manual = row.manual ?? emptyReview
  const selected = manual.procedures ?? []
  const rows = adding || !selected.length ? [...selected, undefined] : selected
  function update(index: number, value: string) {
    const procedures = selected.slice()
    if (!value) procedures.splice(index, 1)
    else
      procedures[index] =
        value === 'HC47-med' ? { code: 'HC47', doctorOnly: true } : { code: value }
    setAdding(false)
    if (value || index < selected.length) review({ ...manual, ...emptyReview, procedures })
  }
  return (
    <ProcedureControl
      aria-label={procedureLabel}
      value={selected.map((item) => (item.doctorOnly ? 'HC47-med' : item.code))}
      onValueChange={(codes) => {
        const procedures = codes.map((code) =>
          code === 'HC47-med' ? { code: 'HC47', doctorOnly: true } : { code },
        )
        if (procedures.some((item) => !catalog.some((p) => p.code === item.code))) return
        setAdding(false)
        review({ ...manual, ...emptyReview, procedures })
      }}
    >
      <div data-agent-hidden="">
        {rows.map((item, index) => {
          const error = item && procedureError(row, item, catalog)
          const id = index ? 'procedure-error-' + index : 'procedure-error'
          return (
            <div key={index} className="procedure">
              <label htmlFor={'code-' + index}>
                {index ? 'Procedură ' + (index + 1) : 'Procedură'}
              </label>
              <div className="procedure-row">
                <select
                  id={'code-' + index}
                  aria-label={index ? 'Procedură ' + (index + 1) : 'Procedură'}
                  aria-invalid={!!error}
                  aria-describedby={error ? id : undefined}
                  value={item?.doctorOnly ? 'HC47-med' : (item?.code ?? '')}
                  onChange={(event) => update(index, event.target.value)}
                >
                  <option value="">Alege procedura</option>
                  {catalog
                    .filter((p) => !selected.some((s, i) => s.code === p.code && i !== index))
                    .map(({ code, label }) =>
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
                {rows.length > 1 && (
                  <button
                    type="button"
                    aria-label={'Elimină procedura ' + (index + 1)}
                    onClick={() => update(index, '')}
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
              {error && (
                <p className="procedure-error" id={id} role="alert">
                  {error}
                </p>
              )}
            </div>
          )
        })}
        {!!selected.length && !adding && selected.length < catalog.length && (
          <button
            className="add-procedure"
            type="button"
            aria-label="Adaugă procedură"
            onClick={() => setAdding(true)}
          >
            <Plus size={16} />
            Adaugă procedură
          </button>
        )}
      </div>
    </ProcedureControl>
  )
}
