import { useEffect, useRef, useState } from 'react'
import { Avatar, Row, ReviewBadge } from './Worklist'
import { roster, accountFor } from './roster'
import { Folders, SelectAll, SelectionActions, SelectRow } from './Management'
import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@ui-sdk/react/select'
import {
  ArrowRight,
  ArrowUpRight,
  CircleUserRound,
  CalendarRange,
  RotateCcw,
  CalendarCheck2,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  FilePenLine,
  LayoutGrid,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import { kinds, today } from '../visit'
import {
  dates,
  pageTitles,
  periodFor,
  recordLabel,
  todayLists,
  reportSummary,
  reportVisits,
  duration,
  formatDay,
  list,
  periodNames,
  periods,
  summary,
  team,
  uniqueNames,
  fold,
  type Entry,
  type View,
  type Management,
} from './data'

type Go = (view: View, replace?: boolean) => void
type Props = { flagged?: Set<string>; management: Management; entries: Entry[]; view: View; go: Go }
const sections = [
  ['today', pageTitles.today, LayoutGrid],
  ['visits', pageTitles.visits, CalendarDays],
  ['drafts', pageTitles.drafts, FilePenLine],
  ['reports', pageTitles.reports, ChartNoAxesColumn],
] as const

export function Navigation({
  view,
  go,
  count,
  actor,
  onSwitch,
}: {
  view: View
  go: Go
  count: number
  actor?: string
  onSwitch: (name: string) => void
}) {
  const account = accountFor(actor)
  const [expanded, setExpanded] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!expanded) return
    const dismiss = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setExpanded(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded])
  const page = view.page ?? 'today'
  return (
    <div className="mast">
      <div className="frame nav-inner">
        <Button className="wordmark" onClick={() => go({})} aria-label="Hospice Emanuel, acasă">
          <img alt="" src="/emblem.svg" />
          Hospice <span>Emanuel</span>
        </Button>
        <nav aria-label="Navigare principală">
          {sections.map(([key, title, Icon]) => (
            <Button
              className="nav-item"
              key={key}
              aria-label={title}
              aria-current={page === key ? 'page' : undefined}
              onClick={() => go({ page: key })}
            >
              <Icon />
              {title}
              {key === 'drafts' && count > 0 && <small>{count}</small>}
            </Button>
          ))}
        </nav>
        <div className="user">
          <Button
            className="help"
            aria-label="Ajutor"
            aria-current={page === 'help' ? 'page' : undefined}
            title="Ajutor"
            onClick={() => go({ page: 'help' })}
          >
            <CircleHelp />
          </Button>
          <div className="team-menu" ref={menu}>
            <Button
              className="initials"
              ref={trigger}
              aria-expanded={expanded}
              aria-label="Vizualizări și echipă"
              title={account.firstName + ' ' + account.lastName + ' · Schimbă contul demo'}
              onClick={() => setExpanded(!expanded)}
            >
              <span>
                {account.firstName[0]}
                {account.lastName[0]}
              </span>
              <span className="active-profile">
                {account.firstName}
                <small>{account.role}</small>
              </span>
              <ChevronDown className="account-arrow" size={15} />
            </Button>
            {expanded && (
              <div className="shortcuts" onClick={() => setExpanded(false)}>
                <div
                  className="profile-picker"
                  data-agent-hidden=""
                  onClick={(event) => event.stopPropagation()}
                >
                  <label htmlFor="demo-staff">Schimbă contul demo</label>
                  <select
                    id="demo-staff"
                    aria-label="Schimbă contul demo"
                    value={account.firstName}
                    onChange={(event) => {
                      setExpanded(false)
                      onSwitch(event.target.value)
                    }}
                  >
                    {roster.map((person) => (
                      <option key={person.name} value={person.name}>
                        {person.name} {person.surname} · {person.role}
                      </option>
                    ))}
                  </select>
                  <small>Schimbarea încheie conversația.</small>
                </div>
                <span className="nav-section">Vizualizări</span>
                <Button
                  className="nav-item"
                  aria-current={
                    page === 'visits' &&
                    !view.folder &&
                    view.staff === account.firstName &&
                    periodFor(view) === 'all'
                      ? 'true'
                      : undefined
                  }
                  onClick={() => go({ page: 'visits', staff: account.firstName })}
                >
                  <CircleUserRound />
                  Vizitele mele
                </Button>
                <Button
                  className="nav-item"
                  aria-current={
                    page === 'visits' && !view.folder && !view.staff && view.period === 'week'
                      ? 'true'
                      : undefined
                  }
                  onClick={() => go({ page: 'visits', period: 'week' })}
                >
                  <CalendarRange />
                  Săptămâna curentă
                </Button>
                <span className="nav-section">Echipa</span>
                {roster.map((person) => (
                  <Button
                    className="nav-item"
                    key={person.name}
                    aria-label={
                      'Vizitele din această săptămână · ' + person.name + ' ' + person.surname
                    }
                    aria-current={
                      page === 'visits' &&
                      !view.folder &&
                      view.staff === person.name &&
                      view.period === 'week'
                        ? 'true'
                        : undefined
                    }
                    onClick={() => go({ page: 'visits', staff: person.name, period: 'week' })}
                    title={'Vizitele din această săptămână · ' + person.name + ' ' + person.surname}
                  >
                    <Avatar name={person.name} />
                    {person.name} {person.surname}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="no-items">
      <CalendarCheck2 />
      {children}
    </div>
  )
}

function Overview({ rows, drafts, go }: { rows: Entry[]; drafts: Entry[]; go: Go }) {
  const totals = summary(rows)
  return (
    <section className="overview" aria-label="Rezumatul zilei">
      <div className="stats">
        <Button
          aria-label="Vizite confirmate azi"
          onClick={() => go({ page: 'visits', period: 'today' })}
        >
          <span>
            <CalendarCheck2 /> Vizite confirmate
          </span>
          <strong>{totals.count}</strong>
        </Button>
        <Button
          aria-label="Timp în vizite azi"
          onClick={() => go({ page: 'reports', period: 'today' })}
        >
          <span>
            <Clock3 /> Timp în vizite
          </span>
          <strong>{duration(totals.minutes)}</strong>
        </Button>
        <Button aria-label="Ciorne în lucru" onClick={() => go({ page: 'drafts' })}>
          <span>
            <FilePenLine /> Ciorne
          </span>
          <strong>{drafts.length}</strong>
        </Button>
      </div>
    </section>
  )
}

export function Dashboard({
  flagged,
  management,
  entries,
  view,
  go,
  create,
}: Props & { create: () => void }) {
  const account = accountFor(management.actor)
  const day = today()
  const { rows, visibleVisits, drafts } = todayLists(entries, day)
  const home = !view.page || view.page === 'today'
  const title = sections.find(([key]) => key === view.page)?.[1]
  return (
    <>
      <div className="page-title dashboard-title">
        <div>
          <h1>{home ? `Bună, ${account.firstName}!` : title}</h1>
          <p>
            {home
              ? formatDay(day, true)
              : view.page === 'drafts'
                ? 'Continuă fișele începute.'
                : view.page === 'visits'
                  ? 'Fișele individuale ale vizitelor confirmate. Poți modifica fișele tale.'
                  : 'Totaluri pe coleg și perioadă, calculate din vizitele active.'}
          </p>
        </div>
        <Button className="primary" onClick={create}>
          <Plus /> Vizită nouă
        </Button>
      </div>
      {home ? (
        <>
          <Overview rows={rows} drafts={drafts} go={go} />
          <div className="columns today-cards">
            <section className="card daily">
              <div className="card-title">
                <h2>
                  {rows.length || !visibleVisits.length ? 'Vizitele de azi' : 'Vizite recente'}
                </h2>
                <Button className="all" onClick={() => go({ page: 'visits' })}>
                  Toate vizitele <ArrowRight />
                </Button>
              </div>
              {visibleVisits.length ? (
                <div className="records">
                  {visibleVisits.map((row) => (
                    <Row
                      key={row.id}
                      row={row}
                      home={!!rows.length}
                      current={view.id === row.id}
                      open={() => go({ ...view, id: row.id })}
                    />
                  ))}
                </div>
              ) : (
                <Empty>Nicio vizită confirmată azi.</Empty>
              )}
            </section>
            <section className="card drafts pending-list">
              <div className="card-title">
                <h2>Ciorne</h2>
                <Button className="all" onClick={() => go({ page: 'drafts' })}>
                  Vezi toate <ArrowRight />
                </Button>
              </div>
              {drafts.length ? (
                <div className="draft-list">
                  {drafts.map((row) => {
                    const { visit: v, id } = row
                    return (
                      <Button
                        aria-label={recordLabel(row)}
                        aria-description={flagged?.has(id) ? 'De verificat' : undefined}
                        key={id}
                        className="record"
                        aria-current={view.id === id || undefined}
                        aria-expanded={view.id === id}
                        onClick={() => go({ ...view, id })}
                      >
                        <span className="paper">
                          <FilePenLine />
                        </span>
                        <span className="description">
                          <b>{flagged?.has(id) ? <ReviewBadge /> : (v.kind ?? 'Vizită nouă')}</b>
                          <span>
                            {v.date === day ? 'Azi' : formatDay(v.date)}
                            {v.start ? ' · ' + v.start : ''}
                            {v.end ? ' – ' + v.end : ''}
                          </span>
                        </span>
                        <ChevronRight className="chev" />
                      </Button>
                    )
                  })}
                </div>
              ) : (
                <Empty>Nu ai ciorne de completat.</Empty>
              )}
            </section>
          </div>
        </>
      ) : (
        <Registry flagged={flagged} management={management} view={view} entries={entries} go={go} />
      )}
    </>
  )
}

function Picker({
  name,
  options,
  value,
  change,
}: {
  name: string
  options: string[]
  value: string
  change: (v: string) => void
}) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v && change(v)}>
      <SelectTrigger aria-label={name}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Registry({ flagged, management, view, entries, go }: Props) {
  const [expanded, setExpanded] = useState(false)
  const reports = view.page === 'reports'
  const period = periodFor(view)
  const rows = list(entries, view)
  const people = uniqueNames([
    ...roster.map((p) => p.name),
    ...entries.flatMap((row) => team(row.visit)),
  ]).sort((a, b) => a.localeCompare(b, 'ro'))
  const update = (patch: View) => go({ ...view, ...patch }, true)
  const [from, to] = dates(view)
  const periodName = periodNames[periods.indexOf(period)]
  const applied = [
    period === 'custom'
      ? [from, to].map((date) => date?.split('-').reverse().join('.') || '…').join(' – ')
      : period !== periodFor({ page: view.page }) && periodName,
    view.staff,
    view.kind,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      {view.page === 'visits' && <Folders view={view} go={go} />}
      <div className="filters">
        {!reports && (
          <SelectAll rows={rows} management={management} drafts={view.page === 'drafts'} />
        )}
        <div className="search">
          <Search />
          <Input
            aria-label="Caută în listă"
            placeholder="Caută după echipă, tip, oră…"
            value={view.query ?? ''}
            maxLength={100}
            onValueChange={(query) => update({ query: query || undefined })}
          />
          {view.query && (
            <Button aria-label="Șterge căutarea" onClick={() => update({ query: undefined })}>
              <X />
            </Button>
          )}
        </div>
        <Button
          className="filter-toggle"
          aria-expanded={expanded}
          aria-controls="registry-filters"
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal /> Filtre
        </Button>
        {!expanded && applied && <span className="filter-summary">{applied}</span>}
        <div id="registry-filters" className="filter-options">
          <Picker
            name="Perioada"
            options={periodNames}
            value={periodName}
            change={(name) => {
              const next = periods[periodNames.indexOf(name)]
              update({
                period: next,
                from: next === 'custom' ? (from ?? today()) : undefined,
                to: next === 'custom' ? (to ?? today()) : undefined,
              })
            }}
          />
          <Picker
            name="Membru al echipei"
            options={['Toată echipa', ...people]}
            value={
              people.find((p) => fold(p) === fold(view.staff ?? '')) ?? view.staff ?? 'Toată echipa'
            }
            change={(name) => update({ staff: name === 'Toată echipa' ? undefined : name })}
          />
          <Picker
            name="Tipul vizitei"
            options={['Toate tipurile', ...kinds]}
            value={view.kind ?? 'Toate tipurile'}
            change={(kind) => update({ kind: kinds.includes(kind) ? kind : undefined })}
          />
          {period === 'custom' && (
            <div className="range">
              <label>
                De la{' '}
                <Input
                  aria-label="De la"
                  type="date"
                  value={from ?? ''}
                  onValueChange={(value) => update({ from: value || undefined })}
                />
              </label>
              <label>
                Până la{' '}
                <Input
                  aria-label="Până la"
                  type="date"
                  value={to ?? ''}
                  onValueChange={(value) => update({ to: value || undefined })}
                />
              </label>
              {from && to && from > to && <span role="alert">Verifică intervalul.</span>}
            </div>
          )}
        </div>
        {(view.query || applied) && (
          <Button
            className="all reset-view"
            aria-label="Resetează filtrele"
            title="Resetează filtrele"
            onClick={() => go({ page: view.page, folder: view.folder }, true)}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
      {!reports && <SelectionActions rows={rows} management={management} />}
      {reports ? (
        <Report rows={rows} view={view} go={go} />
      ) : (
        <section
          className="card records"
          data-grouped={(view.page === 'visits' && !view.folder) || undefined}
        >
          {rows.length ? (
            rows.map((row, i) => {
              const grouped = view.page === 'visits' && !view.folder
              const heading = grouped
                ? formatDay(row.visit.date, true)
                : view.page === 'drafts'
                  ? 'Ciorne'
                  : view.folder === 'trash'
                    ? 'Șterse recent'
                    : 'Arhivă'
              return (
                <div key={row.id}>
                  {(!i || (grouped && rows[i - 1].visit.date !== row.visit.date)) && (
                    <div className="group-heading">
                      <h2>
                        {heading}
                        {!grouped && <small>{rows.length}</small>}
                      </h2>
                    </div>
                  )}
                  <div
                    className="record-line"
                    data-selected={management.selected.includes(row.id) || undefined}
                  >
                    <SelectRow row={row} management={management} />
                    <Row
                      flagged={flagged?.has(row.id)}
                      row={row}
                      open={() => go({ ...view, id: row.id })}
                    />
                  </div>
                </div>
              )
            })
          ) : (
            <Empty>Nu am găsit nicio fișă.</Empty>
          )}
        </section>
      )}
    </>
  )
}

function Report({ rows, view, go }: { rows: Entry[]; view: View; go: Go }) {
  const { count, minutes, staffParticipants, people: selected } = reportSummary(rows, view.staff)
  const [start, end] = dates(view)
  return (
    <>
      <section className="card report">
        <div className="card-title">
          <h2>{start && end ? formatDay(start) + ' – ' + formatDay(end) : 'Rezumat'}</h2>
          <Button className="all" onClick={() => go(reportVisits(view))}>
            Vezi vizitele <ArrowRight />
          </Button>
        </div>
        <div className="stats">
          <div>
            <span>
              <CalendarCheck2 /> Vizite
            </span>
            <strong>{count}</strong>
          </div>
          <div>
            <span>
              <Clock3 /> Timp în vizite
            </span>
            <strong>{duration(minutes)}</strong>
          </div>
          <div>
            <span>
              <Users /> Participanți
            </span>
            <strong>{staffParticipants}</strong>
          </div>
        </div>
      </section>
      <section className="card breakdown">
        <div className="card-title">
          <h2>Activitate pe coleg</h2>
          <span className="legend">
            {kinds.map((kind, index) => (
              <span key={kind}>
                <i data-kind={index} />
                {kind}
              </span>
            ))}
          </span>
        </div>
        {!selected.length ? (
          <Empty>Nu sunt vizite în această perioadă.</Empty>
        ) : (
          selected.map((person) => (
            <Button
              aria-label={`Vizite · ${person.name}`}
              key={person.name}
              onClick={() => go(reportVisits(view, person.name))}
            >
              <b>
                <Avatar name={person.name} />
                {person.name}
              </b>
              <span className="chart">
                {kinds.map((kind, index) => {
                  const value = rows.filter(
                    (row) =>
                      row.visit.kind === kind &&
                      team(row.visit).some((n) => fold(n) === fold(person.name)),
                  ).length
                  return value ? (
                    <span
                      key={kind}
                      data-kind={index}
                      title={kind + ' · ' + value}
                      style={{ width: (100 * value) / count + '%' }}
                    />
                  ) : null
                })}
              </span>
              <span>
                {person.count} {person.count === 1 ? 'vizită' : 'vizite'}
              </span>
              <span>{duration(person.minutes)}</span>
              <ArrowUpRight />
            </Button>
          ))
        )}
        <p className="hint">
          O vizită comună se numără o singură dată în total. Fiecare participant primește durata
          integrală.
        </p>
      </section>
    </>
  )
}

export function Help() {
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Ajutor</h1>
          <p>Hospice Emanuel</p>
        </div>
        <form method="post" action="/logout" data-agent-hidden="">
          <button type="submit" className="secondary">
            Deconectare
          </button>
        </form>
      </div>
      <section className="card guide">
        <h2>Cum înregistrez o vizită?</h2>
        <p>
          Alege „Vizită nouă” sau deschide asistentul și spune „Am fost azi cu Andrei la domiciliu,
          de la ora 14”. Aplicația calculează automat cele 90 de minute și salvează ciorna în contul
          tău. Vizita trebuie să se încheie până la 16:00, deci poate începe cel târziu la 14:30.
          Niciun membru al echipei nu poate avea două vizite în același timp.
        </p>
        <h2>Cum schimb rolul?</h2>
        <p>
          Apasă inițialele din dreapta sus și alege un cont demo. Fiecare coleg are propriile
          ciorne. Vizitele confirmate apar în rapoartele echipei.
        </p>
        <h2>Ce îi pot cere asistentului?</h2>
        <p>
          Încearcă „Am început la 14:15”, „Arată-mi vizitele mele de săptămâna asta” sau „Înapoi la
          ciornă”. Poți scrie sau vorbi. Oprește vocea asistentului dacă vrei să dictezi fără
          întreruperi.
        </p>
        <h2>Când apare vizita în rapoarte?</h2>
        <p>
          Verifică datele, completează secțiunea manuală și apasă „Confirmă vizita”. Închiderea
          apelului păstrează ciorna. Completează documentația medicală separat, manual.
        </p>
        <h2>Care este diferența dintre Vizite și Rapoarte?</h2>
        <p>
          În Vizite deschizi fiecare fișă. O corectare rămâne ciornă până o confirmi. În Rapoarte
          vezi totalurile pe coleg și perioadă. Vizitele arhivate sau șterse nu intră în totaluri.
          Le poți restabili din Arhivă sau Șterse recent. Ciornele șterse nu pot fi recuperate.
        </p>
        <h2>Ce date pot folosi?</h2>
        <p>
          Folosește doar exemple fictive. În timpul conversației, mesajele, sunetul și detaliile
          administrative solicitate pot fi trimise către OpenAI. Nu include date despre pacienți.
        </p>
      </section>
    </>
  )
}
