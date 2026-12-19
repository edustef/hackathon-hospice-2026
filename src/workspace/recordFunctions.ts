import { createServerFn } from '@tanstack/react-start'
import { saveInput } from './records'
import { readRecords, writeRecords } from './records.server'

export const loadWorkspace = createServerFn({ method: 'POST' }).handler(async () => {
  return readRecords()
})

export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(saveInput)
  .handler(async ({ data }) => {
    return { revision: await writeRecords(data) }
  })
