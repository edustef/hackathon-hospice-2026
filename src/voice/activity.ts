import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Action } from './tools'

export function useActivity(
  panel: RefObject<HTMLElement | null>,
  action: Action,
  waiting: boolean,
) {
  const [hearing, setHearing] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [task, setTask] = useState(false)
  const [done, setDone] = useState(false)

  const latest = useRef(0)

  useEffect(() => {
    if (!done || task || thinking || waiting) return
    const id = setTimeout(() => setDone(false), 900)
    return () => clearTimeout(id)
  }, [done, task, thinking, waiting])
  useEffect(
    () => () => {
      latest.current++
    },
    [],
  )
  function level(volume: number, bands?: number[]) {
    const bars = panel.current?.querySelectorAll<HTMLElement>('.mark i')
    bars?.forEach((bar, i) => bar.style.setProperty('--energy', String(bands?.[i] ?? volume)))
    setHearing(volume > 0)
  }
  function reset() {
    latest.current++
    level(0)
    setDone(false)
    setTask(false)
    setThinking(false)
  }
  const run: Action = async (name, args) => {
    const id = ++latest.current
    const reading = ['read_workspace', 'read_visit', 'lookup_visits', 'find_patient'].includes(name)
    if (!reading) setDone(false)
    setTask(true)
    try {
      const result = await action(name, args)
      if (
        id === latest.current &&
        !reading &&
        'ok' in result &&
        result.ok &&
        !('awaitingDeleteConfirmation' in result && result.awaitingDeleteConfirmation)
      ) {
        setDone(true)
      }
      return result
    } finally {
      if (id === latest.current) setTask(false)
    }
  }
  return { run, reset, level, hearing, thinking, setThinking, task, done }
}

// Read six speech-frequency bands from the call itself. No additional capture,
// recording, playback or React render per sample.
const edges = [90, 220, 420, 760, 1300, 2400, 4600]
function meter(context: AudioContext, stream: MediaStream) {
  const node = context.createAnalyser()
  node.fftSize = 1024
  node.smoothingTimeConstant = 0.55
  const bins = new Float32Array(node.frequencyBinCount)
  const boundaries = edges.map((hz) => Math.round((hz * node.fftSize) / context.sampleRate))
  const source = context.createMediaStreamSource(stream)
  source.connect(node)
  return () => {
    node.getFloatFrequencyData(bins)
    return boundaries.slice(1).map((end, i) => {
      let peak = -Infinity
      for (let j = boundaries[i]; j < end; j++) peak = Math.max(peak, bins[j])
      return Math.max(0, Math.min(1, (peak + 58) / 40))
    })
  }
}
export function monitorCall(stream: MediaStream, level: (volume: number, bands: number[]) => void) {
  if (typeof AudioContext === 'undefined') return
  let context: AudioContext
  try {
    context = new AudioContext()
  } catch {
    return
  }
  try {
    const input = meter(context, stream)
    let output: (() => number[]) | undefined
    let audible = () => false
    void context.resume().catch(() => {})
    let lastInput = -Infinity
    let previous = ''
    const timer = setInterval(() => {
      const mic = input()
      const voice = output && audible() ? output() : undefined
      const peak = Math.max(...mic)
      if (peak > 0.25) lastInput = performance.now()
      const hearing = performance.now() - lastInput < 240
      const bands = mic.map((v, i) => Math.round(Math.max(v, voice?.[i] ?? 0) * 100) / 100)
      const key = String(hearing) + bands.join(',')
      if (key !== previous) level(hearing ? 1 : 0, bands)
      previous = key
    }, 40)
    return {
      attach(stream: MediaStream, playing: () => boolean) {
        try {
          output = meter(context, stream)
        } catch {
          return
        }
        audible = playing
      },
      stop() {
        clearInterval(timer)
        void context.close().catch(() => {})
      },
    }
  } catch {
    void context.close().catch(() => {})
  }
}
