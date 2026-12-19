import { Button } from '@ui-sdk/react/button'
import { Archive, ArchiveRestore, Check, Pencil, Trash2, CircleCheck, Minus } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import {
  formatDay,
  owned,
  canManage,
  folderLabel,
  deleteLabel,
  type Entry,
  type Management,
  type View,
} from './data'

export function RecordActions({ rows, management }: { rows: Entry[]; management: Management }) {
  if (!rows.length) return null
  const ids = rows.map((r) => r.id)
  const first = rows[0]
  return (
    <div className="record-actions">
      {rows.length === 1 && owned(first, management.actor) && first.confirmed && !first.folder && (
        <Button
          className="secondary"
          aria-label="Editează vizita"
          title="Editează vizita"
          onClick={() => management.run('edit', ids)}
        >
          <Pencil />
          <span>Editează vizita</span>
        </Button>
      )}
      {first.confirmed &&
        rows.every((row) =>
          canManage(row, first.folder ? 'restore' : 'archive', management.actor),
        ) &&
        (!first.folder ? (
          <Button
            className="secondary"
            aria-label="Arhivează"
            title="Arhivează"
            onClick={() => management.run('archive', ids)}
          >
            <Archive />
            <span>Arhivează</span>
          </Button>
        ) : (
          <Button
            className="secondary"
            aria-label="Restabilește"
            title="Restabilește"
            onClick={() => management.run('restore', ids)}
          >
            <ArchiveRestore />
            <span>Restabilește</span>
          </Button>
        ))}
      <Button
        className="secondary danger"
        aria-label={deleteLabel(rows)}
        title={deleteLabel(rows)}
        onClick={() => management.run('trash', ids)}
      >
        <Trash2 />
        <span>{deleteLabel(rows)}</span>
      </Button>
    </div>
  )
}

export function Folders({ view, go }: { view: View; go: (view: View) => void }) {
  return (
    <div className="folders">
      {([undefined, 'archive', 'trash'] as const).map((folder) => {
        const Icon = folder === 'archive' ? Archive : folder === 'trash' ? Trash2 : CircleCheck
        return (
          <Button
            key={folder ?? 'active'}
            aria-pressed={folder === view.folder}
            onClick={() => go({ page: 'visits', folder })}
          >
            <Icon />
            {folderLabel(folder)}
          </Button>
        )
      })}
    </div>
  )
}

type SelectionProps = { rows: Entry[]; management: Management }
export function SelectAll({ rows, management, drafts }: SelectionProps & { drafts: boolean }) {
  if (!rows.length) return null
  const count = management.selected.length
  const label = count
    ? 'Deselectează tot'
    : drafts
      ? 'Selectează toate ciornele'
      : 'Selectează toate vizitele'
  return (
    <Button
      className="record-check select-all"
      title={label}
      aria-label={label}
      aria-pressed={count === 0 ? false : count === rows.length ? true : 'mixed'}
      onClick={() => management.run('select', count ? [] : rows.map((r) => r.id))}
    >
      <span>{count > 0 && (count === rows.length ? <Check /> : <Minus />)}</span>
    </Button>
  )
}

export function SelectionActions({ rows, management }: SelectionProps) {
  const selected = rows.filter((row) => management.selected.includes(row.id))
  if (!selected.length) return null
  return (
    <div className="selection-bar">
      <strong>
        {selected.length} {selected.length === 1 ? 'fișă selectată' : 'fișe selectate'}
      </strong>
      <RecordActions rows={selected} management={management} />
    </div>
  )
}

export function SelectRow({ row, management }: { row: Entry; management: Management }) {
  const active = management.selected.includes(row.id)
  return (
    <Button
      className="record-check"
      aria-label={`Selectează ${row.id}`}
      aria-pressed={active}
      onClick={() =>
        management.run(
          'select',
          active
            ? management.selected.filter((id) => id !== row.id)
            : [...management.selected, row.id],
        )
      }
    >
      <span>{active && <Check />}</span>
    </Button>
  )
}

export function DeleteDialog({
  rows,
  cancel,
  confirm,
}: {
  rows: Entry[]
  cancel: () => void
  confirm: () => void
}) {
  const drafts = rows.every((row) => !row.confirmed)
  const purge = rows.every((row) => row.folder === 'trash')
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="delete-title"
      aria-describedby="delete-warning"
      className="delete-dialog"
      onCancel={cancel}
    >
      <h2 id="delete-title">
        {purge
          ? rows.length === 1
            ? 'Ștergi definitiv vizita?'
            : `Ștergi definitiv cele ${rows.length} vizite?`
          : drafts
            ? rows.length === 1
              ? 'Ștergi definitiv ciorna?'
              : `Ștergi definitiv cele ${rows.length} ciorne?`
            : rows.length === 1
              ? 'Ștergi această vizită?'
              : `Ștergi cele ${rows.length} vizite?`}
      </h2>
      <p id="delete-warning">
        {purge
          ? 'Ștergerea este permanentă. Vizitele nu mai pot fi recuperate. Ciornele de corectare rămân separate.'
          : drafts
            ? 'Ștergerea este permanentă. Ciornele șterse nu pot fi recuperate.'
            : 'Vizitele șterse nu mai apar în rapoarte. Le poți recupera din „Șterse recent”.'}
        {rows.some((row) => row.revises) && ' Vizita originală rămâne neschimbată.'}
      </p>
      <ul>
        {rows.map(({ id, visit }) => (
          <li key={id}>
            <b>
              {visit.kind ?? 'Vizită nouă'} · {id}
            </b>
            <span>
              {formatDay(visit.date)} · {visit.start ?? 'Fără oră'} · {visit.staff || 'Fără echipă'}
            </span>
          </li>
        ))}
      </ul>
      <div className="record-actions">
        <Button className="secondary" onClick={cancel}>
          Anulează
        </Button>
        <button data-agent-hidden="" className="primary delete-confirm" onClick={confirm}>
          {drafts || purge ? 'Șterge definitiv' : 'Confirmă ștergerea'}
        </button>
      </div>
    </dialog>
  )
}
