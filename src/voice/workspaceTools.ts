import { z } from 'zod'
import { commands } from '../workspace/commands'
export const workspaceTools = Object.entries(commands).map(([name, { description, schema }]) => ({
  name,
  description,
  inputSchema: z.toJSONSchema(schema, { target: 'draft-7' }),
}))
