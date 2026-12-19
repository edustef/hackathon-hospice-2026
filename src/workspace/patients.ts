import { fold } from './data'

export type Patient = {
  id: string
  name: string
  locality: string
  county: string
  address: string
}

export const patientQuery = 'SELECT id, name, locality, county, address FROM clients ORDER BY name'

export function findPatients(patients: Patient[], input: string) {
  const clean = (s: string) => fold(s.trim()).replace(/\s+/g, ' ')
  const query = clean(input).replace(/^(pacient(ul|a)?|client(ul|a)?|patient) /, '')
  if (!query) return []
  const exact = patients.filter((c) => clean(c.id) === query || clean(c.name) === query)
  if (exact.length) return exact
  return patients.filter((c) => clean(c.name).split(' ').includes(query))
}
