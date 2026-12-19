import { z } from 'zod'

export const reportLabels = {
  date: 'Data vizitei',
  start: 'Ora de început',
  staff: 'Echipa',
}
export type ReportKey = keyof typeof reportLabels
export const reportFields = Object.keys(reportLabels) as ReportKey[]
export const kinds = ['La domiciliu', 'La sediu', 'Telefonică']
export const homeMinutes = 90
export type Visit = Record<ReportKey | 'kind' | 'end', string | null> &
  Partial<Record<'locality' | 'schedule', string | null>>
export const blank: Visit = { date: null, kind: kinds[0], staff: '', start: null, end: null }

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const reportChanges = z.strictObject({
  date: z.iso.date().nullish(),
  staff: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[\p{L} ,.'-]+$/u)
    .nullish(),
  start: clock.nullish(),
})

// Previously confirmed visits retain their original interval and optional details.
export const storedVisit = reportChanges
  .extend({
    kind: z.enum(kinds).nullable(),
    end: clock.nullable(),
    staff: z.string().max(100).nullable(),
  })
  .required()
  .extend({
    locality: z
      .enum(['Oradea', 'Sânmartin', 'Sântandrei', 'Borș', 'Oșorhei'] as string[])
      .nullish(),
    schedule: z.enum(['Programată', 'Neprogramată'] as string[]).nullish(),
  })

const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
export function finish(start: string | null) {
  if (!start) return null
  const time = (toMinutes(start) + homeMinutes) % 1440
  return String(Math.floor(time / 60)).padStart(2, '0') + ':' + String(time % 60).padStart(2, '0')
}
export function homeVisit(visit: Visit) {
  return { ...visit, kind: kinds[0], end: finish(visit.start) }
}
export function minutes({ start, end, kind }: Visit) {
  if (!start || !end) return null
  if (kind === kinds[0] && end === finish(start)) return homeMinutes
  return toMinutes(end) - toMinutes(start)
}
export function endLabel({ start, end }: Visit) {
  return end && start && end < start ? end + ' (+1 zi)' : end
}
export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date())
}

export const questions: Record<ReportKey, string> = {
  date: 'În ce zi a avut loc vizita?',
  start: 'La ce oră a început vizita?',
  staff: 'Ai fost singur sau cu cineva din echipă?',
}
export function nextStep(visit: Visit) {
  const missing = reportFields.find((key) => !visit[key]?.trim())
  if (missing) return questions[missing]
  return 'Alege manual procedurile și completează separat documentația medicală și câmpurile reglementate. Vizita este încă o ciornă.'
}
