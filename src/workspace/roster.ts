import { defaultActor, fold, uniqueNames } from './data'

// The existing demo records use unique first names as staff keys.
export const roster = [
  { name: 'Eduard', surname: 'Popescu', role: 'Asistent medical' },
  { name: 'Ana', surname: 'Radu', role: 'Medic' },
  { name: 'Andrei', surname: 'Matei', role: 'Asistent medical' },
  { name: 'Elena', surname: 'Munteanu', role: 'Asistent social' },
  { name: 'Ioana', surname: 'Stan', role: 'Psiholog' },
  { name: 'Mihai', surname: 'Rus', role: 'Fizioterapeut' },
  { name: 'Sofia', surname: 'Marin', role: 'Asistent medical' },
  { name: 'Radu', surname: 'Dinu', role: 'Medic' },
  { name: 'Diana', surname: 'Toma', role: 'Medic' },
  { name: 'Irina', surname: 'Oprea', role: 'Psiholog' },
  { name: 'Vlad', surname: 'Ilie', role: 'Fizioterapeut' },
  { name: 'Maria', surname: 'Ene', role: 'Asistent medical' },
  { name: 'Paul', surname: 'Luca', role: 'Asistent social' },
]
export function accountFor(actor = defaultActor) {
  const person = roster.find((p) => p.name === actor)
  if (!person) throw new Error('Cont demo necunoscut.')
  return { firstName: person.name, lastName: person.surname, role: person.role }
}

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
