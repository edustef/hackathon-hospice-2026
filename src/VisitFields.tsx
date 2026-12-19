import { useForm } from '@tanstack/react-form'
import { CalendarDays, ChevronDown, Clock3 } from 'lucide-react'
import {
  reportFields,
  choices,
  reportLabels,
  minutes,
  type ReportKey,
  type Visit,
} from './visit'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { DateInput } from '@ui-sdk/react/date-input'
import { TimeInput } from '@ui-sdk/react/time-input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@ui-sdk/react/select'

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
              const options = (choices as Partial<Record<ReportKey, string[]>>)[key]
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
                    ) : options ? (
                      <Select
                        items={options}
                        placeholder={key === 'kind' ? 'Alege tipul' : 'Opțional'}
                        {...props}
                      >
                        <SelectTrigger>
                          <SelectValue />
                          <ChevronDown />
                        </SelectTrigger>
                        <SelectContent>
                          {options.map((k) => (
                            <SelectItem key={k} value={k}>
                              {k}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
      <form.Subscribe selector={(s) => minutes(s.values)}>
        {(total) => (
          <div className="total">
            <span>Durata vizitei</span>
            <strong aria-live="polite">
              {total === null ? '— min' : total <= 0 ? 'Verifică orele' : total + ' min'}
            </strong>
          </div>
        )}
      </form.Subscribe>
    </>
  )
}
