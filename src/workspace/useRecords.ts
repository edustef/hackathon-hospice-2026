import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadWorkspace, saveWorkspace } from './recordFunctions'
import {
  recordReducer,
  type Change,
  type RecordsApi,
  type SaveInput,
  type Snapshot,
} from './records'

export class Conflict extends Error {}

const api: RecordsApi = {
  load(signal) {
    const timeout = AbortSignal.timeout(30000)
    return loadWorkspace({ signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  },
  async save(revision, changes, expectedActor) {
    const result = await saveWorkspace({
      data: { revision, changes, expectedActor },
      signal: AbortSignal.timeout(30000),
    })
    if (!result.revision) throw new Conflict()
    return result.revision
  },
}

const queryKey = ['workspace', 'records'] as const
type CachedRecords = Snapshot & { generation: string }

export function recordsOptions(remote = api) {
  return queryOptions({
    queryKey,
    queryFn: async ({ client, signal }): Promise<CachedRecords> => {
      const data = await remote.load(signal)
      const previous = client.getQueryData<CachedRecords>(queryKey)
      if (previous && previous.actor !== data.actor) {
        window.location.replace('/')
        return previous
      }
      // Only a new remote revision should remount the open TanStack Form.
      return previous?.revision === data.revision
        ? previous
        : { ...data, generation: data.revision }
    },
    refetchOnMount: false,
    retry: false,
  })
}

type Queue = {
  pending: Change[]
  timer?: ReturnType<typeof setTimeout>
  writing?: Promise<boolean>
  busy: boolean
  conflict: boolean
}

export function useRecords(remote = api) {
  const client = useQueryClient()
  const queue = useRef<Queue>({ pending: [], busy: false, conflict: false }).current
  const canRefresh = useCallback(
    () => !queue.pending.length && !queue.writing && !queue.busy && !queue.conflict,
    [queue],
  )
  const { data, isError, refetch } = useSuspenseQuery({
    ...recordsOptions(remote),
    refetchOnWindowFocus: canRefresh,
    refetchOnReconnect: canRefresh,
  })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<'' | 'save' | 'conflict'>('')
  // The cache holds acknowledged data. Only unacknowledged edits are overlaid on it.
  const [edits, setEdits] = useState<Change[]>([])
  const { mutateAsync } = useMutation({
    mutationFn: async ({ revision, changes, expectedActor }: SaveInput) =>
      expectedActor
        ? remote.save(revision, changes, expectedActor)
        : remote.save(revision, changes),
    retry: false,
    networkMode: 'always',
  })
  const save = useCallback(
    async (changes: Change[]) => {
      try {
        const base = client.getQueryData<CachedRecords>(queryKey)!
        const entries = changes.reduce(
          recordReducer(base.procedures, base.actor, base.patients),
          base.entries,
        )
        const revision = await mutateAsync({
          revision: base.revision,
          changes,
          expectedActor: base.actor,
        })
        client.setQueryData(queryKey, { ...base, entries, revision })
        setProblem('')
        return true
      } catch (error) {
        queue.conflict = error instanceof Conflict
        setProblem(queue.conflict ? 'conflict' : 'save')
        return false
      }
    },
    [client, mutateAsync, queue],
  )

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(queue.timer)
    if (queue.writing) return queue.writing
    if (queue.conflict || !queue.pending.length) return Promise.resolve(!queue.conflict)
    queue.writing = (async () => {
      try {
        while (queue.pending.length) {
          const batch = queue.pending.slice(0, 100)
          if (!(await save(batch))) return false
          queue.pending.splice(0, batch.length)
          setEdits([...queue.pending])
        }
        if (!queue.busy) void client.invalidateQueries({ queryKey })
        return true
      } finally {
        queue.writing = undefined
      }
    })()
    return queue.writing
  }, [client, queue, save])

  function change(action: Change) {
    if (queue.busy || queue.conflict) return
    void client.cancelQueries({ queryKey })
    queue.pending.push(action)
    setEdits([...queue.pending])
    setProblem('')
    clearTimeout(queue.timer)
    queue.timer = setTimeout(flush, 250)
  }

  async function commit(action: Change) {
    if (queue.busy || queue.conflict) return false
    queue.busy = true
    setBusy(true)
    void client.cancelQueries({ queryKey })
    try {
      if (!(await flush()) || !(await save([action]))) return false
      void client.invalidateQueries({ queryKey })
      return true
    } finally {
      queue.busy = false
      setBusy(false)
    }
  }

  const refresh = useCallback(async () => {
    if (!canRefresh()) return
    const result = await refetch({ cancelRefetch: false })
    if (result.isSuccess && canRefresh()) setProblem('')
  }, [canRefresh, refetch])

  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (queue.busy || queue.pending.length) {
        void flush()
        event.preventDefault()
        event.returnValue = true
      }
    }
    const visibility = () => {
      if (document.hidden) void flush()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('beforeunload', leave)
      void flush()
    }
  }, [flush, queue, refresh])

  return {
    actor: data.actor,
    patients: data.patients ?? [],
    procedures: data.procedures,
    entries: edits.reduce(recordReducer(data.procedures, data.actor, data.patients), data.entries),
    generation: data.generation,
    busy,
    saved: !edits.length,
    problem: problem || (isError ? 'load' : ''),
    change,
    commit,
    refresh,
    flush,
  }
}
