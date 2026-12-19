import { z } from 'zod'

export const labels = {
  date: 'Data vizitei',
  kind: 'Tipul vizitei',
  staff: 'Echipa',
  start: 'Ora de început',
  end: 'Ora de terminare',
}
export type Key = keyof typeof labels
export const kinds = ['La domiciliu', 'La sediu', 'Telefonică']
export const fields = Object.keys(labels) as Key[]
export const reportLabels = { ...labels, locality: 'Localitate', schedule: 'Programare' }
export type ReportKey = keyof typeof reportLabels
export const reportFields = Object.keys(reportLabels) as ReportKey[]
export const choices = {
  kind: kinds,
  locality: ['Oradea', 'Sânmartin', 'Sântandrei', 'Borș', 'Oșorhei'],
  schedule: ['Programată', 'Neprogramată'],
}
export type Visit = Record<Key, string | null> &
  Partial<Record<'locality' | 'schedule', string | null>>
export const blank: Visit = { date: null, kind: null, staff: '', start: null, end: null }

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const changes = z.strictObject({
  date: z.iso.date().nullish(),
  kind: z.enum(kinds).nullish(),
  staff: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[\p{L} ,.'-]+$/u)
    .nullish(),
  start: clock.nullish(),
  end: clock.nullish(),
})
export const extraFields = {
  locality: z.enum(choices.locality).nullish(),
  schedule: z.enum(choices.schedule).nullish(),
}
export const reportChanges = changes.extend(extraFields)
export function minutes({ start, end }: Visit) {
  if (!start || !end) return null
  const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
  return toMinutes(end) - toMinutes(start)
}
export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date())
}

export const questions: Record<Key, string> = {
  date: 'În ce zi a avut loc vizita?',
  kind: 'Vizita a fost la domiciliu, la sediu sau telefonică?',
  staff: 'Ai fost singur sau cu cineva din echipă?',
  start: 'La ce oră a început vizita?',
  end: 'La ce oră s-a încheiat vizita?',
}

export function nextStep(visit: Visit) {
  const duration = minutes(visit)
  if (duration !== null && duration <= 0)
    return 'Ora de terminare trebuie să fie după ora de început. La ce oră s-a încheiat vizita?'
  const missing = fields.find((key) => !visit[key]?.trim())
  if (missing) return questions[missing]
  return 'Verifică fișa și completează manual documentația medicală. Vizita este încă o ciornă.'
}
