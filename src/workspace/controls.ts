import { pointAt } from './pointer'
import { createAgent } from '@ui-sdk/react/agent'
import { z } from 'zod'
import { fold } from './data'
import { editLabels } from '../voice/tools'

// Only registered, currently available components. Draft updates have a separate
// validated bridge that checks the active id, including after an async update.
export function createControls() {
  const agent = createAgent({
    allow: (step) =>
      !step.confirm &&
      ((step.component === 'button' && step.action === 'press') ||
        (['input', 'select'].includes(step.component) && step.action === 'setValue')),
  })

  async function snapshot(editing: boolean, target?: string) {
    const initial = agent.snapshot()
    const components = new Map(initial.map((item) => [item.ref, item]))
    // The SDK snapshot stops at 100 components. A visit row has two buttons.
    if (
      components.has('more') &&
      !initial.some((item) => target && (item.ref === target || item.label === target))
    ) {
      for (const text of ['Selectează', 'Vizită', 'Ciornă']) {
        const found = await agent.query({ text, kind: 'button' })
        if (!('error' in found)) for (const item of found) components.set(item.ref, item)
      }
    }
    return [...components.values()].flatMap(
      ({ ref, component, label, actions, items, disabled, offPage, confirm }) => {
        if (!label || disabled || offPage || confirm) return []
        const action =
          component === 'button'
            ? 'press'
            : editing && editLabels.includes(label)
              ? 'update_visit'
              : !editing && ['input', 'select'].includes(component)
                ? 'setValue'
                : undefined
        if (!action || !actions.includes(action === 'update_visit' ? 'setValue' : action)) return []
        return [
          {
            ref,
            label,
            action,
            options: label === 'Pacient' ? undefined : items?.map((item) => item.label),
          },
        ]
      },
    )
  }
  async function use(ref: string, value: string | null | undefined, editing: boolean) {
    const controls = await snapshot(editing, ref)
    const matches = controls.filter((c) => c.ref === ref || fold(c.label) === fold(ref))
    const target = matches[0]
    if (matches.length !== 1 || target.action === 'update_visit') return false
    if ((target.action === 'press') !== (value == null)) return false
    if (['De la', 'Până la'].includes(target.label) && !z.iso.date().safeParse(value).success)
      return false
    await pointAt(target.label)
    if (
      !(await snapshot(editing, target.ref)).some(
        (c) => c.ref === target.ref && c.label === target.label && c.action === target.action,
      )
    )
      return false
    const result = await agent.act({
      steps: [
        {
          ref: target.ref,
          action: target.action,
          args: value == null ? [] : [value],
        },
      ],
    })
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    return result.ok
  }
  return { snapshot, use, pointAt }
}
