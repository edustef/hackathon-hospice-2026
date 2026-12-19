import { kinds, today } from '../visit.ts'
import type { Entry } from './data.ts'

export function shift(day: string, n: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}

export function seed(day = today()): Entry[] {
  const entries: Entry[] = []
  function add(
    offset: number,
    kind: number,
    staff: string,
    start: string,
    end: string | null,
    confirmed = true,
  ) {
    entries.push({
      id: 'V' + (101 + entries.length),
      confirmed,
      owner: confirmed ? staff.split(',')[0] : 'Eduard',
      visit: { date: shift(day, offset), kind: kinds[kind], staff, start, end },
    })
  }
  add(0, 0, 'Eduard, Andrei', '08:30', '09:15')
  add(0, 2, 'Eduard', '09:45', '10:00')
  add(0, 1, 'Ana, Eduard', '10:30', '11:30')
  add(0, 0, 'Eduard, Elena', '12:00', '12:45')
  add(0, 0, 'Eduard, Andrei', '14:00', null, false)
  add(-1, 2, 'Eduard', '16:30', null, false)
  add(-2, 1, 'Ana, Eduard', '11:00', '11:40', false)
  const teams = [
    'Andrei, Elena',
    'Eduard',
    'Ioana, Ana',
    'Andrei',
    'Eduard, Ana',
    'Elena',
    'Ana',
    'Eduard, Ioana',
  ]
  for (let n = 1; n <= 30; n++) {
    if (new Date(shift(day, -n)).getUTCDay() === 0) continue
    add(-n, n % 3, teams[n % teams.length], '09:00', n % 3 === 2 ? '09:20' : '09:45')
    add(-n, (n + 1) % 3, teams[(n + 3) % teams.length], '13:30', n % 3 === 1 ? '13:45' : '14:30')
  }
  return entries
}
