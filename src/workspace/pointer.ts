// The pointer is feedback only. UI SDK resolves and operates controls by ref.
// Never simulate a DOM click or let model output become a selector.
export async function pointAt(label: string) {
  const pointer = document.querySelector<HTMLElement>('.workspace .agent-pointer')
  if (!pointer?.animate || document.hidden) return
  const root = pointer.closest('.workspace')!
  const candidates = root.querySelectorAll<HTMLElement>(
    '[aria-label="Coduri proceduri"], [aria-label="Notițe"], [data-slot="button"], [data-slot="input"], [data-slot="select-trigger"], [data-slot="field-label"]',
  )
  const part = Array.from(candidates).find(
    (el) =>
      !el.closest('[data-agent-hidden]') &&
      (el.getAttribute('aria-label') ?? el.textContent?.trim()) === label,
  )
  const target = part?.closest<HTMLElement>('.cell')?.querySelector<HTMLElement>('.box') ?? part
  if (!target || !target.getClientRects().length) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const before = target.getBoundingClientRect()
  if (before.top < 0 || before.bottom > innerHeight || before.left < 0 || before.right > innerWidth)
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
  const rect = target.getBoundingClientRect()
  const x = Math.min(innerWidth - 24, rect.left + rect.width * (rect.width > 350 ? 0.66 : 0.58))
  const y = Math.min(innerHeight - 28, rect.top + rect.height * 0.58)
  const destination = `translate3d(${x}px,${y}px,0)`
  const current = getComputedStyle(pointer)
  const origin =
    Number(current.opacity) > 0.1
      ? current.transform
      : `translate3d(${x + (x > innerWidth / 2 ? -64 : 64)}px,${y + (y > innerHeight / 2 ? -42 : 42)}px,0)`
  pointer.getAnimations({ subtree: true }).forEach((a) => a.cancel())
  const travel = reduced ? 0 : 230
  const pause = reduced ? 0 : 120
  if (!reduced) {
    pointer.style.transform = destination
    pointer.animate(
      [
        { transform: origin, opacity: 0.6, easing: 'ease-out' },
        { transform: destination, opacity: 1, offset: 0.2 },
        { transform: destination, opacity: 1, offset: 0.76 },
        { transform: destination, opacity: 0 },
      ],
      { duration: 1150, easing: 'linear' },
    )
    pointer.querySelector('span')?.animate(
      [
        { transform: 'scale(0.25)', opacity: 0.9 },
        { transform: 'scale(1.3)', opacity: 0 },
      ],
      { delay: travel, duration: 410, easing: 'ease-out' },
    )
  }
  target.animate(
    [
      { outline: '2px solid transparent', outlineOffset: '2px' },
      { outline: '2px solid #10866d', outlineOffset: '2px', offset: 0.2 },
      { outline: '2px solid transparent', outlineOffset: '2px' },
    ],
    { delay: travel / 2, duration: 650 },
  )
  if (travel) await new Promise((resolve) => setTimeout(resolve, travel + pause))
}
