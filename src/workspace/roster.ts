import { fold, uniqueNames } from './data'

// The existing demo records use unique first names as staff keys.
export const roster = [
  { name: 'Eduard', surname: 'Popescu', role: 'Asistent medical' },
  { name: 'Ana', surname: 'Radu', role: 'Medic' },
  { name: 'Andrei', surname: 'Matei', role: 'Asistent medical' },
  { name: 'Elena', surname: 'Munteanu', role: 'Asistentă socială' },
  { name: 'Ioana', surname: 'Stan', role: 'Psiholog' },
  { name: 'Mihai', surname: 'Rus', role: 'Kinetoterapeut' },
  { name: 'Sofia', surname: 'Marin', role: 'Asistentă medicală' },
]
export function resolveParticipants(input: string) {
  const names = uniqueNames(
    input
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  const selected = names.map(
    (name) =>
      roster.find((person) =>
        [person.name, person.name + ' ' + person.surname].some((n) => fold(n) === fold(name)),
      )?.name,
  )
  if (!selected.length || selected.some((name) => !name)) return null
  return [...new Set(selected as string[])]
}
