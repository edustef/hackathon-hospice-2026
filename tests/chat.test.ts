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
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Rapoarte' }], steps: [], ...extra }),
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
