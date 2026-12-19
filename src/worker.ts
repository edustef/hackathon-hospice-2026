import start from '@tanstack/react-start/server-entry'
import { gate, type Access } from './access.server'

type Env = Access & { ASSETS: { fetch: (request: Request) => Promise<Response> } }
export default {
  async fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/emblem.svg') return env.ASSETS.fetch(request)
    const denied = await gate(request, env)
    if (denied) return denied
    if (pathname.startsWith('/assets/') || pathname === '/hills.svg')
      return env.ASSETS.fetch(request)
    const response = await start.fetch(request)
    const output = new Response(response.body, response)
    output.headers.set('Cache-Control', 'private, no-store')
    output.headers.set('X-Frame-Options', 'DENY')
    return output
  },
}
