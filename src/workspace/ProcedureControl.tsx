import { createChange, definePrimitive } from '@ui-sdk/core'
import { createParts } from '@ui-sdk/react/primitive'
import { procedureCodes } from '../visit'

// Expose the visible procedure rows as one list so a single dictation can replace
// several codes without running out of tool calls or clicking through blank rows.
type Options = { value: string[]; onValueChange: (value: string[]) => void }
const control = definePrimitive({
  name: 'procedure-list',
  options: { value: 'list', onValueChange: 'callback' },
  controlled: ['value'],
  state: ({ value }: Options) => ({ value }),
  sync: ({ value }) => ({ value }),
  api: (context) => {
    const change = createChange(context)
    return {
      setValue: (value: unknown) => {
        const parsed = procedureCodes.safeParse(value)
        if (parsed.success) change('value', parsed.data, { reason: 'selection' })
      },
    }
  },
  slots: (slot) => ({ root: slot({}) }),
})
export const { Root: ProcedureControl } = createParts(control, { root: 'div' })
