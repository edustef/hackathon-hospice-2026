import { z } from 'zod'
import { commands, workspaceGuidance } from '../workspace/commands'
import { requestActor } from '../access.server'
import { describeScreen, screenSchema } from './screen'
import { guidance, screenGuidance, timeRule } from './guidance'
import { today } from '../visit'
import { configured, sameOrigin } from './session.server'
import { workspaceTools } from './workspaceTools'

const commandName = z.enum(Object.keys(commands) as (keyof typeof commands)[])
const input = z.strictObject({
  screen: screenSchema.optional(),
  messages: z
    .array(
      z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) }),
    )
    .min(1)
    .max(10),
  steps: z
    .array(
      z.strictObject({
        name: commandName,
        call_id: z.string().max(200),
        arguments: z.string().max(2048),
        output: z.string().max(50000),
      }),
    )
    .max(6),
})
export async function workspaceChat(request: Request) {
  const fail = (status: number, error: string) => Response.json({ error }, { status })
  if (!sameOrigin(request)) return fail(403, 'Cerere nepermisă.')
  if (!configured()) return fail(503, 'Lipsește OPENAI_API_KEY în .env.local.')
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== 'user')
    return fail(400, 'Mesaj invalid.')
  const { messages, steps, screen } = parsed.data
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.OPENAI_API_KEY!.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-6-luna',
        store: false,
        instructions: `Today in Romania is ${today()}. ${guidance} ${timeRule} ${workspaceGuidance(requestActor(request))}
${screenGuidance}
${screen ? describeScreen(screen) : 'Read the current workspace before acting.'}
Respond concisely in the user's language using plain text without Markdown.`,
        input: [
          ...messages,
          ...steps.flatMap(({ name, arguments: args, call_id, output }) => [
            { type: 'function_call', name, arguments: args, call_id },
            { type: 'function_call_output', call_id, output },
          ]),
        ],
        tools: workspaceTools.map(({ name, description, inputSchema }) => ({
          type: 'function',
          name,
          description,
          parameters: inputSchema,
          strict: false,
        })),
        parallel_tool_calls: false,
        tool_choice: steps.length === 6 ? 'none' : 'auto',
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
    })
    if (!response.ok) return fail(502, 'Mesajul nu a ajuns la asistent. Verifică accesul la model.')
    const data = await response.json()
    const call = data.output.find((item: { type: string }) => item.type === 'function_call')
    const options = { headers: { 'Cache-Control': 'no-store' } }
    if (call) {
      const { name, arguments: args, call_id } = call
      const command = commands[commandName.parse(name)]
      command.schema.parse(JSON.parse(args))
      return Response.json({ call: { name, arguments: args, call_id } }, options)
    }
    const message = data.output.find((item: { type: string }) => item.type === 'message')
    return Response.json({ reply: z.string().min(1).parse(message.content[0].text) }, options)
  } catch {
    return fail(502, 'Nu am putut procesa mesajul. Verifică fișa înainte de a încerca din nou.')
  }
}
