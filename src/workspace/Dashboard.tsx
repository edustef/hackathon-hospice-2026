import { Avatar, Row, Status } from './Worklist'
import { roster } from './roster'
import { Folders, SelectAll, SelectionActions, SelectRow } from './Management'
import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@ui-sdk/react/select'
import {
  ArrowRight,
  ArrowUpRight,
  CircleUserRound,
  CalendarCheck2,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  CircleHelp,
  Clock3,
  FilePenLine,
  Inbox,
  CalendarRange,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react'
import { kinds, today } from '../visit'
import {
  account,
  isToday,
  recordDestination,
  dates,
  pageTitles,
  periodFor,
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
type Props = { management: Management; entries: Entry[]; view: View; go: Go }
const sections = [
  ['today', pageTitles.today, Inbox],
  ['visits', pageTitles.visits, CalendarDays],
  ['drafts', pageTitles.drafts, FilePenLine],
  ['reports', pageTitles.reports, ChartNoAxesColumn],
] as const

export function Navigation({ view, go, count }: { view: View; go: Go; count: number }) {
  const page = view.page ?? 'today'
  return (
    <div className="mast">
      <div className="frame nav-inner">
        <Button className="wordmark" onClick={() => go({})} aria-label="Hospice Emanuel, acasă">
          <img alt="" src="/emblem.svg" />
          Hospice Emanuel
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
        <div className="shortcuts">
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
              aria-label={'Vizitele din această săptămână · ' + person.name + ' ' + person.surname}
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
        <div className="user">
          <Button
            className="help"
            aria-label="Ajutor"
            aria-current={page === 'help' ? 'page' : undefined}
            title="Ajutor"
            onClick={() => go({ page: 'help' })}
          >
            <CircleHelp />
            <span>Ajutor</span>
          </Button>
          <div className="account">
            <span
              className="initials"
              title={`${account.firstName} ${account.lastName} · Cont demonstrativ`}
            >
              {account.firstName[0]}
              {account.lastName[0]}
            </span>
            <div className="account-name">
              {account.firstName} {account.lastName}
              <span>Prototip · Date fictive</span>
            </div>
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

function Daily({ entries, go, view }: Pick<Props, 'entries' | 'go' | 'view'>) {
  const { rows, drafts, visibleVisits } = todayLists(entries)
  const totals = summary(rows)
  const groups = [
    { page: 'drafts', name: 'Ciorne', items: drafts, link: 'Vezi toate' },
    {
      page: 'visits',
      name: rows.length || !visibleVisits.length ? 'Vizitele de azi' : 'Vizite recente',
      items: visibleVisits,
      link: 'Toate vizitele',
    },
  ] as const
  return (
    <>
      <div className="view-bar day-summary">
        <Button
          aria-label="Vizite confirmate azi"
          onClick={() => go({ page: 'visits', period: 'today' })}
        >
          <CalendarCheck2 />
          {totals.count} {totals.count === 1 ? 'vizită' : 'vizite'} azi
        </Button>
        <Button
          aria-label="Timp în vizite azi"
          onClick={() => go({ page: 'reports', period: 'today' })}
        >
          <Clock3 />
          {duration(totals.minutes)}
        </Button>
        <Button aria-label="Ciorne în lucru" onClick={() => go({ page: 'drafts' })}>
          <FilePenLine />
          {drafts.length} {drafts.length === 1 ? 'ciornă' : 'ciorne'}
        </Button>
      </div>
      {groups.map(({ page, name, items, link }) => (
        <section className={page === 'visits' ? 'daily' : 'pending-list'} key={page}>
          <div className="group-heading">
            <h2>
              <Status confirmed={page === 'visits'} />
              {name}
              <small aria-hidden="true">{items.length}</small>
            </h2>
            <Button className="all" onClick={() => go({ page })}>
              {link}
              <ArrowRight />
            </Button>
          </div>
          {items.length ? (
            items.map((row) => (
              <Row
                key={row.id}
                row={row}
                current={view.id === row.id}
                open={() => go(recordDestination(view, row))}
              />
            ))
          ) : (
            <Empty>
              {page === 'visits' ? 'Nicio vizită confirmată azi.' : 'Nu ai ciorne de completat.'}
            </Empty>
          )}
        </section>
      ))}
    </>
  )
}

export function Dashboard({
  management,
  entries,
  view,
  go,
  create,
}: Props & { create: () => void }) {
  const home = isToday(view)
  const [, title, Icon] = sections.find(([key]) => key === view.page) ?? sections[0]
  return (
    <>
      <div className="workspace-toolbar">
        <h1>
          <Icon />
          {title}
        </h1>
        {home && (
          <span className="day-label">
            <ChevronRight />
            {formatDay(today(), true)}
          </span>
        )}
        {view.page === 'visits' && <Folders view={view} go={go} />}
        <Button className="new-record" onClick={create}>
          <Plus /> Vizită nouă
        </Button>
      </div>
      {home ? (
        <Daily view={view} entries={entries} go={go} />
      ) : (
        <Registry management={management} view={view} entries={entries} go={go} />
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

function Registry({ management, view, entries, go }: Props) {
  const reports = view.page === 'reports'
  const period = periodFor(view)
  const rows = list(entries, view)
  const people = uniqueNames([
    ...roster.map((p) => p.name),
    ...entries.flatMap((row) => team(row.visit)),
  ]).sort((a, b) => a.localeCompare(b, 'ro'))
  const update = (patch: View) => go({ ...view, ...patch }, true)
  const [from, to] = dates(view)
  return (
    <>
      <div className="filters view-bar">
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
        <Picker
          name="Perioada"
          options={periodNames}
          value={periodNames[periods.indexOf(period)]}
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
        {(view.query || view.kind || view.staff || period !== periodFor({ page: view.page })) && (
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
          className="records"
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
                    <Row row={row} open={() => go({ ...view, id: row.id })} />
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
      <section className="report">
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
      <section className="breakdown">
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
          <p>Prototip · Hospice Emanuel</p>
        </div>
        <form method="post" action="/logout" data-agent-hidden="">
          <button type="submit" className="secondary">
            Deconectare
          </button>
        </form>
      </div>
      <section className="guide">
        <h2>Cum înregistrez o vizită?</h2>
        <p>
          Alege „Vizită nouă” sau deschide asistentul și spune „Am fost azi cu Andrei la domiciliu,
          între 14 și 15”. Ciorna se salvează automat în contul tău.
        </p>
        <h2>Ce îi pot cere asistentului?</h2>
        <p>
          Încearcă „Am terminat la 14:45”, „Arată-mi vizitele mele de săptămâna asta” sau „Înapoi la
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
