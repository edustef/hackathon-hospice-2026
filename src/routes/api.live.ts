import { createFileRoute } from '@tanstack/react-router'
import { configured, exchange } from '../voice/session.server'

export const Route = createFileRoute('/api/live')({
  server: {
    handlers: {
      GET: () =>
        Response.json({ configured: configured() }, { headers: { 'Cache-Control': 'no-store' } }),
      POST: ({ request }) => exchange(request),
    },
  },
})
