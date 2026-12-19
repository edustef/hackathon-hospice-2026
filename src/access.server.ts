import { roster } from './workspace/roster'
import { defaultActor } from './workspace/data'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

type LoginLimit = { limit: (options: { key: string }) => Promise<{ success: boolean }> }
export type Access = { DEMO_PASSWORD: string; LOGINS: LoginLimit }
const name = '__Host-hospice'
const lifetime = 7 * 86400
const digest = (text: string) => createHash('sha256').update(text).digest()
const sign = (key: string, origin: string, expires: string) =>
  createHmac('sha256', key)
    .update(origin + '|' + expires)
    .digest('hex')

function sessionCookie(value: string) {
  return (
    name +
    '=' +
    value +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
    (value ? lifetime : 0)
  )
}
function redirect(value: string) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/',
      'Cache-Control': 'no-store',
      'Set-Cookie': sessionCookie(value),
    },
  })
}

function login(error = '', status = 200) {
  return new Response(
    `<!doctype html>
<html lang="ro"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Acces · Hospice Emanuel</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f7f9f8;color:#182f2c;font:16px/1.5 system-ui,sans-serif;min-height:100svh;display:grid;place-items:center;padding:20px}
main{min-width:0;width:min(100%,390px);margin-bottom:6vh}
header{display:flex;align-items:center;gap:10px;font-size:21px;color:#11493d;letter-spacing:-.7px;margin:0 0 28px}
img{width:36px}
form{padding:clamp(20px,6vw,32px);border:1px solid #dfe7e4;background:white;border-radius:20px;box-shadow:0 5px 15px #153b3206}
h1{font-size:23px;margin:0 0 21px;letter-spacing:-.6px}
label{font-weight:550;font-size:14px}
input,button{width:100%;font:inherit;font-size:16px;border:1px solid #aebfba;border-radius:10px;padding:11px 14px;display:block;margin-top:6px}
button{color:white;background:#096653;border-color:transparent;font-weight:600;cursor:pointer;margin-top:20px}
button:hover{background:#084f41}
:focus-visible{outline:3px solid #26806d;outline-offset:3px}
p{font-size:14px;color:#9a2732;margin-bottom:0}
small{display:block;color:#556965;text-align:center;margin-top:18px}
</style></head>
<body><main><header><img src="/emblem.svg" alt=""><span><b>Hospice</b> Emanuel</span></header>
<form method="post" action="/login">
<h1>Acces la aplicație</h1>
<label>Parolă<input name="password" type="password" autocomplete="current-password" maxlength="128" required autofocus></label>
${error ? '<p role="alert">' + error + '</p>' : ''}
<button>Intră în aplicație</button></form>
<small>Folosește doar date fictive.</small></main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; img-src 'self'",
      },
    },
  )
}

function sessionParts(request: Request) {
  const cookie = request.headers
    .get('Cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
  return cookie?.slice(name.length + 1).match(/^(\d{10})(\.[A-Za-z]+)?\.([0-9a-f]{64})$/)
}

// The Worker verifies the signed session before invoking any route or server function.
export function requestActor(request: Request) {
  return sessionParts(request)?.[2]?.slice(1) ?? defaultActor
}

export async function gate(request: Request, env: Access): Promise<Response | null> {
  const { pathname, origin } = new URL(request.url)
  const password = env.DEMO_PASSWORD
  if (!password || password.length < 16) return new Response('Acces indisponibil.', { status: 503 })
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (request.method !== 'POST' || request.headers.get('Origin') !== origin)
      return new Response(null, { status: 403 })
    if (pathname === '/logout') return redirect('')
    if (pathname === '/login') {
      const key = request.headers.get('CF-Connecting-IP') || 'local'
      if (!(await env.LOGINS.limit({ key })).success)
        return login('Prea multe încercări. Încearcă din nou peste un minut.', 429)
      if (
        !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') ||
        Number(request.headers.get('content-length') ?? Infinity) > 1024
      )
        return login('Formular invalid.', 400)
      const input = new URLSearchParams(await request.text()).get('password') ?? ''
      if (!timingSafeEqual(digest(input), digest(password)))
        return login('Parola este incorectă.', 401)
      const expires = String(Math.floor(Date.now() / 1000) + lifetime)
      return redirect(expires + '.' + sign(password, origin, expires))
    }
  }
  const match = sessionParts(request)
  if (
    match &&
    Number(match[1]) * 1000 > Date.now() &&
    timingSafeEqual(digest(match[3]), digest(sign(password, origin, match[1] + (match[2] ?? ''))))
  ) {
    if (pathname !== '/switch-account' || request.method !== 'POST') return null
    if (
      !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') ||
      Number(request.headers.get('content-length') ?? Infinity) > 256
    )
      return new Response(null, { status: 400 })
    const actor = new URLSearchParams(await request.text()).get('staff')
    if (!roster.some((person) => person.name === actor)) return new Response(null, { status: 400 })
    const payload = match[1] + '.' + actor
    return new Response(null, {
      status: 204,
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': sessionCookie(payload + '.' + sign(password, origin, payload)),
      },
    })
  }
  if (
    request.method === 'GET' &&
    !pathname.startsWith('/api/') &&
    !pathname.startsWith('/_serverFn/') &&
    !pathname.startsWith('/assets/')
  )
    return login()
  return Response.json(
    { error: 'Autentifică-te din nou.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } },
  )
}
