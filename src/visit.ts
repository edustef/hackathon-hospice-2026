import { z } from 'zod'

export const reportLabels = {
  date: 'Data vizitei',
  start: 'Ora de început',
  staff: 'Echipa',
  patient: 'Pacient',
  locality: 'Localitate',
  bloodPressure: 'Tensiune (mmHg)',
  pulse: 'Puls (bpm)',
  oxygen: 'Saturație O₂ (%)',
}
export type ReportKey = keyof typeof reportLabels
export const reportFields = Object.keys(reportLabels) as ReportKey[]
export const requiredFields = ['date', 'start', 'staff'] as const
export const localities = ['Oradea', 'Sânmartin', 'Sântandrei', 'Borș', 'Oșorhei']
export const kinds = ['La domiciliu', 'La sediu', 'Telefonică']
export const homeMinutes = 90
export type Visit = Record<(typeof requiredFields)[number] | 'kind' | 'end', string | null> &
  Partial<Record<ReportKey | 'schedule', string | null>>
export const blank: Visit = { date: null, kind: kinds[0], staff: '', start: null, end: null }

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const requiredChanges = z.strictObject({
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

const locality = z.enum(localities).nullish()
export const procedureLabel = 'Coduri proceduri'
export const notesLabel = 'Notițe'
export const procedureCodes = z
  .array(
    z
      .string()
      .regex(/^HC(?:[45]\d|6[0-4])(?:-med)?$/)
      .refine((code) => !code.endsWith('-med') || code === 'HC47-med'),
  )
  .max(25)
  .refine((items) => new Set(items.map((item) => item.slice(0, 4))).size === items.length)
export const vitals = z.object({
  bloodPressure: z
    .string()
    .regex(/^\d{1,3}\/\d{1,3}$/)
    .nullish(),
  pulse: z
    .string()
    .regex(/^\d{1,3}$/)
    .nullish(),
  oxygen: z
    .string()
    .regex(/^(?:100|\d{1,2})$/)
    .nullish(),
})
export const reportChanges = requiredChanges.extend({
  locality,
  patient: z.string().trim().min(1).max(100).nullish(),
  ...vitals.shape,
  procedures: procedureCodes.nullish(),
  notes: z.string().max(1200).nullish(),
})

// Previously confirmed visits retain their original interval and optional details.
export const storedVisit = requiredChanges
  .extend({
    kind: z.enum(kinds).nullable(),
    end: clock.nullable(),
    staff: z.string().max(100).nullable(),
  })
  .required()
  .extend({
    locality,
    patient: z
      .string()
      .regex(/^C[0-9]{3}$/)
      .nullish(),
    // Drafts can contain incomplete measurements while staff type.
    bloodPressure: z.string().max(7).nullish(),
    pulse: z.string().max(3).nullish(),
    oxygen: z.string().max(3).nullish(),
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

export const questions: Record<(typeof requiredFields)[number], string> = {
  date: 'În ce zi a avut loc vizita?',
  start: 'La ce oră a început vizita?',
  staff: 'Ai fost singur sau cu cineva din echipă?',
}
export function nextStep(visit: Visit) {
  const missing = requiredFields.find((key) => !visit[key]?.trim())
  if (missing) return questions[missing]
  return 'Verifică procedurile și completează manual documentația oficială și câmpurile reglementate. Vizita este încă o ciornă.'
}
