import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { patientQuery, type Patient } from '../src/workspace/patients'
import { catalogQuery, type Procedure } from '../src/workspace/procedures'

const database = new DatabaseSync(':memory:')
for (const migration of [
  '0001_visits',
  '0002_procedures',
  '0003_procedure_guides',
  '0004_clients',
]) {
  database.exec(readFileSync('migrations/' + migration + '.sql', 'utf8'))
}
export const procedures = database.prepare(catalogQuery).all() as unknown as Procedure[]
export const patients = database.prepare(patientQuery).all() as unknown as Patient[]
database.close()
