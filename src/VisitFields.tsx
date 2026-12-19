import type { Patient } from './workspace/patients'
import { Input } from '@ui-sdk/react/input'
import { useForm } from '@tanstack/react-form'
import { CalendarDays, Clock3, MapPin } from 'lucide-react'
import {
  localities,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@ui-sdk/react/select'
import { TimeInput } from '@ui-sdk/react/time-input'

import { Participants } from './workspace/Participants'

export function useVisitForm(defaultValues: Visit) {
  return useForm({ defaultValues })
}

export function VisitFields({
  form,
  patients,
  highlight,
  change,
}: {
  form: ReturnType<typeof useVisitForm>
  patients: Patient[]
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
                    ) : key === 'patient' ? (
                      <Select
                        items={patients.map((c) => ({ value: c.id, label: c.name }))}
                        placeholder="Alege pacientul"
                        {...props}
                      >
                        <SelectTrigger aria-label={reportLabels.patient}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {patients.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} · {c.locality} · {c.id}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : key === 'locality' ? (
                      <>
                        <MapPin />
                        <Select items={localities} placeholder="Alege localitatea" {...props}>
                          <SelectTrigger aria-label={reportLabels.locality}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {localities.map((name) => (
                              <SelectItem key={name} value={name}>
                                {name}, Bihor
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </>
                    ) : key === 'staff' ? (
                      <Participants {...props} />
                    ) : key === 'bloodPressure' || key === 'pulse' || key === 'oxygen' ? (
                      <Input
                        value={props.value ?? ''}
                        aria-label={reportLabels[key]}
                        maxLength={key === 'bloodPressure' ? 7 : 3}
                        inputMode={key === 'bloodPressure' ? 'text' : 'numeric'}
                        placeholder={key === 'bloodPressure' ? '— / —' : '—'}
                        onValueChange={(v, d) => change(key, v || null, d.source)}
                      />
                    ) : (
                      <>
                        <Clock3 />
                        <TimeInput locale="ro-RO" hourCycle={24} {...props} />
                      </>
                    )}
                  </div>
                  {key === 'patient' &&
                    patients
                      .filter((c) => c.id === props.value)
                      .map((c) => (
                        <small key={c.id}>
                          {c.id} · {c.address}, {c.locality}, {c.county}
                        </small>
                      ))}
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
