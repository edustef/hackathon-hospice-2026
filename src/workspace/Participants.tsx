import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@ui-sdk/react/combobox'
import { Check, ChevronDown, X } from 'lucide-react'
import { roster } from './roster'
import { uniqueNames } from './data'

export function Participants({
  value,
  onValueChange,
}: {
  value: string | null
  onValueChange: (value: string, details: { source?: string }) => void
}) {
  const selected = uniqueNames(
    (value ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  const options = uniqueNames([...roster.map((p) => p.name), ...selected])
  const items = options.map((name) => {
    const person = roster.find((p) => p.name === name)
    return {
      value: name,
      label: name,
      keywords: person ? [person.surname, person.role, name + ' ' + person.surname] : [],
    }
  })
  return (
    <Combobox
      multiple
      items={items}
      value={selected}
      onValueChange={(names, details) => onValueChange(names.join(', '), details)}
    >
      <ComboboxChips>
        <ComboboxValue>
          {() =>
            selected.map((name) => (
              <ComboboxChip key={name} value={name}>
                {name}
                <ComboboxChipRemove aria-label={`Elimină ${name}`}>
                  <X />
                </ComboboxChipRemove>
              </ComboboxChip>
            ))
          }
        </ComboboxValue>
        <ComboboxInput placeholder={selected.length ? 'Adaugă coleg…' : 'Caută în echipă…'} />
      </ComboboxChips>
      <ComboboxTrigger aria-label="Arată echipa">
        <ChevronDown />
      </ComboboxTrigger>
      <ComboboxContent className="participants-menu">
        <ComboboxEmpty>Niciun coleg găsit.</ComboboxEmpty>
        <ComboboxList>
          {options.map((name) => {
            const person = roster.find((p) => p.name === name)
            return (
              <ComboboxItem key={name} value={name} label={name}>
                <span className="person-initials">
                  {name[0]}
                  {person?.surname[0]}
                </span>
                <span className="person-name">
                  {name} {person?.surname}
                  <span>{person?.role ?? 'Din ciornă'}</span>
                </span>
                <ComboboxItemIndicator>
                  <Check />
                </ComboboxItemIndicator>
              </ComboboxItem>
            )
          })}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
