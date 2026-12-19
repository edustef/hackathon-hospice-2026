import { createFileRoute } from '@tanstack/react-router'
import { workspaceChat } from '../voice/workspace.server'

export const Route = createFileRoute('/api/workspace')({
  server: { handlers: { POST: ({ request }) => workspaceChat(request) } },
})
