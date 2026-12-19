import { restoreError } from './schedule'
import type { Change } from './records'
import { useLayoutEffect, useState } from 'react'
import {
  list,
  newDraft,
  isToday,
  canManage,
  type Management,
  type LocalEntry,
  type View,
} from './data'

export function useManagement(
  entries: LocalEntry[],
  save: (change: Change) => Promise<boolean>,
  view: View,
  go: (view: View, replace?: boolean) => Promise<void>,
  notice: (text: string) => void,
  actor?: string,
) {
  const [selected, select] = useState<string[]>([])
  const [pending, ask] = useState<string[]>([])
  const scope = JSON.stringify(view)
  useLayoutEffect(() => {
    select([])
    ask([])
  }, [scope])
  const cancel = () => ask([])
  const visible = view.id
    ? entries.filter((e) => e.id === view.id)
    : view.page === 'visits' || view.page === 'drafts'
      ? list(entries, view)
      : []
  const move = async (ids: string[], folder: LocalEntry['folder']) => {
    if (!(await save({ type: 'move', ids, folder, movedAt: Date.now() }))) return false
    select([])
    ask([])
    if (view.id) await go({ ...view, id: undefined }, true)
    notice(
      folder === 'trash'
        ? 'Mutat în „Șterse recent”.'
        : folder === 'archive'
          ? 'Mutat în arhivă.'
          : 'Fișe restabilite.',
    )
    return true
  }
  const run: Management['run'] = async (operation, ids) => {
    if (
      pending.length ||
      (!ids.length && operation !== 'select') ||
      new Set(ids).size !== ids.length
    )
      return false
    const rows = visible.filter((e) => ids.includes(e.id))
    if (rows.length !== ids.length || !rows.every((row) => canManage(row, operation, actor)))
      return false
    if ((operation === 'archive' || operation === 'restore') && rows.some((r) => !r.confirmed))
      return false
    if (operation === 'select') {
      select(ids)
      return true
    }
    if (operation === 'edit') {
      const source = rows[0]
      if (rows.length !== 1 || !source.confirmed || source.folder) return false
      const previous = entries.find((e) => e.revises === source.id)
      const draft = previous ?? newDraft()
      if (!previous && !(await save({ type: 'create', id: draft.id, revises: source.id })))
        return false
      await go(isToday(view) ? { ...view, id: draft.id } : { page: 'drafts', id: draft.id })
      return true
    }
    if (
      operation === 'restore'
        ? rows.some((r) => !r.folder)
        : operation === 'archive' && rows.some((r) => r.folder)
    )
      return false
    if (operation === 'restore') {
      const error = restoreError(entries, rows)
      if (error) {
        notice(error)
        return false
      }
    }
    if (operation === 'trash') {
      select(ids)
      ask(ids)
    } else return move(ids, operation === 'archive' ? 'archive' : undefined)
    return true
  }
  const confirmDeletion = async () => {
    if (!pending.length || !pending.every((id) => visible.some((e) => e.id === id))) return
    const targets = visible.filter((e) => pending.includes(e.id))
    const visits = targets.every((e) => e.confirmed)
    if (visits && targets.every((e) => e.folder !== 'trash')) return move(pending, 'trash')
    if (!(await save({ type: visits ? 'purgeVisits' : 'deleteDrafts', ids: pending }))) return
    select([])
    ask([])
    if (view.id) void go({ ...view, id: undefined }, true)
    notice(
      visits
        ? targets.length === 1
          ? 'Vizită ștearsă definitiv.'
          : 'Vizite șterse definitiv.'
        : targets.length === 1
          ? 'Ciornă ștearsă definitiv.'
          : 'Ciorne șterse definitiv.',
    )
  }
  return { management: { run, selected, pending, cancel, actor }, confirmDeletion }
}
