import { afterEach, expect, test, vi } from 'vitest'
import { workspaceChat } from '../src/voice/workspace.server'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function request(origin = 'http://localhost:3000', extra = {}) {
  return new Request('http://localhost:3000/api/workspace', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'Rapoarte' }],
      steps: [],
      ...extra,
    }),
  })
}

test('dashboard chat relays scoped tools and refuses protected edits', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fake-test-only')
  const call = {
    name: 'navigate',
    arguments: JSON.stringify({ page: 'reports', staff: 'Eduard', period: 'week' }),
    call_id: '1',
  }
  const post = vi.fn(async () => Response.json({ output: [{ type: 'function_call', ...call }] }))
  vi.stubGlobal('fetch', post)
  expect((await workspaceChat(request('https://other.invalid'))).status).toBe(403)
  expect((await workspaceChat(request(undefined, { patient: 'blocked' }))).status).toBe(400)
  expect(post).not.toHaveBeenCalled()
  const send = () => workspaceChat(request())
  expect(await (await send()).json()).toEqual({ call })
  call.name = 'update_visit'
  call.arguments = JSON.stringify({ draftId: 'V1', medical: 'blocked' })
  expect((await send()).status).toBe(502)
})

test('the first chat request includes the validated screen without requiring a tool round trip', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fake-test-only')
  const post = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ output: [{ type: 'message', content: [{ text: 'Rapoarte' }] }] }),
  )
  vi.stubGlobal('fetch', post)
  const screen = { page: 'reports', filters: { staff: 'Ana', period: 'week' } }
  expect(
    (await workspaceChat(request(undefined, { screen: { ...screen, manual: {} } }))).status,
  ).toBe(400)
  expect(post).not.toHaveBeenCalled()
  expect((await workspaceChat(request(undefined, { screen }))).status).toBe(200)
  const body = JSON.parse(String(post.mock.calls[0][1].body))
  expect(body.instructions).toContain('Screen data (Rapoarte)')
  expect(body.instructions).toContain('"staff":"Ana"')
  expect(body.input).toEqual([{ role: 'user', content: 'Rapoarte' }])
})
