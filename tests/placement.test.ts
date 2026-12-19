import { expect, test } from 'vitest'
import { bounds, glide, nextStop, settle, stops, velocity } from '../src/voice/placement'

const screen = { width: 1200, height: 800 }
const panel = { width: 372, height: 380 }
const b = bounds(panel, screen)
const still = { x: 0, y: 0 }

test('the only destinations are the four corners and four edge midpoints', () => {
  const expected = [
    { x: 196, y: 200 },
    { x: 600, y: 200 },
    { x: 1004, y: 200 },
    { x: 196, y: 400 },
    { x: 1004, y: 400 },
    { x: 196, y: 600 },
    { x: 600, y: 600 },
    { x: 1004, y: 600 },
  ]
  expect(stops(b)).toEqual(expected)
  const keys = new Set(expected.map((p) => p.x + ',' + p.y))
  for (const origin of expected) {
    for (let i = 0; i < 80; i++) {
      const point = { x: b.x + ((i * 157) % 808), y: b.y + ((i * 41) % 400) }
      for (const speed of [0, 0.16, 0.21, 0.22, 0.77, 0.78, 1, 6]) {
        const v = { x: Math.cos(i) * speed, y: Math.sin(i) * speed }
        const target = settle(point, v, b, origin)
        expect(keys.has(target.x + ',' + target.y)).toBe(true)
      }
    }
  }
})

test('a held drop anywhere including the center locks to the closest perimeter point', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 450, y: 280, time: 100 },
    { x: 450, y: 280, time: 270 },
  ])
  expect(v).toEqual(still)
  expect(settle({ x: 450, y: 280 }, v, b)).toEqual({ x: b.cx, y: b.y })
  expect(settle({ x: 600, y: 401 }, v, b)).toEqual({ x: b.cx, y: b.maxY })
  expect(settle({ x: 600, y: 400 }, v, b)).toEqual({ x: b.cx, y: b.y })
  expect(settle({ x: 310, y: 390 }, v, b)).toEqual({ x: b.x, y: b.cy })
})

test('fast throws land on the perimeter', () => {
  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      if (!x && !y) continue
      const target = settle({ x: 600, y: 400 }, { x: x * 1.35, y: y * 1.35 }, b)
      expect(target).toEqual({ x: [b.x, b.cx, b.maxX][x + 1], y: [b.y, b.cy, b.maxY][y + 1] })
    }
  }
})

test('a short flick continues toward its next fixed stop without overshoot', () => {
  const point = { x: 633, y: b.maxY }
  const v = velocity([
    { x: 600, y: 0, time: 0 },
    { x: 633, y: 0, time: 55 },
    { x: 633, y: 0, time: 83 },
  ])
  expect(v.x).toBeCloseTo(33 / 55)
  const target = settle(point, v, b)
  expect(target).toEqual({ x: b.maxX, y: b.maxY })
  const motion = glide(point, target, v)
  const path = [0, 16, 50, 100, 105, 110, 180, 330, 680, 1300].map((t) => motion(t).point.x)
  expect(path[0]).toBeCloseTo(point.x)
  expect(path[1]).toBeGreaterThan(point.x + 4)
  expect(path[3]).toBeGreaterThan(point.x + 25)
  expect(path).toEqual([...path].sort((a, b) => a - b))
  expect(path.at(-1)).toEqual(target.x)
  expect(motion(1300).done).toBe(true)
})

test('a stationary release near a target slides to it and settles', () => {
  const p = { x: b.x + 32, y: b.cy + 30 }
  const motion = glide(p, settle(p, still, b), still)
  expect(motion(50).point.x).toBeLessThan(p.x)
  expect(motion(1200)).toEqual({ point: { x: b.x, y: b.cy }, done: true })
})

test('the full-width panel has no center target on a phone', () => {
  const phone = bounds({ width: 370, height: 380 }, { width: 390, height: 844 })
  expect(stops(phone)).toEqual([
    { x: 195, y: phone.y },
    { x: 195, y: phone.maxY },
  ])
  expect(settle({ x: 195, y: 398 }, still, phone)).toEqual({ x: 195, y: phone.y })
})

test('a fast upward throw decelerates before the top even with limited travel', () => {
  const from = { x: 640, y: 490 }
  const to = { x: 640, y: 200 }
  const motion = glide(from, to, { x: 0, y: -4 })
  expect(motion(90).point.y).toBeGreaterThan(300)
  for (let t = 105; t < 1100; t += 16) expect(motion(t).point.y).toBeGreaterThanOrEqual(to.y)
  expect(motion(1200)).toEqual({ point: to, done: true })
})

test('slow drags stay at the closest stop while a quick flick moves to the next one', () => {
  const origin = { x: b.x, y: b.y }
  const drop = { x: b.x + 40, y: b.y + 10 }
  expect(settle(drop, { x: 0.18, y: 0.03 }, b, origin)).toEqual(origin)
  expect(settle(drop, { x: 0.55, y: 0.03 }, b, origin)).toEqual({ x: b.cx, y: b.y })
  expect(settle(drop, { x: 0.03, y: 3 }, b, origin)).toEqual({ x: b.x, y: b.cy })
})

test('crossing from a side midpoint skips the empty center', () => {
  const left = { x: b.x, y: b.cy }
  const top = { x: b.cx, y: b.y }
  expect(settle(left, { x: 1, y: 0 }, b)).toEqual({ x: b.maxX, y: b.cy })
  expect(settle(top, { x: 0, y: 1 }, b)).toEqual({ x: b.cx, y: b.maxY })
})

test('a fast release straight into an edge keeps its midpoint despite small sideways drift', () => {
  for (const sign of [-1, 1]) {
    const x = sign < 0 ? b.x : b.maxX
    const y = sign < 0 ? b.y : b.maxY
    expect(settle({ x, y: b.cy + 28 }, { x: sign * 1.3, y: 0.1 }, b)).toEqual({ x, y: b.cy })
    expect(settle({ x: b.cx + 28, y }, { x: 0.1, y: sign * 1.3 }, b)).toEqual({ x: b.cx, y })
  }
})

test('a throw along a constrained phone axis cannot invent a center snap', () => {
  const phone = bounds({ width: 370, height: 380 }, { width: 390, height: 844 })
  const point = { x: 195, y: 398 }
  expect(settle(point, { x: 1.6, y: 0 }, phone)).toEqual({ x: phone.cx, y: phone.y })
  expect(settle(point, { x: 0.06, y: -1.6 }, phone)).toEqual({ x: 195, y: phone.y })
})

test('only the short top-left swipe stops at the midpoint on a wide window', () => {
  const l = bounds({ width: 246, height: 56 }, { width: 1696, height: 934 })
  const origin = { x: l.x, y: l.y }
  expect(settle({ x: 550, y: 50 }, { x: 3, y: 0.04 }, l, origin)).toEqual({ x: l.maxX, y: l.y })
  expect(settle({ x: 140, y: 132 }, { x: 0.01, y: 1.3 }, l, origin)).toEqual({ x: l.x, y: l.cy })
  expect(settle({ x: 134, y: 263 }, { x: 0.06, y: 1.4 }, l, origin)).toEqual({ x: l.x, y: l.maxY })
})

test('fast swipes along each edge reach the midpoint for short travel and the far corner for longer travel', () => {
  for (const size of [panel, { width: 246, height: 56 }]) {
    const l = bounds(size, screen)
    for (const x of [l.x, l.maxX])
      for (const y of [l.y, l.maxY]) {
        const farX = x === l.x ? l.maxX : l.x
        const farY = y === l.y ? l.maxY : l.y
        for (let percent = 5; percent <= 100; percent++) {
          const along = percent / 100
          const horizontal = { x: x + (farX - x) * along, y }
          const vertical = { x, y: y + (farY - y) * along }
          expect(settle(horizontal, { x: 1.6 * Math.sign(farX - x), y: 0 }, l, { x, y })).toEqual({
            x: percent < 15 ? l.cx : farX,
            y,
          })
          expect(settle(vertical, { x: 0, y: 1.6 * Math.sign(farY - y) }, l, { x, y })).toEqual({
            x,
            y: percent < 15 ? l.cy : farY,
          })
        }
      }
  }
})

test('continuing past the midpoint at moderate speed keeps moving forward', () => {
  const origin = { x: b.x, y: b.maxY }
  const point = { x: b.x + (b.maxX - b.x) * 0.72, y: b.maxY }
  const v = { x: 0.45, y: 0 }
  const target = settle(point, v, b, origin)
  expect(target).toEqual({ x: b.maxX, y: b.maxY })
  const move = glide(point, target, v)
  expect(move(32).point.x).toBeGreaterThan(point.x)
  expect(move(1300).point).toEqual(target)
})

test('pressing and waiting before a quick drag still produces a flick', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 48, y: 0, time: 600 },
    { x: 93, y: 0, time: 617 },
    { x: 93, y: 0, time: 628 },
  ])
  expect(v.x).toBeGreaterThan(0.9)
})

test('small slow adjustments stay at the closest stop', () => {
  for (const anchor of stops(b)) {
    for (const speed of [0.05, 0.1, 0.15, 0.19]) {
      expect(settle({ x: anchor.x + 20, y: anchor.y - 10 }, { x: speed, y: 0 }, b, anchor)).toEqual(
        anchor,
      )
    }
  }
})

test('a medium release just beyond a midpoint catches it, but a new drag can leave it', () => {
  const corner = { x: b.x, y: b.y }
  const mid = { x: b.cx, y: b.y }
  const point = { x: b.cx + 32, y: b.y + 6 }
  const v = { x: 0.52, y: 0 }
  expect(settle(point, v, b, corner)).toEqual(mid)
  expect(settle(point, v, b, mid).x).toBeGreaterThan(point.x)
})

test('a short flick after a long hold uses the speed of the last movement', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 20, y: 0, time: 500 },
    { x: 55, y: 0, time: 517 },
    { x: 55, y: 0, time: 525 },
  ])
  expect(v.x).toBeGreaterThan(0.9)
})

test('a stronger throw can still skip the midpoint at the same distance on every edge', () => {
  for (const dir of [-1, 1]) {
    const x = dir > 0 ? b.x : b.maxX
    const y = dir > 0 ? b.y : b.maxY
    for (const row of [b.y, b.maxY]) {
      const start = { x, y: row }
      const release = { x: x + dir * 112, y: row }
      expect(settle(release, { x: dir * 1.25, y: 0.06 }, b, start)).toEqual({ x: b.cx, y: row })
      expect(settle(release, { x: dir * 2.1, y: 0.06 }, b, start)).toEqual({
        x: dir > 0 ? b.maxX : b.x,
        y: row,
      })
    }
    for (const column of [b.x, b.maxX]) {
      const start = { x: column, y }
      const release = { x: column, y: y + dir * 68 }
      expect(settle(release, { x: 0.06, y: dir * 1.1 }, b, start)).toEqual({ x: column, y: b.cy })
      expect(settle(release, { x: 0.06, y: dir * 1.9 }, b, start)).toEqual({
        x: column,
        y: dir > 0 ? b.maxY : b.y,
      })
    }
  }
})

test('deliberate midpoint drops and last-moment reversals keep the nearest stop', () => {
  for (const dir of [-1, 1]) {
    const x = dir > 0 ? b.x : b.maxX
    const y = dir > 0 ? b.y : b.maxY
    for (const fraction of [0.51, 0.86, 1.04, 1.49]) {
      for (const speed of [-5 * dir, -0.9 * dir, 0, 0.12 * dir]) {
        const horizontal = { x: x + (b.cx - x) * fraction, y: y + dir * 5 }
        const vertical = { x: x + dir * 5, y: y + (b.cy - y) * fraction }
        expect(settle(horizontal, { x: speed, y: 0.1 }, b, { x, y })).toEqual({ x: b.cx, y })
        expect(settle(vertical, { x: 0.1, y: speed }, b, { x, y })).toEqual({ x, y: b.cy })
      }
    }
  }
})

test('a diagonal throw across a wide window reaches the opposite corner, even at a shallow angle', () => {
  const wide = bounds(panel, { width: 1696, height: 934 })
  for (const dx of [-1, 1])
    for (const dy of [-1, 1]) {
      const x = dx > 0 ? wide.x : wide.maxX
      const y = dy > 0 ? wide.y : wide.maxY
      const target = { x: dx > 0 ? wide.maxX : wide.x, y: dy > 0 ? wide.maxY : wide.y }
      for (const distance of [120, 430]) {
        expect(
          settle(
            { x: x + dx * distance, y: y + dy * distance * 0.35 },
            { x: dx * 2.2, y: dy * 0.77 },
            wide,
            { x, y },
          ),
        ).toEqual(target)
      }
    }
})

test('a final burst after a slow lead-in is enough to throw across the bottom edge', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 6, y: 0, time: 80 },
    { x: 50, y: 0, time: 97 },
    { x: 98, y: 0, time: 114 },
    { x: 98, y: 0, time: 130 },
  ])
  expect(settle({ x: b.x + 98, y: b.maxY }, v, b, { x: b.x, y: b.maxY })).toEqual({
    x: b.maxX,
    y: b.maxY,
  })
})

test('a last-moment reversal cannot start the glide back toward the corner', () => {
  const from = { x: b.cx - 50, y: b.maxY }
  const v = { x: -1.9, y: 0 }
  const target = settle(from, v, b, { x: b.x, y: b.maxY })
  const motion = glide(from, target, v)
  expect(motion(16).point.x).toBeGreaterThan(from.x)
  expect(motion(1200).point).toEqual({ x: b.cx, y: b.maxY })
})

test.each([
  ['light swipe', 30, b.cx],
  ['short, quick swipe', 90, b.cx],
  ['longer throw', 195, b.maxX],
])('%s still carries after easing off before release', (_, distance, target) => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: distance / 2, y: 0, time: 50 },
    { x: distance, y: 0, time: 100 },
    { x: distance + 2, y: 0, time: 128 },
    { x: distance + 3, y: 0, time: 154 },
    { x: distance + 3, y: 0, time: 170 },
  ])
  const origin = { x: b.x, y: b.maxY }
  expect(settle({ x: b.x + distance + 3, y: b.maxY }, v, b, origin)).toEqual({
    x: target,
    y: b.maxY,
  })
})

test('a late change of direction replaces the earlier push', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 68, y: 0, time: 50 },
    { x: 56, y: 0, time: 82 },
    { x: 44, y: 0, time: 110 },
    { x: 44, y: 0, time: 118 },
  ])
  expect(v.x).toBeLessThan(-0.25)
})

test('a pause before release lets the panel settle at the nearest stop', () => {
  const v = velocity([
    { x: 0, y: 0, time: 0 },
    { x: 70, y: 0, time: 55 },
    { x: 71, y: 0, time: 190 },
    { x: 71, y: 0, time: 220 },
  ])
  expect(settle({ x: b.x + 71, y: b.maxY }, v, b, { x: b.x, y: b.maxY })).toEqual({
    x: b.x,
    y: b.maxY,
  })
})

test('arrow keys keep moving one stop regardless of throw sensitivity', () => {
  const corner = { x: b.x, y: b.maxY }
  expect(nextStop(corner, { x: 1, y: 0 }, b)).toEqual({ x: b.cx, y: b.maxY })
  expect(nextStop(corner, { x: 0, y: -1 }, b)).toEqual({ x: b.x, y: b.cy })
})

test('a short, quick swipe from bottom left stops at bottom middle, then the next reaches bottom right', () => {
  for (const size of [panel, { width: 246, height: 56 }]) {
    const l = bounds(size, { width: 1696, height: 934 })
    const start = { x: l.x, y: l.maxY }
    const mid = { x: l.cx, y: l.maxY }
    const v = velocity([0, 1, 2, 3, 4].map((i) => ({ x: i * 21, y: -i * 2, time: i * 16 })))
    expect(settle({ x: l.x + 84, y: l.maxY - 8 }, v, l, start)).toEqual(mid)
    expect(settle({ x: l.cx + 84, y: l.maxY - 8 }, v, l, mid)).toEqual({ x: l.maxX, y: l.maxY })
  }
})
