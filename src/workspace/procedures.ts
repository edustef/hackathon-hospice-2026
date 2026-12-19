import { complete, editable, team, type LocalEntry } from './data'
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

export function procedureError(row: LocalEntry, procedure?: Procedure) {
  if (!row.manual?.procedure) return ''
  if (!procedure || procedure.code !== row.manual.procedure) return 'Alege o procedură din listă.'
  const selected = team(row.visit)
  if (!selected.length) return 'Selectează echipa care a participat la vizită.'
  const roles =
    procedure.code === 'HC47' && row.manual.doctorOnly ? ['Medic'] : procedure.roles.split('|')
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

export function readyToConfirm(row: LocalEntry, procedure?: Procedure, actor?: string) {
  return (
    editable(row, actor) &&
    complete(row.visit) &&
    !!row.manual?.procedure &&
    !procedureError(row, procedure) &&
    row.manual.documentation &&
    row.manual.regulated
  )
}
