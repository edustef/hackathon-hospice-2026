// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useFloatingPanel } from '../src/voice/useFloatingPanel'

function Panel() {
  const { panel, handle } = useFloatingPanel()
  return (
    <section ref={panel}>
      <button {...handle}>Move</button>
    </section>
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test.each(['pointercancel', 'lostpointercapture'])(
  '%s keeps the progress of a long drag',
  (type) => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<Panel />)
    const button = screen.getByRole('button')
    const panel = button.parentElement!
    const width = 246,
      height = 56
    Object.defineProperties(panel, {
      offsetWidth: { value: width },
      offsetHeight: { value: height },
    })
    panel.getBoundingClientRect = () =>
      new DOMRect(10, window.innerHeight - height - 10, width, height)
    panel.dataset.column = 'left'
    panel.dataset.row = 'bottom'
    button.setPointerCapture = vi.fn()
    const pointer = { pointerId: 1, isPrimary: true, button: 0, clientY: window.innerHeight - 38 }
    fireEvent.pointerDown(button, { ...pointer, clientX: 130 })
    fireEvent.pointerMove(button, {
      ...pointer,
      clientX: 130 + (window.innerWidth - width - 20) * 0.9,
    })
    expect(panel.hasAttribute('data-moving')).toBe(true)
    fireEvent(
      button,
      new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 0, clientY: 0 }),
    )
    expect(panel.dataset.column).toBe('right')
    expect(panel.dataset.row).toBe('bottom')
    expect(panel.hasAttribute('data-moving')).toBe(false)
  },
)
