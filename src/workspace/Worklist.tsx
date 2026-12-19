import type { Patient } from './patients'
import { Button } from '@ui-sdk/react/button'
import {
  CalendarDays,
  TriangleAlert,
  Building2,
  Phone,
  FilePenLine,
  ChevronRight,
  Check,
  ChevronUp,
  ChevronDown,
  Timer,
  CircleDashed,
  Clock3,
  House,
  Users,
} from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { kinds, minutes, endLabel } from '../visit'
import { duration, formatDay, folderLabel, recordLabel, team, type Entry, type View } from './data'
import { roster } from './roster'

export function Avatar({ name }: { name: string }) {
  const index = roster.findIndex((person) => person.name === name)
  const person = roster[index]
  return (
    <span
      className="portrait"
      data-person={index}
      aria-hidden="true"
      title={person ? name + ' ' + person.surname : name}
    >
      {name[0]}
      {person?.surname[0]}
    </span>
  )
}

function Status({ confirmed }: { confirmed: boolean }) {
  return confirmed ? (
    <span className="done-mark">
      <Check />
    </span>
  ) : (
    <CircleDashed className="draft-mark" />
  )
}

function Time({ row }: { row: Entry }) {
  const { start, end } = row.visit
  if (!start && !end) return <span className="hours">—</span>
  return (
    <span className="hours">
      {start ?? '—'}
      {end ? ' – ' + endLabel(row.visit) : ''}
    </span>
  )
}

function TypeIcon({ kind }: { kind: string | null }) {
  const Icon =
    kind === kinds[0]
      ? House
      : kind === kinds[1]
        ? Building2
        : kind === kinds[2]
          ? Phone
          : FilePenLine
  return (
    <span className="type-icon" data-kind={kinds.indexOf(kind ?? '')}>
      <Icon />
    </span>
  )
}

export function ReviewBadge() {
  return (
    <span data-agent-hidden="" className="review-badge">
      <TriangleAlert aria-hidden="true" />
      De verificat
    </span>
  )
}

export function Row({
  flagged,
  row,
  open,
  home = false,
  current,
}: {
  row: Entry
  open: () => void
  flagged?: boolean
  home?: boolean
  current?: boolean
}) {
  const { visit: v } = row
  const total = minutes(v)
  return (
    <Button
      aria-label={recordLabel(row)}
      aria-description={flagged ? 'De verificat' : undefined}
      className="record"
      aria-current={current || undefined}
      aria-expanded={current}
      onClick={open}
    >
      <TypeIcon kind={v.kind} />
      <span className="description">
        <b>
          {flagged ? <ReviewBadge /> : (v.kind ?? 'Vizită nouă')}
          {v.locality && ' · ' + v.locality}
        </b>
        <span>
          {v.staff || 'Echipă nespecificată'}
          {v.schedule && ' · ' + v.schedule}
        </span>
      </span>
      <span className="interval">
        {!home && (
          <b>
            {formatDay(v.date)}
            {v.date ? ' ' + v.date.slice(0, 4) : ''}
          </b>
        )}
        <span>
          {v.start || '– –'} – {v.end || '– –'}
        </span>
      </span>
      <span className="length">{total && total > 0 ? duration(total) : '—'}</span>
      <ChevronRight className="chev" />
    </Button>
  )
}

type RecordNavigation = {
  view: View
  rows: Entry[]
  go: (view: View) => void
}

export function RecordPager({ rows, view, go }: RecordNavigation) {
  const index = rows.findIndex((row) => row.id === view.id)
  if (index < 0 || rows.length < 2) return null
  return (
    <div className="record-pager">
      <small>
        {index + 1} / {rows.length}
      </small>
      {index > 0 && (
        <Button
          aria-label="Fișa anterioară"
          title="Fișa anterioară"
          onClick={() => go({ ...view, id: rows[index - 1].id })}
        >
          <ChevronUp />
        </Button>
      )}
      {index < rows.length - 1 && (
        <Button
          aria-label="Fișa următoare"
          title="Fișa următoare"
          onClick={() => go({ ...view, id: rows[index + 1].id })}
        >
          <ChevronDown />
        </Button>
      )}
    </div>
  )
}

export function RecordList({
  view,
  rows,
  go,
  flagged,
}: RecordNavigation & { flagged: Set<string> }) {
  const active = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' })
  }, [view.id])
  return (
    <aside className="inbox-list" aria-label="Fișe din listă">
      <div className="inbox-title">
        {view.page === 'drafts' ? 'Ciorne' : view.folder ? folderLabel(view.folder) : 'Vizite'}
        {view.staff && ' · ' + view.staff}
        <small>{rows.length}</small>
      </div>
      <div className="inbox-scroll">
        {rows.map((row) => {
          const current = row.id === view.id
          return (
            <Button
              key={row.id}
              ref={current ? active : undefined}
              aria-current={current ? 'true' : undefined}
              aria-label={recordLabel(row)}
              aria-description={flagged.has(row.id) ? 'De verificat' : undefined}
              onClick={() => go({ ...view, id: row.id })}
            >
              <Status confirmed={row.confirmed} />
              <span>
                <b>{flagged.has(row.id) ? <ReviewBadge /> : row.visit.kind || 'Vizită fără tip'}</b>
                <small>{row.visit.staff || 'Fără participanți'}</small>
              </span>
              <span className="inbox-date">
                {formatDay(row.visit.date)}
                <Time row={row} />
              </span>
            </Button>
          )
        })}
      </div>
    </aside>
  )
}

export function VisitProperties({ row, patient }: { row: Entry; patient?: Patient }) {
  const v = row.visit
  const total = minutes(v)
  return (
    <>
      <dl className="properties">
        {patient && (
          <div>
            <dt>
              <Users />
              Pacient
            </dt>
            <dd>
              {patient.name} · {patient.id}
              <br />
              {patient.address}, {patient.locality}, {patient.county}
            </dd>
          </div>
        )}
        {v.bloodPressure && (
          <div>
            <dt>Tensiune</dt>
            <dd>{v.bloodPressure} mmHg</dd>
          </div>
        )}
        {v.pulse && (
          <div>
            <dt>Puls</dt>
            <dd>{v.pulse} bpm</dd>
          </div>
        )}
        {v.oxygen && (
          <div>
            <dt>Saturație O₂</dt>
            <dd>{v.oxygen}%</dd>
          </div>
        )}
        <div>
          <dt>
            <CalendarDays />
            Data vizitei
          </dt>
          <dd>{formatDay(v.date, true)}</dd>
        </div>

        <div>
          <dt>
            <Clock3 />
            Interval
          </dt>
          <dd>
            <span>{v.start || '—'}</span> – <span>{endLabel(v) || '—'}</span>
          </dd>
        </div>
        <div>
          <dt>
            <Timer />
            Durata vizitei
          </dt>
          <dd>{total} min</dd>
        </div>
        {v.locality && (
          <div>
            <dt>
              <House />
              Localitate
            </dt>
            <dd>{v.locality}, Bihor</dd>
          </div>
        )}
        {v.schedule && (
          <div>
            <dt>
              <CalendarDays />
              Programare
            </dt>
            <dd>{v.schedule}</dd>
          </div>
        )}
      </dl>
      <section className="participants">
        <h2>
          <Users />
          Echipa <small>{team(v).length}</small>
        </h2>
        {team(v).map((name) => {
          const person = roster.find((item) => item.name === name)
          return (
            <div key={name}>
              <Avatar name={name} />
              <b>
                {name} {person?.surname}
              </b>
              <span>{person?.role}</span>
            </div>
          )
        })}
      </section>
    </>
  )
}
