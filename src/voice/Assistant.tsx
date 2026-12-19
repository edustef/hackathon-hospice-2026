import { useActivity } from './activity'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Input } from '@ui-sdk/react/input'
import { Toggle } from '@ui-sdk/react/toggle'
import { useFloatingPanel } from './useFloatingPanel'
import {
  Check,
  ChevronDown,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  ArrowUp,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { greeting, type Screen } from './screen'
import { startCall } from './live'
import type { Action } from './tools'

type Message = {
  role: 'user' | 'assistant'
  content: string
  end?: number
  call?: number
}
type Props = {
  action: Action
  notice: (message: string) => void
  screen: Screen
  changeKey: () => string
  confirming?: boolean
}

function context(messages: Message[]) {
  return messages.slice(-10).map(({ role, content }) => ({ role, content: content.slice(-2000) }))
}

export function Assistant({ action, notice, screen, changeKey, confirming }: Props) {
  // The microphone prompt and multi-step chat can both outlive the initial view.
  const currentScreen = useRef(screen)
  useLayoutEffect(() => {
    currentScreen.current = screen
  }, [screen])
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setLeaving(false), 140)
    return () => clearTimeout(id)
  }, [leaving])
  const { panel, handle, moved } = useFloatingPanel()

  const [phase, setPhase] = useState<'idle' | 'connecting' | 'live'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [micOff, setMic] = useState(false)
  const [silent, setSilent] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [waiting, setWaiting] = useState(false)
  const activity = useActivity(panel, action, waiting)
  const call = useRef<ReturnType<typeof startCall> | null>(null)
  const attempt = useRef(0)
  const launcher = useRef<HTMLButtonElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const active = phase !== 'idle'
  const live = phase === 'live'

  useEffect(
    () => () => {
      attempt.current++
      call.current?.close()
    },
    [],
  )
  useEffect(() => {
    if (!live) return
    const began = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [live])
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [messages, open, waiting])

  function show(visible: boolean) {
    setLeaving(!visible)
    setOpen(visible)
    launcher.current?.focus({ preventScroll: true })
  }

  function stop(reason?: string) {
    activity.reset()
    call.current = null
    setPhase('idle')
    setSpeaking(false)
    setError(reason ?? '')
    notice(reason ?? 'Apel încheiat')
  }

  async function toggleCall() {
    const generation = ++attempt.current
    if (active) {
      if (call.current) call.current.close()
      else stop()
      return
    }
    setError('')
    setSeconds(0)
    setPhase('connecting')
    try {
      const response = await fetch('/api/live', { signal: AbortSignal.timeout(8000) })
      const config = await response.json()
      if (attempt.current !== generation) return
      if (!config.configured) {
        stop(
          'Adaugă OPENAI_API_KEY în .env.local și repornește serverul. Poți completa fișa manual.',
        )
        return
      }
      call.current = startCall(
        {
          screen: () => currentScreen.current,
          action: activity.run,
          level: activity.level,
          thinking: activity.setThinking,
          started: () => {
            setPhase('live')
            notice('Apel conectat')
          },
          caption: (role, delta, start, end) => {
            if (!delta) return
            setMessages((items) => {
              let index = items.length - 1
              // A typed message can arrive mid-word while speech is still streaming.
              while (index >= 0 && items[index].call == null) index--
              const last = items[index]
              const interrupted = index !== items.length - 1
              const gap = start != null && last?.end != null ? start - last.end : undefined
              const continuous = interrupted ? gap != null && gap < 350 : gap == null || gap < 1600
              if (last?.call === generation && last.role === role && continuous) {
                const updated = [...items]
                updated[index] = { ...last, content: last.content + delta, end }
                return updated
              }
              return [...items, { role, content: delta, call: generation, end }]
            })
          },
          speaking: setSpeaking,
          notice,
          stopped: stop,
        },
        micOff,
        silent,
        context(messages),
      )
    } catch {
      if (generation === attempt.current)
        stop('Nu am putut iniția apelul. Verifică serverul și accesul la microfon.')
    }
  }

  async function submit() {
    const content = text.trim()
    if (!content || waiting || phase === 'connecting') return
    setError('')
    if (live && !call.current?.message(content)) {
      setError('Mesajul nu a fost trimis. Verifică apelul.')
      return
    }
    const next: Message[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setText('')
    if (live) return

    const generation = ++attempt.current
    setWaiting(true)
    try {
      const steps: object[] = []
      for (let i = 0; i <= 6; i++) {
        const before = changeKey()
        const res = await fetch('/api/workspace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ screen: currentScreen.current, messages: context(next), steps }),
          signal: AbortSignal.timeout(35000),
        })
        const answer = await res.json()
        if (generation !== attempt.current) return
        if (!res.ok) {
          setError(answer.error)
          setText(content)
          setMessages(messages)
          return
        }
        if (!answer.call) {
          setMessages([...next, { role: 'assistant', content: answer.reply }])
          return
        }
        if (before !== changeKey()) {
          setError('Pagina sau fișa s-a schimbat între timp. Verifică și retrimite mesajul.')
          setText(content)
          setMessages(messages)
          return
        }
        const result = await activity.run(answer.call.name, JSON.parse(answer.call.arguments))
        steps.push({ ...answer.call, output: JSON.stringify(result) })
      }
      setError('Verifică fișa înainte de a continua.')
    } catch {
      setError('Conexiune întreruptă. Verifică fișa și încearcă din nou.')
      setText(content)
      setMessages(messages)
    } finally {
      if (generation === attempt.current) {
        setWaiting(false)
      }
    }
  }

  const duration = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  const talking = live && speaking && !silent
  const mode = (() => {
    if (phase === 'connecting') return 'connecting'
    if (confirming) return 'confirm'
    if (live && !micOff && activity.hearing) return 'input'
    if (activity.task) return 'working'
    if (talking) return 'output'
    if (waiting || activity.thinking) return 'thinking'
    if (live && micOff) return 'muted'
    if (live) return 'listening'
    return error ? 'error' : 'idle'
  })()
  const busy = waiting || activity.thinking || activity.task
  const label =
    phase === 'connecting'
      ? 'Conectare…'
      : live
        ? micOff
          ? 'Microfon oprit'
          : silent
            ? 'Voce oprită'
            : 'În apel'
        : error
          ? 'Vezi mesajul'
          : open
            ? 'Asistent'
            : messages.length
              ? 'Continuă conversația'
              : 'Vorbește cu asistentul'
  const endLabel = live ? 'Închide' : 'Anulează'

  return (
    <section
      ref={panel}
      data-agent-hidden=""
      className="assistant"
      aria-label="Asistent vocal"
      data-open={open || undefined}
      data-activity={mode}
      data-busy={busy || confirming || undefined}
      data-complete={(activity.done && !busy && !confirming) || undefined}
      data-call={active || undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) show(false)
      }}
    >
      <div className="assistant-bar">
        <button
          {...handle}
          ref={launcher}
          aria-expanded={open}
          title="Trage pentru a muta sau folosește săgețile. Home pentru recentrare."
          aria-label={open ? 'Minimizează' : 'Deschide conversația'}
          onClick={(event) => {
            if (!moved.current || event.detail === 0) {
              show(!open)
            }
          }}
        >
          <span className="mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="bar-label" role="status">
            <span className="bar-title" key={label}>
              {label}
            </span>
            <span className="bar-progress">{confirming ? 'Confirmare' : 'Se procesează…'}</span>
          </span>
          <Check className="action-complete" size={16} aria-hidden="true" />
          {active && <time>{duration}</time>}
          {open && <ChevronDown size={18} />}
        </button>
        {!open && (
          <button
            className={active ? 'round hang' : 'round start-call'}
            aria-label={active ? endLabel : 'Începe apelul'}
            title={active ? endLabel : 'Începe apelul'}
            onClick={toggleCall}
            disabled={!active && waiting}
          >
            <Phone className="phone-on" />
            <PhoneOff className="phone-off" />
          </button>
        )}
      </div>
      {(open || leaving) && (
        <div className="assistant-body" inert={!open} aria-hidden={!open || undefined}>
          <div className="thread" ref={thread} aria-live="polite">
            {!messages.length && <p>{greeting(screen, active ? 'voice' : 'chat')}</p>}
            {messages.map((m, i) => (
              <p key={i} data-role={m.role}>
                <span className="sr-only">{m.role === 'user' ? 'Tu' : 'Asistent'} · </span>
                {m.content}
              </p>
            ))}
            {waiting && <p>Se scrie…</p>}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {live && (
            <div className="controls">
              <Toggle
                aria-label="Oprește microfonul"
                title={micOff ? 'Pornește microfonul' : 'Oprește microfonul'}
                pressed={micOff}
                onPressedChange={(off) => {
                  setMic(off)
                  call.current?.mute(off)
                }}
              >
                {micOff ? <MicOff /> : <Mic />}
              </Toggle>
              <Toggle
                aria-label="Oprește vocea asistentului"
                title={silent ? 'Pornește vocea' : 'Oprește vocea'}
                pressed={silent}
                onPressedChange={(off) => {
                  setSilent(off)
                  call.current?.silence(off)
                }}
              >
                {silent ? <VolumeX /> : <Volume2 />}
              </Toggle>
            </div>
          )}
          <div className="compose-row">
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              <Input
                aria-label="Mesaj pentru asistent"
                placeholder="Scrie un mesaj…"
                value={text}
                onValueChange={setText}
                maxLength={2000}
                autoComplete="off"
                readOnly={waiting}
              />
              <button
                type="submit"
                className="round"
                aria-label="Trimite mesajul"
                disabled={!text.trim() || waiting || phase === 'connecting'}
              >
                <ArrowUp />
              </button>
            </form>
            <button
              className={active ? 'round hang' : 'round start-call'}
              aria-label={!open ? undefined : active ? endLabel : 'Începe apelul'}
              title={active ? endLabel : 'Începe apelul'}
              onClick={toggleCall}
              disabled={!active && waiting}
            >
              <Phone className="phone-on" />
              <PhoneOff className="phone-off" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
