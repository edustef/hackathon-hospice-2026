import { expect, test, vi } from 'vitest'
import { gate } from '../src/access.server'

const host = 'https://demo.example'
const env = {
  DEMO_PASSWORD: crypto.randomUUID(),
  LOGINS: { limit: async () => ({ success: true }) },
}
const post = (path: string, password: string, origin = host) => {
  const body = new URLSearchParams({ password })
  return new Request(host + path, {
    method: 'POST',
    body,
    headers: { Origin: origin, 'Content-Length': String(body.toString().length) },
  })
}
const read = (path: string, cookie = '', origin = host) =>
  new Request(origin + path, { headers: { Cookie: cookie } })

test('the password gate covers pages, assets, D1 and every AI endpoint and fails closed', async () => {
  for (const path of ['/', '/?page=reports'])
    expect(await (await gate(read(path), env))?.text()).toContain('Acces la aplicație')
  for (const path of ['/_serverFn/records', '/api/workspace', '/api/live', '/assets/main.js']) {
    expect((await gate(read(path), env))?.status).toBe(401)
    expect((await gate(post(path, ''), env))?.status).toBe(401)
  }
  expect((await gate(post('/_serverFn/records', '', 'https://other.invalid'), env))?.status).toBe(
    403,
  )
  expect((await gate(read('/'), { ...env, DEMO_PASSWORD: '' }))?.status).toBe(503)
  expect(
    (await gate(post('/login', env.DEMO_PASSWORD, 'https://other.invalid'), env))?.status,
  ).toBe(403)
  expect((await gate(post('/login', 'incorrect'), env))?.status).toBe(401)
  expect(
    (
      await gate(post('/login', env.DEMO_PASSWORD), {
        ...env,
        LOGINS: { limit: async () => ({ success: false }) },
      })
    )?.status,
  ).toBe(429)
})

test('login issues a signed host-only session, rejects tampering, rotation and expiry, and logout clears it', async () => {
  const response = await gate(post('/login', env.DEMO_PASSWORD), env)
  expect(response?.status).toBe(303)
  const header = response!.headers.get('Set-Cookie')!
  expect(header).toContain('Path=/; HttpOnly; Secure; SameSite=Lax')
  expect(header).not.toContain(env.DEMO_PASSWORD)
  const cookie = header.split(';')[0]
  expect(await gate(read('/api/live', cookie), env)).toBeNull()
  expect((await gate(read('/api/live', cookie + 'a'), env))?.status).toBe(401)
  expect((await gate(read('/api/live', cookie, 'https://other.invalid'), env))?.status).toBe(401)
  expect(
    (await gate(read('/api/live', cookie), { ...env, DEMO_PASSWORD: crypto.randomUUID() }))?.status,
  ).toBe(401)
  expect((await gate(post('/logout', ''), env))?.headers.get('set-cookie')).toContain('Max-Age=0')
  vi.useFakeTimers()
  try {
    vi.advanceTimersByTime(8 * 86400000)
    expect((await gate(read('/api/live', cookie), env))?.status).toBe(401)
  } finally {
    vi.useRealTimers()
  }
})

test('switching a demo identity requires a valid session and a roster member', async () => {
  const { requestActor } = await import('../src/access.server')
  const session = (await gate(post('/login', env.DEMO_PASSWORD), env))!.headers
    .get('set-cookie')!
    .split(';')[0]
  const switchTo = (staff: string, cookie = session) => {
    const body = new URLSearchParams({ staff })
    return gate(
      new Request(host + '/switch-account', {
        method: 'POST',
        headers: { Cookie: cookie, Origin: host, 'Content-Length': String(body.toString().length) },
        body,
      }),
      env,
    )
  }
  expect((await switchTo('Ana', ''))?.status).toBe(401)
  expect((await switchTo('Unknown'))?.status).toBe(400)
  const response = await switchTo('Ana')
  expect(response?.status).toBe(204)
  const cookie = response!.headers.get('set-cookie')!.split(';')[0]
  const request = read('/api/live', cookie)
  expect(await gate(request, env)).toBeNull()
  expect(requestActor(request)).toBe('Ana')
  expect((await gate(read('/api/live', cookie.replace('.Ana.', '.Vlad.')), env))?.status).toBe(401)
})
