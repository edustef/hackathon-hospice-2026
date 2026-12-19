import { useForm } from '@tanstack/react-form'
import { CalendarDays, Clock3 } from 'lucide-react'
import {
  reportFields,
  homeMinutes,
  endLabel,
  homeVisit,
  reportLabels,
  type ReportKey,
  type Visit,
} from './visit'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { DateInput } from '@ui-sdk/react/date-input'
import { TimeInput } from '@ui-sdk/react/time-input'

import { Participants } from './workspace/Participants'

export function useVisitForm(defaultValues: Visit) {
  return useForm({ defaultValues })
}

export function VisitFields({
  form,
  highlight,
  change,
}: {
  form: ReturnType<typeof useVisitForm>
  highlight: ReportKey[]
  change: (key: ReportKey, value: string | null, source?: string) => void
}) {
  return (
    <>
      <div className="grid">
        {reportFields.map((key) => (
          <form.Field name={key} key={key}>
            {(field) => {
              const props = {
                value: (field.state.value ?? null) as string | null,
                onValueChange: (v: string | null, d: { source?: string }) =>
                  change(key, v, d.source),
              }
              return (
                <Field
                  name={key}
                  className={'cell ' + key}
                  data-updated={highlight.includes(key) || undefined}
                >
                  <FieldLabel>{reportLabels[key]}</FieldLabel>
                  <div className="box">
                    {key === 'date' ? (
                      <>
                        <CalendarDays />
                        <DateInput locale="ro-RO" {...props} />
                      </>
                    ) : key === 'staff' ? (
                      <Participants {...props} />
                    ) : (
                      <>
                        <Clock3 />
                        <TimeInput locale="ro-RO" hourCycle={24} {...props} />
                      </>
                    )}
                  </div>
                </Field>
              )
            }}
          </form.Field>
        ))}
      </div>
      <form.Subscribe selector={(s) => endLabel(homeVisit(s.values))}>
        {(end) => (
          <div className="total">
            <span>La domiciliu · {homeMinutes} min</span>
            <strong aria-live="polite">{end && 'Până la ' + end}</strong>
          </div>
        )}
      </form.Subscribe>
    </>
  )
}
