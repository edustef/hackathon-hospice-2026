import { monitorCall } from './activity'
import { describeScreen, greeting, type Screen } from './screen'
import type { Action } from './tools'

type Callbacks = {
  screen: () => Screen
  action: Action
  started: () => void
  caption: (role: 'user' | 'assistant', text: string, start?: number, end?: number) => void
  speaking: (active: boolean) => void
  level: (value: number, bands?: number[]) => void
  thinking: (active: boolean) => void
  stopped: (error?: string) => void
  notice: (message: string) => void
}

type ToolCall = { call_id: string; arguments: string; name: string; type: string }
type LiveEvent = {
  type: string
  delta?: string
  start_ms?: number
  end_ms?: number
  delegation_id?: string
  event?: { type: string; item?: ToolCall }
}

export function toolReceiver(
  action: Action,
  send: (event: object) => void,
  notice: Callbacks['notice'],
) {
  const pending = new Map<string, ToolCall[]>()
  const seen = new Set<string>()
  return async ({ delegation_id: id, event }: LiveEvent) => {
    if (!id || !event) return
    const item = event.item
    if (
      event.type === 'response.output_item.done' &&
      item?.type === 'function_call' &&
      !seen.has(item.call_id)
    ) {
      seen.add(item.call_id)
      pending.set(id, [...(pending.get(id) ?? []), item])
    }
    if (['response.failed', 'response.incomplete', 'response.cancelled'].includes(event.type)) {
      pending.delete(id)
      notice('Cererea nu a fost finalizată. Verifică fișa.')
    }
    if (event.type !== 'response.completed') return
    const calls = pending.get(id)
    if (!calls) return
    pending.delete(id)
    for (const call of calls) {
      let result: object
      try {
        result = await action(call.name, JSON.parse(call.arguments))
      } catch {
        notice('Acțiunea a eșuat')
        result = { ok: false, error: 'Unable to apply this action' }
      }
      send({
        type: 'response.item.create',
        item: {
          type: 'function_call_output',
          call_id: call.call_id,
          output: JSON.stringify(result),
        },
      })
    }
    send({ type: 'response.create' })
  }
}

export function startCall(
  callbacks: Callbacks,
  micOff: boolean,
  silent: boolean,
  history: { role: string; content: string }[],
) {
  const peer = new RTCPeerConnection()
  const channel = peer.createDataChannel('oai-events')
  const audio = new Audio()
  audio.autoplay = true
  audio.muted = silent
  const controller = new AbortController()
  let input: MediaStream | undefined
  let meter: ReturnType<typeof setInterval> | undefined
  let lastVoice = -Infinity
  const thinking = new Set<string>()
  let waveform: ReturnType<typeof monitorCall>
  let closed = false
  let started = false
  let lastScreen = ''
  const timeout = setTimeout(() => close('Conectarea a durat prea mult. Încearcă din nou.'), 30000)

  function send(event: object) {
    if (!closed && channel.readyState === 'open') channel.send(JSON.stringify(event))
  }
  function close(error?: string) {
    if (closed) return
    send({ type: 'session.close' })
    closed = true
    clearTimeout(timeout)
    clearInterval(meter)
    waveform?.stop()
    controller.abort()
    window.removeEventListener('pagehide', leave)
    input?.getTracks().forEach((track) => track.stop())
    audio.pause()
    audio.srcObject = null
    if (started && channel.readyState === 'open') setTimeout(() => peer.close(), 750)
    else peer.close()
    callbacks.stopped(error)
  }
  const leave = () => close()
  window.addEventListener('pagehide', leave)
  function mute(off: boolean) {
    micOff = off
    input?.getAudioTracks().forEach((track) => {
      track.enabled = !off
    })
    if (started) send({ type: off ? 'session.input_audio.mute' : 'session.input_audio.unmute' })
  }
  function play() {
    void audio.play().catch(() => {
      if (!closed) callbacks.notice('Redarea audio este blocată. Oprește și repornește vocea.')
    })
  }
  peer.ontrack = ({ track, receiver }) => {
    if (closed) return
    const remote = new MediaStream([track])
    audio.srcObject = remote
    waveform?.attach(remote, () => !audio.paused && !audio.muted)
    play()
    clearInterval(meter)
    meter = setInterval(() => {
      const level = receiver.getSynchronizationSources?.()[0]?.audioLevel ?? 0
      if (level > 0.012) lastVoice = performance.now()
      callbacks.speaking(!audio.paused && !audio.muted && performance.now() - lastVoice < 900)
    }, 100)
  }
  peer.onconnectionstatechange = () => {
    if (['failed', 'closed'].includes(peer.connectionState)) close('Conexiune întreruptă.')
  }
  channel.onclose = () => close('Apel întrerupt.')
  channel.onerror = () => close('Eroare de conexiune.')
  const receive = toolReceiver(callbacks.action, send, callbacks.notice)
  let queue = Promise.resolve()
  channel.onmessage = ({ data }) => {
    if (closed) return
    let event: LiveEvent
    try {
      event = JSON.parse(data)
    } catch {
      return
    }
    switch (event.type) {
      case 'session.started': {
        const screen = callbacks.screen()
        lastScreen = describeScreen(screen)
        clearTimeout(timeout)
        started = true
        mute(micOff)
        callbacks.started()
        send({
          type: 'session.thinking.append',
          delegation_id: null,
          content:
            'Earlier messages for context only. Do not continue old tasks: ' +
            JSON.stringify(history) +
            '\n' +
            lastScreen +
            `\nIf the caller has not spoken, say only “${greeting(screen, 'voice')}” in their language and wait. No questions or actions. If they are already speaking, listen instead.`,
        })
        break
      }
      case 'session.input_transcript.delta':
      case 'session.output_transcript.delta':
        // Refresh on speech, so navigation or editing alone never starts a reply.
        if (event.type === 'session.input_transcript.delta' && event.delta) {
          const screen = describeScreen(callbacks.screen())
          if (screen !== lastScreen) {
            lastScreen = screen
            send({
              type: 'session.thinking.append',
              delegation_id: null,
              content: screen + '\nSilent context update only. Listen to the caller.',
            })
          }
        }
        // Some WebRTC streams omit audioLevel. Captions follow the spoken output.
        if (event.type === 'session.output_transcript.delta' && event.delta)
          lastVoice = performance.now()
        callbacks.caption(
          event.type.includes('input') ? 'user' : 'assistant',
          event.delta ?? '',
          event.start_ms,
          event.end_ms,
        )
        break
      case 'session.delegation.created':
        thinking.add(event.delegation_id ?? '')
        callbacks.thinking(true)
        break
      case 'response.event':
        // A delegation can span several responses, with usage events between tool calls.
        if (
          event.event &&
          (['response.failed', 'response.incomplete', 'response.cancelled'].includes(
            event.event.type,
          ) ||
            (event.event.type === 'response.output_item.done' &&
              event.event.item?.type === 'message'))
        ) {
          thinking.delete(event.delegation_id ?? '')
          thinking.delete('')
          callbacks.thinking(thinking.size > 0)
        }
        queue = queue
          .then(() => (closed ? undefined : receive(event)))
          .catch(() => close('Nu am putut procesa acțiunea.'))
        break
      case 'error':
        close('Eroare GPT-Live. Verifică accesul la modele și încearcă din nou.')
        break
      case 'session.closed':
        close()
    }
  }

  async function connect() {
    try {
      input = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (closed) {
        input.getTracks().forEach((track) => track.stop())
        return
      }
      for (const track of input.getAudioTracks()) {
        track.enabled = !micOff
        peer.addTrack(track, input)
        track.onended = () => close('Microfon deconectat.')
      }
      waveform = monitorCall(input, callbacks.level)
      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      const res = await fetch('/api/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp: offer.sdp, screen: callbacks.screen() }),
        signal: controller.signal,
      })
      const answer = await res.json()
      if (!res.ok) return close(answer.error || 'Conectare eșuată.')
      if (!closed) await peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
    } catch (e) {
      close(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Permite accesul la microfon și încearcă din nou.'
          : 'Verifică microfonul și conexiunea, apoi încearcă din nou.',
      )
    }
  }
  void connect()
  return {
    close: leave,
    mute,
    message(text: string) {
      if (!started || closed || channel.readyState !== 'open') return false
      lastScreen = describeScreen(callbacks.screen())
      send({
        type: 'session.thinking.append',
        delegation_id: null,
        content:
          lastScreen +
          '\nThe caller typed ' +
          JSON.stringify(text) +
          '. Delegate any visit requests as usual and reply aloud now.',
      })
      return true
    },
    silence(off: boolean) {
      audio.muted = off
      if (!off && audio.srcObject) play()
    },
  }
}
