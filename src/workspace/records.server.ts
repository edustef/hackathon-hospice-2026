import type { D1Database } from '@cloudflare/workers-types'
import { getRequest } from '@tanstack/react-start/server'
import { requestActor } from '../access.server'
import { defaultActor, owned, seed, storedEntries, type LocalEntry } from './data'
import { patientQuery, type Patient } from './patients'
import { catalogQuery, type Procedure } from './procedures'
import { recordReducer, type SaveInput, type Snapshot } from './records'

async function database() {
  const { env } = await import('cloudflare:workers')
  return env.DB
}

async function commit(db: D1Database, previous: Snapshot, entries: LocalEntry[]) {
  const revision = crypto.randomUUID()
  const ids = new Set(entries.map((row) => row.id))
  const existing = new Set(previous.entries)
  const now = Date.now()
  const removed = previous.entries.filter((a) => !ids.has(a.id)).map((row) => row.id)
  const changed = entries.flatMap((record, i) =>
    existing.has(record) ? [] : [{ record, position: now - i }],
  )
  // A losing writer must skip both statements, including the delete in a correction.
  const [guard] = await db.batch([
    db
      .prepare('UPDATE workspace SET revision = ? WHERE id = 1 AND revision = ?')
      .bind(revision, previous.revision),
    db
      .prepare(
        `DELETE FROM visits WHERE id IN (SELECT value FROM json_each(?))
      AND (SELECT revision FROM workspace WHERE id = 1) = ?`,
      )
      .bind(JSON.stringify(removed), revision),
    db
      .prepare(
        `INSERT INTO visits (id, position, record)
      SELECT json_extract(value, '$.record.id'), json_extract(value, '$.position'), json_extract(value, '$.record')
      FROM json_each(?) WHERE (SELECT revision FROM workspace WHERE id = 1) = ?
      ON CONFLICT(id) DO UPDATE SET position = excluded.position, record = excluded.record`,
      )
      .bind(JSON.stringify(changed), revision),
  ])
  return guard.meta.changes === 1 ? revision : null
}

async function load(db: D1Database): Promise<Snapshot> {
  const [meta, rows, catalog, directory] = await db.batch<
    { revision: string; record: string } & Procedure & Patient
  >([
    db.prepare('SELECT revision FROM workspace WHERE id = 1'),
    db.prepare('SELECT record FROM visits ORDER BY position DESC, id'),
    db.prepare(catalogQuery),
    db.prepare(patientQuery),
  ])
  const patients = directory.results
  const procedures = catalog.results
  const revision = meta.results[0].revision
  if (revision !== 'empty')
    return {
      revision,
      patients,
      procedures,
      entries: storedEntries.parse(rows.results.map((row) => JSON.parse(row.record))),
    }
  const entries = seed()
  const initialized = await commit(db, { revision, procedures, entries: [] }, entries)
  return initialized ? { entries, revision: initialized, procedures, patients } : load(db)
}

export async function readRecords() {
  const actor = requestActor(getRequest())
  const snapshot = await load(await database())
  return {
    ...snapshot,
    actor,
    entries: snapshot.entries.filter((row) => row.confirmed || owned(row, actor)),
  }
}

export async function writeRecords({ revision, changes, expectedActor = defaultActor }: SaveInput) {
  const actor = requestActor(getRequest())
  if (actor !== expectedActor) return null
  const db = await database()
  const previous = await load(db)
  if (revision !== previous.revision) return null
  const entries = changes.reduce(
    recordReducer(previous.procedures, actor, previous.patients),
    previous.entries,
  )
  return commit(db, previous, entries)
}
