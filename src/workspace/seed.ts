import { blank, homeVisit, today } from '../visit.ts'
import type { LocalEntry } from './data.ts'

export function shift(day: string, n: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}

export function seed(day = today()): LocalEntry[] {
  const entries: LocalEntry[] = []
  function add(offset: number, staff: string, start: string, confirmed = true) {
    entries.push({
      id: 'V' + (101 + entries.length),
      confirmed,
      owner: confirmed ? staff.split(',')[0] : 'Eduard',
      visit: homeVisit({ ...blank, date: shift(day, offset), staff, start }),
      ...(confirmed && {
        manual: {
          procedure: ['HC41', 'HC49', 'HC50'][entries.length % 3],
          documentation: true,
          regulated: true,
        },
      }),
    })
  }
  add(0, 'Eduard, Andrei', '07:30')
  add(0, 'Eduard', '09:00')
  add(0, 'Ana, Eduard', '10:30')
  add(0, 'Eduard, Elena', '12:00')
  add(0, 'Eduard, Andrei', '14:00', false)
  add(-1, 'Eduard', '16:30', false)
  add(-2, 'Ana, Eduard', '11:00', false)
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
    add(-n, teams[n % teams.length], '09:00')
    add(-n, teams[(n + 3) % teams.length], '13:30')
  }
  return entries
}
