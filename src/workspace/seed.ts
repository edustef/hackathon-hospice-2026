import { blank, homeVisit, today } from '../visit.ts'
import type { LocalEntry } from './data.ts'

export function shift(day: string, n: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}

export function seed(day = today()): LocalEntry[] {
  const entries: LocalEntry[] = []
  function add(
    offset: number,
    staff: string,
    start: string,
    procedure: string | string[] | null,
    confirmed = true,
  ) {
    entries.push({
      id: 'V' + (101 + entries.length),
      confirmed,
      owner: confirmed ? staff.split(',')[0] : 'Eduard',
      visit: homeVisit({ ...blank, date: shift(day, offset), staff, start }),
      ...(procedure && {
        manual: {
          procedures: [procedure].flat().map((code) => ({ code })),
          documentation: confirmed,
          regulated: confirmed,
        },
      }),
    })
  }
  add(0, 'Eduard, Andrei', '07:30', 'HC48')
  add(0, 'Eduard', '09:00', 'HC50')
  add(0, 'Ana, Eduard', '10:30', 'HC40')
  add(0, 'Eduard, Elena', '12:00', 'HC49')
  add(0, 'Eduard, Andrei', '14:00', null, false)
  // Two deliberately incompatible teams for the draft review demo.
  add(-1, 'Eduard', '16:30', 'HC40', false)
  add(-2, 'Ana, Eduard', '11:00', ['HC61', 'HC40'], false)
  const teams = [
    ['Andrei, Elena', 'HC49'],
    ['Eduard', 'HC46'],
    ['Ioana, Ana, Irina', 'HC57'],
    ['Andrei, Maria', 'HC52'],
    ['Eduard, Ana', 'HC45'],
    ['Elena, Paul, Radu', 'HC42'],
    ['Ana, Diana, Sofia', 'HC40'],
    ['Eduard, Ioana', 'HC56'],
    ['Mihai, Vlad', 'HC61'],
  ]
  for (let n = 1; n <= 30; n++) {
    if (new Date(shift(day, -n)).getUTCDay() === 0) continue
    const [morning, first] = teams[n % teams.length]
    const [afternoon, second] = teams[(n + 3) % teams.length]
    add(-n, morning, '09:00', first)
    add(-n, afternoon, '13:30', second)
  }
  return entries
}
