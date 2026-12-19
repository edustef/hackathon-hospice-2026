import { Textarea } from '@ui-sdk/react/textarea'
import { useState } from 'react'
import { ArrowDownLeft, ChevronRight } from 'lucide-react'
import type { Procedure } from './procedures'
import './visit-notes.css'

export function VisitNotes({
  procedures,
  notes,
  change,
}: {
  procedures: Procedure[]
  notes: string
  change: (notes: string) => void
}) {
  const [skipped, skip] = useState<string[]>([])
  const prompts = procedures
    .flatMap((p) => [p.question, p.followup].map((question) => ({ question, code: p.code })))
    .filter((p) => !skipped.includes(p.question) && !notes.includes(p.question))
  const prompt = prompts[0]
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const question = prompt?.question
  const answer = answers[question] ?? ''
  const setAnswer = (value: string) => setAnswers({ ...answers, [question]: value })
  const next = [notes.trimEnd(), prompt?.code + ' · ' + question + ' ' + answer.trim()]
    .filter(Boolean)
    .join('\n')
  const tooLong = next.length > 1200
  function append() {
    if (!answer.trim() || tooLong) return
    change(next)
    setAnswer('')
  }

  return (
    <div className="visit-notes">
      <label htmlFor="visit-notes">
        Notițe <span>Opțional</span>
      </label>
      <Textarea
        id="visit-notes"
        aria-label="Notițe"
        rows={2}
        maxLength={1200}
        value={notes}
        placeholder="Detalii fictive despre vizită"
        onValueChange={change}
      />
      {question && (
        <div className="note-guide" data-agent-hidden="">
          {procedures.length > 1 && <strong>{prompt.code}</strong>}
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
                onClick={() => skip([...skipped, question])}
              >
                {prompts.length > 1 ? 'Mai departe' : 'Închide'}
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
