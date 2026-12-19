import { spring } from 'motion'

type Size = { width: number; height: number }
export type Point = { x: number; y: number }
export type Sample = Point & { time: number }

export function bounds(panel: Size, screen: Size) {
  const x = panel.width / 2 + 10
  const y = panel.height / 2 + 10
  return {
    x,
    y,
    maxX: screen.width - x,
    maxY: screen.height - y,
    cx: screen.width / 2,
    cy: screen.height / 2,
  }
}
type Limits = ReturnType<typeof bounds>
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function constrain({ x, y }: Point, b: Limits) {
  return { x: clamp(x, b.x, b.maxX), y: clamp(y, b.y, b.maxY) }
}

// CSS pixels per millisecond
const flickSpeed = 0.22
const throwSpeed = 0.78

export function velocity(samples: Sample[]): Point {
  const up = samples[samples.length - 1]
  let best = { x: 0, y: 0 }
  let bestSpeed = 0
  // Keep the strongest recent push through a natural slowdown at mouse-up.
  // A hold fades it out, and reversing direction discards the old push.
  for (let i = samples.length - 1; i > 0; i--) {
    const end = samples[i]
    const age = up.time - end.time
    if (age >= 155) break
    const v = velocityAt(samples, i)
    const speed = Math.hypot(v.x, v.y)
    if ((up.x - end.x) * v.x + (up.y - end.y) * v.y < -8 * speed) break
    const weight = clamp((155 - age) / 85, 0, 1)
    if (speed * weight > bestSpeed) {
      bestSpeed = speed * weight
      best = { x: v.x * weight, y: v.y * weight }
    }
  }
  return best
}

function velocityAt(samples: Sample[], i: number): Point {
  const last = samples[i]
  // Sample the final push. Interpolate the oldest segment so a slow lead-in
  // can't dilute a short throw when pointer events arrive unevenly.
  const windowMs = 48
  let first = i
  while (first > 0 && last.time - samples[first].time < windowMs) first--
  const start = samples[first]
  // A pause before the flick must not dilute the movement that followed it.
  const firstMove = samples[first + 1] ?? start
  const startTime = firstMove.time - start.time > 100 ? firstMove.time - 32 : start.time
  const cut = Math.max(0, last.time - windowMs - startTime)
  const fraction = cut / Math.max(1, firstMove.time - startTime)
  const elapsed = Math.max(last.time - startTime - cut, 32)
  function speed(axis: 'x' | 'y') {
    const from = start[axis] + fraction * (firstMove[axis] - start[axis])
    return (last[axis] - from) / elapsed
  }
  return { x: speed('x'), y: speed('y') }
}

export function stops(b: Limits): Point[] {
  if (b.x === b.maxX)
    return [
      { x: b.cx, y: b.y },
      { x: b.cx, y: b.maxY },
    ]
  if (b.y === b.maxY)
    return [
      { x: b.x, y: b.cy },
      { x: b.maxX, y: b.cy },
    ]
  return [
    { x: b.x, y: b.y },
    { x: b.cx, y: b.y },
    { x: b.maxX, y: b.y },
    { x: b.x, y: b.cy },
    { x: b.maxX, y: b.cy },
    { x: b.x, y: b.maxY },
    { x: b.cx, y: b.maxY },
    { x: b.maxX, y: b.maxY },
  ]
}

function nearest(point: Point, b: Limits) {
  const distance = (p: Point) => Math.hypot(point.x - p.x, point.y - p.y)
  return stops(b).reduce((a, p) => (distance(p) < distance(a) ? p : a))
}

export function settle(point: Point, v: Point, b: Limits, origin: Point = point) {
  const vx = b.x === b.maxX ? 0 : v.x
  const vy = b.y === b.maxY ? 0 : v.y
  const speed = Math.hypot(vx, vy)
  const closest = nearest(point, b)
  if (speed < flickSpeed) return closest

  // A corner-to-corner gesture is shallower on a wide window. Check both the
  // trajectory and the release so drifting off an edge doesn't turn into a diagonal.
  const width = b.maxX - b.x
  const height = b.maxY - b.y
  const minSlope = clamp((0.55 * height) / width, 0.2, 0.5)
  const minInverseSlope = clamp((0.55 * width) / height, 0.2, 0.5)
  const diagonal = (x: number, y: number) =>
    Math.abs(y) >= Math.abs(x) * minSlope && Math.abs(x) >= Math.abs(y) * minInverseSlope
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  if (diagonal(vx, vy) && diagonal(dx, dy) && dx * vx >= 0 && dy * vy >= 0) {
    return { x: vx < 0 ? b.x : b.maxX, y: vy < 0 ? b.y : b.maxY }
  }

  // A throw through the empty central cell continues to the facing edge.
  if (Math.abs(point.x - b.cx) < width / 4 && Math.abs(point.y - b.cy) < height / 4) {
    return nextStop({ x: b.cx, y: b.cy }, { x: vx, y: vy }, b)
  }

  // Check momentum before choosing the nearest stop. Otherwise every throw
  // released between 25% and 75% of an edge gets pulled to its midpoint.
  const horizontal = Math.abs(vx) > Math.abs(vy)
  const along = horizontal ? vx : vy
  const travel = horizontal ? dx : dy
  const pastMiddle = horizontal ? point.x - b.cx : point.y - b.cy
  const span = horizontal ? width : height
  const passed = pastMiddle * Math.sign(along) > span * 0.05
  // A brief speed spike on a short corner swipe should usually advance one
  // stop. Restore full throw sensitivity by 30% of the edge or 300px.
  const start = nearest(origin, b)
  const fromCorner = start.x !== b.cx && start.y !== b.cy
  const distanceWeight = fromCorner ? Math.min(1, Math.abs(travel) / Math.min(span * 0.3, 300)) : 1
  const throwAcross = Math.abs(along) * distanceWeight >= throwSpeed
  if (travel * along > 0 && (throwAcross || passed)) {
    return nearest(
      horizontal
        ? { x: vx < 0 ? b.x : b.maxX, y: point.y }
        : { x: point.x, y: vy < 0 ? b.y : b.maxY },
      b,
    )
  }

  // A slow drop or a reversal should keep a midpoint the drag already reached.
  if (closest.x !== start.x || closest.y !== start.y) return closest

  return nextStop(start, { x: vx, y: vy }, b)
}

// Arrow keys and gentle flicks both advance one stop along an edge.
export function nextStop(start: Point, direction: Point, b: Limits) {
  const horizontal = Math.abs(direction.x) > Math.abs(direction.y)
  const farX = direction.x < 0 ? b.x : b.maxX
  const farY = direction.y < 0 ? b.y : b.maxY
  const oneStep = start.x !== b.cx && start.y !== b.cy
  if (horizontal) return { x: oneStep && start.x !== farX ? b.cx : farX, y: start.y }
  return { x: start.x, y: oneStep && start.y !== farY ? b.cy : farY }
}

export function glide(start: Point, target: Point, v: Point) {
  const speed = Math.hypot(v.x, v.y)
  const weight = clamp(speed / flickSpeed, 0, 1)
  const strength = clamp((speed - flickSpeed) / (throwSpeed - flickSpeed), 0, 1)
  const stiffness = 420 - 220 * weight + 72 * strength
  function axis(from: number, to: number, speed: number) {
    const limit = Math.abs(to - from) / 110
    return spring({
      keyframes: [from, to],
      velocity: (to - from) * speed > 0 ? clamp(speed * weight, -limit, limit) * 1000 : 0,
      stiffness,
      damping: 2 * Math.sqrt(stiffness),
      restDelta: 0.25,
      restSpeed: 5,
    })
  }
  const horizontal = axis(start.x, target.x, v.x)
  const vertical = axis(start.y, target.y, v.y)
  return (elapsed: number) => {
    const x = horizontal.next(elapsed)
    const y = vertical.next(elapsed)
    return { point: { x: x.value, y: y.value }, done: x.done && y.done }
  }
}
