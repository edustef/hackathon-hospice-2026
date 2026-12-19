import { complete, editable, team, type ProcedureSelection, type LocalEntry } from './data'
import { roster } from './roster'

export const catalogQuery = `SELECT code, label, roles, question, followup
  FROM procedures JOIN procedure_guides USING (code) ORDER BY code`

export type Procedure = {
  code: string
  label: string
  roles: string
  question: string
  followup: string
}

export const restrictedManeuver = 'Paracenteză sau debridarea escarelor'

export function hasProcedureError(row: LocalEntry, catalog: Procedure[]) {
  return row.manual?.procedures?.some((item) => !!procedureError(row, item, catalog)) ?? false
}
export function procedureError(row: LocalEntry, item: ProcedureSelection, catalog: Procedure[]) {
  const procedure = catalog.find((p) => p.code === item.code)
  if (!procedure) return 'Alege o procedură din listă.'
  const selected = team(row.visit)
  if (!selected.length) return 'Selectează echipa care a participat la vizită.'
  const roles =
    procedure.code === 'HC47' && item.doctorOnly ? ['Medic'] : procedure.roles.split('|')
  if (
    roster.some(
      (person) =>
        selected.includes(person.name) && (roles.includes('*') || roles.includes(person.role)),
    )
  )
    return ''
  const required = roles.map((role) => role.toLocaleLowerCase('ro')).join(' sau ')
  return (
    'Pentru ' +
    procedure.code +
    ' este necesar un ' +
    required +
    '. Verifică echipa sau schimbă procedura.'
  )
}

export function draftDetails(row: LocalEntry | undefined, catalog: Procedure[], actor?: string) {
  if (!row || !editable(row, actor)) return
  const items = row.manual?.procedures ?? []
  return {
    procedures: items.map((p) => (p.doctorOnly ? 'HC47-med' : p.code)),
    notes: row.manual?.notes ?? '',
    roleErrors: items.map((item) => procedureError(row, item, catalog)).filter(Boolean),
  }
}

export function readyToConfirm(row: LocalEntry, catalog: Procedure[], actor?: string) {
  return (
    editable(row, actor) &&
    complete(row.visit) &&
    !!row.manual?.procedures?.length &&
    !hasProcedureError(row, catalog) &&
    row.manual.documentation &&
    row.manual.regulated
  )
}
