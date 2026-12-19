import { afterEach, expect, test, vi } from 'vitest'
import { exchange } from '../src/voice/session.server'
import { toolReceiver } from '../src/voice/live'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function offer(origin = 'http://localhost:3000') {
  return new Request('http://localhost:3000/api/live', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sdp: 'v=0\r\n', config: { tools: [{ name: 'submit_visit' }] } }),
  })
}

test('the TanStack relay owns the model, tools and credential', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fake-test-only')
  const post = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ session: { id: 'fake' }, transport: { sdp: 'test answer' } }),
  )
  vi.stubGlobal('fetch', post)
  expect((await exchange(offer('https://other.invalid'))).status).toBe(403)
  expect(post).not.toHaveBeenCalled()
  const response = await exchange(offer())
  expect(await response.json()).toEqual({ sdp: 'test answer' })
  const [url, init] = post.mock.calls[0]!
  expect(url).toBe('https://api.openai.com/v1/live/sessions')
  const { session } = JSON.parse(String(init.body))
  expect(session.model).toBe('gpt-live-1.1')
  expect(session.audio.output.voice).toBe('meridian')
  expect(session.store).toBe(false)
  const { tools, model } = session.delegation.responses
  expect(model).toBe('gpt-6-luna')
  expect(tools.some((tool: { name: string }) => tool.name === 'submit_visit')).toBe(false)
})

test('delegated calls run once only after the backend completes', async () => {
  const change = vi.fn(async () => ({ ok: true }))
  const send = vi.fn()
  const receive = toolReceiver(change, send, vi.fn())
  const call = {
    type: 'response.event',
    delegation_id: 'd',
    event: {
      type: 'response.output_item.done',
      item: {
        type: 'function_call',
        name: 'update_visit',
        call_id: '1',
        arguments: '{"start":"14:45"}',
      },
    },
  }
  await receive(call)
  await receive(call)
  expect(change).not.toHaveBeenCalled()
  await receive({ ...call, event: { type: 'response.completed' } })
  expect(change).toHaveBeenCalledExactlyOnceWith('update_visit', { start: '14:45' })
  expect(send.mock.calls).toEqual([
    [
      {
        type: 'response.item.create',
        item: { type: 'function_call_output', call_id: '1', output: '{"ok":true}' },
      },
    ],
    [{ type: 'response.create' }],
  ])
})

test('a failed delegation discards the pending change', async () => {
  const action = vi.fn()
  const send = vi.fn()
  const notice = vi.fn()
  const receive = toolReceiver(action, send, notice)
  const envelope = { type: 'response.event', delegation_id: 'd' }
  await receive({
    ...envelope,
    event: {
      type: 'response.output_item.done',
      item: { type: 'function_call', name: 'update_visit', call_id: '1', arguments: '{}' },
    },
  })
  await receive({ ...envelope, event: { type: 'response.failed' } })
  await receive({ ...envelope, event: { type: 'response.completed' } })
  expect(notice).toHaveBeenCalledOnce()
  expect(action).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

test('dashboard sessions expose only scoped navigation and administrative edit tools', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fake-test-only')
  const post = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ session: { id: 'fake' }, transport: { sdp: 'answer' } }),
  )
  vi.stubGlobal('fetch', post)
  const res = await exchange(offer())
  expect(res.status).toBe(200)
  const { session } = JSON.parse(String(post.mock.calls[0][1].body))
  const tools = session.delegation.responses.tools
  expect(tools.map((t: { name: string }) => t.name)).toEqual([
    'find_patient',
    'read_workspace',
    'navigate',
    'read_visit',
    'start_visit',
    'update_visit',
    'open_staff_visits',
    'lookup_visits',
    'show_lookup',
    'use_control',
    'open_row',
    'manage_records',
  ])
  expect(
    tools.find((t: { name: string }) => t.name === 'update_visit').parameters.required,
  ).toContain('draftId')
  expect(
    tools.find((t: { name: string }) => t.name === 'navigate').parameters.properties.page.enum,
  ).not.toContain('confirm')
})

test('both voice and delegated reasoning start with the open draft and reject protected fields', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fake-test-only')
  const post = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ session: { id: 'fake' }, transport: { sdp: 'answer' } }),
  )
  vi.stubGlobal('fetch', post)
  const visit = {
    date: '2026-12-19',
    kind: 'La domiciliu',
    staff: 'Ana',
    start: '14:00',
    end: '15:30',
  }
  const send = (extra = {}) =>
    exchange(
      new Request(offer(), {
        body: JSON.stringify({
          sdp: 'v=0',
          screen: {
            page: 'today',
            record: { id: 'V105', status: 'draft', visit: { ...visit, ...extra } },
          },
        }),
      }),
    )
  expect((await send({ register: '123' })).status).toBe(400)
  expect(post).not.toHaveBeenCalled()
  expect((await send()).status).toBe(200)
  const { session } = JSON.parse(String(post.mock.calls[0][1].body))
  for (const instructions of [session.instructions, session.delegation.responses.instructions]) {
    expect(instructions).toContain('Screen data (Azi)')
    expect(instructions).toContain('"id":"V105"')
    expect(instructions).toContain('"status":"draft"')
    expect(instructions).toContain('"start":"14:00"')
  }
})
