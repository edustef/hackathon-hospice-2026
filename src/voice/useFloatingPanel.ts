import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import {
  bounds,
  constrain,
  glide,
  nextStop,
  settle,
  velocity,
  type Point,
  type Sample,
} from './placement'

function sample(event: PointerEvent<HTMLButtonElement>): Sample {
  return { x: event.clientX, y: event.clientY, time: event.timeStamp }
}

type Drag = { id: number; pointer: Point; origin: Point; samples: Sample[] }

export function useFloatingPanel() {
  const panel = useRef<HTMLElement>(null)
  const drag = useRef<Drag | null>(null)
  const moved = useRef(false)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  // A phone keyboard can shrink and pan the visual viewport without resizing
  // the layout viewport used by position: fixed. Leave pinch zoom to the browser.
  useEffect(() => {
    const viewport = window.visualViewport
    const el = panel.current
    if (!viewport || !el) return
    const reset = () => {
      el.style.removeProperty('--visible-height')
      el.style.removeProperty('--covered-bottom')
    }
    const sync = () => {
      if (viewport.scale !== 1 || viewport.height >= window.innerHeight - 1) return reset()
      const covered = window.innerHeight - viewport.height - viewport.offsetTop
      el.style.setProperty('--visible-height', viewport.height + 'px')
      el.style.setProperty('--covered-bottom', Math.max(0, covered) + 'px')
    }
    sync()
    viewport.addEventListener('resize', sync)
    viewport.addEventListener('scroll', sync)
    return () => {
      viewport.removeEventListener('resize', sync)
      viewport.removeEventListener('scroll', sync)
      reset()
    }
  }, [])

  function limits() {
    const el = panel.current!
    return bounds(
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    )
  }

  function position(): Point {
    const rect = panel.current!.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }

  // The chosen dock stays in CSS. Pixel offsets exist only during dragging and settling.
  function dock(target: Point) {
    const el = panel.current!
    const b = limits()
    el.dataset.column = target.x === b.cx ? 'center' : target.x === b.x ? 'left' : 'right'
    el.dataset.row = target.y === b.cy ? 'middle' : target.y === b.y ? 'top' : 'bottom'
  }

  function place({ x, y }: Point) {
    const el = panel.current!
    el.setAttribute('data-moving', '')
    el.style.setProperty('--center', x + 'px')
    el.style.setProperty('--bottom', window.innerHeight - y - el.offsetHeight / 2 + 'px')
  }

  function stop() {
    cancelAnimationFrame(frame.current)
    const el = panel.current!
    el.style.removeProperty('--center')
    el.style.removeProperty('--bottom')
    el.removeAttribute('data-moving')
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    cancelAnimationFrame(frame.current)
    moved.current = false
    const pointer = sample(event)
    drag.current = { id: event.pointerId, pointer, origin: position(), samples: [pointer] }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function offset(current: Drag, next: Point) {
    const dx = next.x - current.pointer.x
    const dy = next.y - current.pointer.y
    if (!moved.current && Math.hypot(dx, dy) < 5) return
    moved.current = true
    return constrain({ x: current.origin.x + dx, y: current.origin.y + dy }, limits())
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    const point = offset(current, sample(event))
    if (!point) return
    while (current.samples.length > 1 && current.samples[1].time < event.timeStamp - 180)
      current.samples.shift()
    current.samples.push(sample(event))
    place(point)
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    drag.current = null
    // On capture loss the browser can report (0, 0). Finish at the last
    // real pointer position instead of clearing the drag back to its old dock.
    const up =
      event.type === 'pointerup'
        ? sample(event)
        : { ...current.samples[current.samples.length - 1], time: event.timeStamp }
    const released = offset(current, up)
    if (!released) return stop()
    const from = position()
    const v = velocity([...current.samples, up])
    const target = settle(released, v, limits(), current.origin)
    place(from)
    dock(target)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return stop()
    const motion = glide(from, target, v)
    const startTime = performance.now()
    const tick = (now: number) => {
      if (!panel.current) return
      const { point, done } = motion(Math.max(0, now - startTime))
      if (done) return stop()
      place(constrain(point, limits()))
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const directions: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    }
    if (drag.current || (event.key !== 'Home' && !Object.hasOwn(directions, event.key))) return
    event.preventDefault()
    stop()
    const b = limits()
    const { column, row } = panel.current!.dataset
    const current = {
      x: column === 'left' ? b.x : column === 'right' ? b.maxX : b.cx,
      y: row === 'top' ? b.y : row === 'middle' && b.x !== b.maxX ? b.cy : b.maxY,
    }
    dock(
      event.key === 'Home' ? { x: b.cx, y: b.maxY } : nextStop(current, directions[event.key], b),
    )
  }

  return {
    panel,
    moved,
    handle: {
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: finish,
      onLostPointerCapture: finish,
      onPointerCancel: finish,
      onKeyDown: keyboard,
    },
  }
}
