import { useState } from 'react'
import { ArrowDownLeft, ChevronRight } from 'lucide-react'
import type { Procedure } from './procedures'
import './visit-notes.css'

export function VisitNotes({
  procedure,
  notes,
  change,
}: {
  procedure?: Procedure
  notes: string
  change: (notes: string) => void
}) {
  const [step, setStep] = useState(0)
  const [answer, setAnswer] = useState('')
  const question = step === 0 ? procedure?.question : procedure?.followup
  const next = [notes.trimEnd(), question + ' ' + answer.trim()].filter(Boolean).join('\n')
  const tooLong = next.length > 1200
  function append() {
    if (!answer.trim() || tooLong) return
    change(next)
    setAnswer('')
    setStep(step + 1)
  }

  return (
    <div className="visit-notes" data-agent-hidden="">
      <label htmlFor="visit-notes">
        Notițe <span>Opțional</span>
      </label>
      <textarea
        id="visit-notes"
        aria-label="Notițe"
        rows={2}
        maxLength={1200}
        value={notes}
        placeholder="Detalii organizatorice, fără date medicale"
        onChange={(event) => change(event.target.value)}
      />
      {question && step < 2 && (
        <div className="note-guide">
          <label htmlFor="note-answer" aria-live="polite">
            {question}
          </label>
          <div>
            <input
              id="note-answer"
              aria-label="Răspuns pentru notițe"
              value={answer}
              placeholder="Răspuns scurt"
              maxLength={1200}
              onChange={(event) => setAnswer(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  append()
                }
              }}
            />
            {answer.trim() ? (
              <button
                type="button"
                aria-label="Adaugă la notițe"
                disabled={tooLong}
                onClick={append}
              >
                <ArrowDownLeft />
                Adaugă
              </button>
            ) : (
              <button
                type="button"
                aria-label="Sari peste întrebare"
                onClick={() => setStep(step + 1)}
              >
                {step === 0 ? 'Mai departe' : 'Închide'}
                <ChevronRight />
              </button>
            )}
          </div>
          {tooLong && <p role="alert">Scurtează răspunsul. Notițele acceptă 1.200 de caractere.</p>}
        </div>
      )}
    </div>
  )
}
