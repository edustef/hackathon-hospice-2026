import { expect, test } from 'vitest'
import { blank, endLabel, homeVisit, minutes, reportChanges } from '../src/visit'
import { manualSchema, seed, storedEntries, type LocalEntry } from '../src/workspace/data'
import { recordReducer } from '../src/workspace/records'
import { hasProcedureError } from '../src/workspace/procedures'
import { roster } from '../src/workspace/roster'
import { procedures } from './fixtures'

const apply = recordReducer(procedures)
const draft = seed()[4]
const reviewed = (procedure: string, staff: string, doctorOnly = false): LocalEntry => ({
  ...draft,
  visit: { ...draft.visit, staff },
  manual: {
    procedures: [{ code: procedure, doctorOnly }],
    documentation: true,
    regulated: true,
    notes: 'Exemplu fictiv',
  },
})
const confirm = { type: 'confirm', id: draft.id, separate: false } as const

test('the migrated catalog has two prompts for every code and only known roles', () => {
  expect(procedures.map((p) => p.code)).toEqual(
    Array.from({ length: 25 }, (_, i) => 'HC' + (40 + i)),
  )
  const roles = new Set(roster.map((person) => person.role))
  for (const p of procedures) {
    expect(p.question).toMatch(/\?$/)
    expect(p.followup).toMatch(/\?$/)
    for (const role of p.roles.split('|')) expect(role === '*' || roles.has(role)).toBe(true)
  }
  for (const row of seed().filter((row) => row.confirmed)) {
    expect(hasProcedureError(row, procedures)).toBe(false)
    expect(minutes(row.visit)).toBe(90)
  }
})

test.each([
  ['HC40', 'Eduard', 'Eduard, Ana'],
  ['HC45', 'Andrei, Elena', 'Radu'],
  ['HC46', 'Ioana', 'Sofia'],
  ['HC47', 'Elena', 'Andrei'],
  ['HC48', 'Mihai', 'Maria'],
  ['HC51', 'Vlad', 'Irina'],
  ['HC52', 'Paul', 'Diana'],
  ['HC53', 'Ioana', 'Eduard'],
  ['HC54', 'Eduard', 'Vlad'],
  ['HC56', 'Ana', 'Ioana'],
  ['HC59', 'Ana', 'Mihai'],
  ['HC64', 'Eduard', 'Eduard, Vlad'],
])('%s checks actual team members at confirmation', (code, wrong, right) => {
  const row = reviewed(code, wrong)
  expect(() => apply([row], confirm)).toThrow()
  const changed = apply([row], { type: 'visit', id: row.id, visit: { ...row.visit, staff: right } })
  expect(apply(changed, confirm)[0]).toMatchObject({ confirmed: true, manual: row.manual })
})

test('the doctor-only HC47 variant, manual fields and missing paperwork cannot bypass review', () => {
  expect(() => apply([reviewed('HC47', 'Eduard', true)], confirm)).toThrow()
  expect(apply([reviewed('HC47', 'Ana', true)], confirm)[0].confirmed).toBe(true)
  expect(manualSchema.safeParse(reviewed('HC41', 'Ana', true).manual).success).toBe(false)
  const { manual } = reviewed('HC41', 'Eduard')
  for (const patch of [{ procedures: [{ code: 'HC65' }] }, { notes: 'a'.repeat(1201) }])
    expect(manualSchema.safeParse({ ...manual, ...patch }).success).toBe(false)
  for (const patch of [{ procedures: undefined }, { documentation: false }, { regulated: false }])
    expect(() => apply([{ ...draft, manual: { ...manual!, ...patch } }], confirm)).toThrow()
  for (const patch of [
    { notes: 'x'.repeat(1201) },
    { documentation: true },
    { procedures: ['HC40', 'HC40'] },
    { procedures: ['HC46-med'] },
    { oxygen: '101' },
    { procedure: 'HC40' },
    { end: '12:00' },
    { kind: 'La domiciliu' },
  ])
    expect(reportChanges.safeParse(patch).success).toBe(false)
})

test('start edits override forged visit types and ends, roll past midnight and clear cleanly', () => {
  const visit = { ...draft.visit, start: '23:35', end: '23:45', kind: 'Telefonică' }
  const row = apply([draft], { type: 'visit', id: draft.id, visit })[0]
  expect(row.visit).toMatchObject({ kind: 'La domiciliu', end: '01:05' })
  expect(endLabel(row.visit)).toBe('01:05 (+1 zi)')
  expect(minutes(row.visit)).toBe(90)
  expect(homeVisit({ ...row.visit, start: null }).end).toBeNull()
  expect(homeVisit(blank)).toEqual(blank)
  const [legacy, unconfirmed] = storedEntries.parse([
    { ...draft, confirmed: true, visit },
    { ...draft, visit },
  ])
  expect(legacy.visit).toEqual(visit)
  expect(unconfirmed.visit).toEqual(row.visit)
})

test('all selected procedures must be distinct and supported by the team', () => {
  const row = reviewed('HC48', 'Eduard')
  row.manual!.procedures!.push({ code: 'HC40' })
  expect(() => apply([row], confirm)).toThrow()
  row.manual!.procedures!.push({ code: 'HC40' })
  expect(manualSchema.safeParse(row.manual).success).toBe(false)
  const [legacy] = storedEntries.parse([
    {
      ...row,
      manual: { procedure: 'HC47', doctorOnly: true, documentation: false, regulated: false },
    },
  ])
  expect(legacy.manual?.procedures).toEqual([{ code: 'HC47', doctorOnly: true }])
})
