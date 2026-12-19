// @vitest-environment jsdom
import { blank, questions } from '../src/visit'
import { createVisitActions } from '../src/voice/tools'
import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { TimeInput } from '@ui-sdk/react/time-input'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(cleanup)

test('the bridge can correct the visit end time and cannot see manual fields', async () => {
  const label = 'Ora de terminare'
  const agent = createAgent({
    allow: (step) => step.label === label && step.action === 'setValue',
  })
  const changed = vi.fn()
  render(
    <form>
      <Field name="endTime">
        <FieldLabel>{label}</FieldLabel>
        <TimeInput hourCycle={24} defaultValue="15:00" onValueChange={changed} />
      </Field>
      <div data-agent-hidden="">
        <TimeInput aria-label="Completare manuală" />
      </div>
    </form>,
  )

  expect(agent.snapshot().map((entry) => entry.label)).toEqual([label])
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: label, action: 'setValue', args: ['14:45'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(changed).toHaveBeenCalledWith('14:45', expect.objectContaining({ source: 'agent' }))
  expect(new FormData(document.querySelector('form')!).get('endTime')).toBe('14:45')
})

test('draft guidance skips known details and moves to manual review after corrections', async () => {
  const visit = { ...blank }
  const action = createVisitActions(() => visit, vi.fn())
  const check = async (nextStep: string) =>
    expect(await action('read_visit', {})).toMatchObject({ visit: { nextStep } })
  await check('În ce zi a avut loc vizita?')
  visit.date = '2026-12-16'
  await check(questions.kind)
  visit.kind = 'La sediu'
  visit.end = '14:45'
  await check(questions.staff)
  visit.staff = 'Eduard'
  await check(questions.start)
  visit.start = '15:00'
  await check(expect.stringContaining('după ora de început'))
  visit.start = '14:00'
  await check(expect.stringContaining('manual'))
})

test('the bridge applies an out-of-order 11:00 start without a date or end', async () => {
  const visit = { ...blank }
  render(
    <Field>
      <FieldLabel>Ora de început</FieldLabel>
      <TimeInput
        hourCycle={24}
        defaultValue={null}
        onValueChange={(value) => {
          visit.start = value
        }}
      />
    </Field>,
  )
  const action = createVisitActions(() => visit, vi.fn())
  await act(async () => {
    expect(
      await action('update_visit', {
        date: null,
        kind: null,
        staff: null,
        start: '11:00',
        end: null,
      }),
    ).toMatchObject({
      ok: true,
      visit: { start: '11:00', date: null, end: null, nextStep: questions.date },
    })
  })
})
