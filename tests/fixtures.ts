import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { catalogQuery, type Procedure } from '../src/workspace/procedures'

const database = new DatabaseSync(':memory:')
for (const migration of ['0001_visits', '0002_procedures', '0003_procedure_guides']) {
  database.exec(readFileSync('migrations/' + migration + '.sql', 'utf8'))
}
export const procedures = database.prepare(catalogQuery).all() as unknown as Procedure[]
database.close()
