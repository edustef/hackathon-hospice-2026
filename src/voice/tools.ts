import { pointAt } from '../workspace/pointer'
import { createAgent } from '@ui-sdk/react/agent'
import {
  reportChanges,
  notesLabel,
  procedureLabel,
  reportFields,
  reportLabels,
  minutes,
  nextStep,
  type Visit,
} from '../visit'

export type Action = (name: string, args: unknown) => Promise<object>

export const editLabels = [...Object.values(reportLabels), procedureLabel, notesLabel]

export function createVisitActions(
  read: () => Visit,
  report: (message: string) => void,
  isActive = () => true,
): Action {
  const agent = createAgent({
    allow: async (step) => {
      if (
        !isActive() ||
        step.confirm ||
        step.action !== 'setValue' ||
        !step.label ||
        !editLabels.includes(step.label)
      )
        return false
      await pointAt(step.label)
      return isActive()
    },
  })
  const rejected = (error: string) => {
    report(error)
    return { ok: false, error }
  }
  const snapshot = () => {
    const visit = read()
    return { ...visit, minutes: minutes(visit), nextStep: nextStep(visit) }
  }
  return async (name, args) => {
    if (name === 'read_visit') {
      report('A citit ciorna')
      return { ok: true, visit: snapshot() }
    }
    const patch = reportChanges.safeParse(args)
    if (name !== 'update_visit' || !patch.success) return rejected('Acțiune sau valoare nepermisă')
    const values: Partial<Visit> = patch.data
    const keys = reportFields.filter((key) => values[key] != null)

    const steps: { ref: string; action: string; args: unknown[] }[] = keys.map((key) => ({
      ref: reportLabels[key],
      action: 'setValue',
      args: [key === 'staff' ? values.staff!.split(', ') : values[key]],
    }))
    const { procedures, notes } = patch.data
    if (procedures != null)
      steps.push({ ref: procedureLabel, action: 'setValue', args: [procedures] })
    if (notes != null) steps.push({ ref: notesLabel, action: 'setValue', args: [notes] })
    if (!steps.length) return rejected('Nu am primit câmpuri de modificat')
    const result = await agent.act({ steps })
    const visit = snapshot()
    if (!result.ok || keys.some((key) => visit[key] !== values[key]))
      return rejected('Verifică modificările din fișă. Unele valori nu au fost aplicate.')
    return { ok: true, visit, invalidInterval: visit.minutes !== null && visit.minutes <= 0 }
  }
}
