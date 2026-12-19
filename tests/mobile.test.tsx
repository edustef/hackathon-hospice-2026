// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Assistant } from '../src/voice/Assistant'
import { Dashboard } from '../src/workspace/Dashboard'
import { seed } from '../src/workspace/data'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('the chat follows the keyboard and releases its offsets on zoom or dismissal', () => {
  const viewport = Object.assign(new EventTarget(), {
    height: window.innerHeight,
    offsetTop: 0,
    scale: 1,
  })
  vi.stubGlobal('visualViewport', viewport)
  render(
    <Assistant action={vi.fn()} notice={vi.fn()} changeKey={() => ''} screen={{ page: 'today' }} />,
  )
  fireEvent.click(screen.getByLabelText('Deschide conversația'))
  const { style } = screen.getByLabelText('Asistent vocal')
  viewport.height -= 300
  viewport.dispatchEvent(new Event('resize'))
  expect(style.getPropertyValue('--covered-bottom')).toBe('300px')
  expect(style.getPropertyValue('--visible-height')).toBe(viewport.height + 'px')
  viewport.offsetTop = 42
  viewport.dispatchEvent(new Event('scroll'))
  expect(style.getPropertyValue('--covered-bottom')).toBe('258px')
  viewport.scale = 2
  viewport.dispatchEvent(new Event('resize'))
  expect(style.getPropertyValue('--visible-height')).toBe('')
  viewport.scale = 1
  viewport.height = window.innerHeight
  viewport.offsetTop = 0
  viewport.dispatchEvent(new Event('resize'))
  expect(style.getPropertyValue('--covered-bottom')).toBe('')
})

test('collapsing filters keeps the date range and team visible without changing the report', () => {
  const go = vi.fn()
  render(
    <Dashboard
      view={{ page: 'reports', period: 'custom', from: '2026-12-01', to: '2026-12-19', staff: 'Ana' }}
      entries={seed()}
      management={{ selected: [], pending: [], run: vi.fn(), cancel: vi.fn() }}
      create={vi.fn()}
      go={go}
    />,
  )
  const toggle = screen.getByRole('button', { name: 'Filtre' })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(screen.getByText('01.12.2026 – 19.12.2026 · Ana')).toBeTruthy()
  expect(go).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Resetează filtrele'))
  expect(go).toHaveBeenCalledWith({ page: 'reports', folder: undefined }, true)
})
