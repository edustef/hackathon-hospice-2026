// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { screenFor, type Screen } from '../src/voice/screen'
import { seed } from '../src/workspace/data'
import { Assistant } from '../src/voice/Assistant'

function renderAssistant() {
  const action = vi.fn(async (_name: string, _args: unknown) => ({ ok: true }))
  const panel = (view: Screen) => (
    <Assistant action={action} notice={vi.fn()} changeKey={() => 'V105'} screen={view} />
  )
  const { rerender } = render(panel({ page: 'today' }))
  return { action, navigate: (view: Screen) => rerender(panel(view)) }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('missing configuration does not request the microphone', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configured: false })),
  )
  renderAssistant()
  fireEvent.click(screen.getByLabelText('Deschide conversația'))
  fireEvent.click(screen.getByRole('button', { name: 'Începe apelul' }))
  expect((await screen.findByRole('alert')).textContent).toContain('OPENAI_API_KEY')
})

test('muting playback keeps dictation active and hanging up only stops the call', async () => {
  const track = { enabled: true, stop: vi.fn() }
  let allow!: () => void
  const permission = new Promise<void>((resolve) => {
    allow = resolve
  })
  const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () =>
        permission.then(() => ({
          getAudioTracks: () => [track],
          getTracks: () => [track],
        })),
      ),
    },
  })
  const audio = { muted: false, play: vi.fn(async () => {}), pause: vi.fn() }
  const channel = {
    readyState: 'open',
    send: vi.fn(),
    onmessage: undefined as undefined | ((event: { data: string }) => void),
  }
  const peer = {
    createDataChannel: () => channel,
    addTrack: vi.fn(),
    createOffer: async () => ({ sdp: 'v=0' }),
    setLocalDescription: vi.fn(),
    setRemoteDescription: vi.fn(),
    close: vi.fn(),
  }
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        return audio
      }
    },
  )
  vi.stubGlobal(
    'RTCPeerConnection',
    class {
      constructor() {
        return peer
      }
    },
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configured: true, sdp: 'answer' })),
  )
  const emit = (message: object) => channel.onmessage!({ data: JSON.stringify(message) })
  try {
    const { action, navigate } = renderAssistant()
    fireEvent.click(screen.getByLabelText('Deschide conversația'))
    fireEvent.click(screen.getByRole('button', { name: 'Începe apelul' }))
    await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled())
    navigate(screenFor({ page: 'drafts', id: 'V106' }, seed()[5]))
    allow()
    await waitFor(() => expect(peer.setRemoteDescription).toHaveBeenCalled())
    const offer = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))
    expect(offer.screen.record.id).toBe('V106')
    navigate(screenFor({ id: 'V105' }, seed()[4]))
    await act(async () => emit({ type: 'session.started' }))
    const opening = JSON.parse(channel.send.mock.calls.at(-1)![0]).content
    expect(opening).toContain('Bună! Am ciorna în față. Te ascult.')
    expect(opening).toContain('V105')
    expect(opening).not.toContain('V106')
    expect(action).not.toHaveBeenCalled()
    expect(channel.send.mock.calls.flat().join('')).not.toContain('În ce zi a avut loc vizita?')
    fireEvent.click(screen.getByLabelText('Oprește vocea asistentului'))
    expect(audio.muted).toBe(true)
    const panel = screen.getByLabelText('Asistent vocal')
    await act(async () => {
      emit({ type: 'session.delegation.created', delegation_id: 'thinking' })
      emit({ type: 'session.usage.updated' })
      emit({
        type: 'response.event',
        delegation_id: 'thinking',
        event: { type: 'response.completed' },
      })
    })
    expect(panel.dataset.activity).toBe('thinking')
    await act(async () =>
      emit({
        type: 'response.event',
        delegation_id: 'thinking',
        event: { type: 'response.output_item.done', item: { type: 'message' } },
      }),
    )
    expect(panel.dataset.activity).toBe('listening')
    const sent = channel.send.mock.calls.length
    navigate(screenFor({ page: 'reports' }))
    expect(channel.send).toHaveBeenCalledTimes(sent)
    await act(async () => {
      emit({ type: 'session.output_transcript.delta', delta: 'Bună', start_ms: 200, end_ms: 550 })
      emit({ type: 'session.output_transcript.delta', delta: ' ziua!', start_ms: 560, end_ms: 850 })
      emit({ type: 'session.input_transcript.delta', delta: 'Salut!', start_ms: 900, end_ms: 1500 })
    })
    expect(channel.send).toHaveBeenCalledTimes(sent + 1)
    expect(channel.send).toHaveBeenLastCalledWith(expect.stringContaining('Screen data (Rapoarte)'))
    expect(screen.getByText('Bună ziua!')).toBeTruthy()
    expect(screen.getByText('Salut!')).toBeTruthy()
    await act(async () =>
      emit({
        type: 'session.output_transcript.delta',
        delta: 'Cum te pot a',
        start_ms: 2000,
        end_ms: 2500,
      }),
    )
    navigate(screenFor({ id: 'V105' }, seed()[4]))
    fireEvent.input(screen.getByLabelText('Mesaj pentru asistent'), {
      target: { value: 'Am fost azi.' },
    })
    fireEvent.click(screen.getByLabelText('Trimite mesajul'))
    expect(channel.send).toHaveBeenLastCalledWith(expect.stringContaining('Am fost azi.'))
    expect(channel.send).toHaveBeenLastCalledWith(expect.stringContaining('V105'))
    await act(async () =>
      emit({
        type: 'session.output_transcript.delta',
        delta: 'juta?',
        start_ms: 2500,
        end_ms: 2800,
      }),
    )
    expect(screen.getByText('Cum te pot ajuta?')).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByLabelText('Minimizează'))
    expect(track.stop).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('Deschide conversația'))
    expect(screen.getByText('Am fost azi.')).toBeTruthy()
    expect(screen.queryByLabelText('Arată apelul')).toBeNull()
    expect(audio.muted).toBe(true)
    expect(track.enabled).toBe(true)
    const respond = async (id: string, args: object) => {
      const envelope = { type: 'response.event', delegation_id: id }
      await act(async () => {
        emit({
          ...envelope,
          event: {
            type: 'response.output_item.done',
            item: {
              type: 'function_call',
              name: 'update_visit',
              call_id: id,
              arguments: JSON.stringify(args),
            },
          },
        })
        emit({ ...envelope, event: { type: 'response.completed' } })
      })
      await waitFor(() =>
        expect(
          channel.send.mock.calls.some(([line]) => JSON.parse(line).item?.call_id === id),
        ).toBe(true),
      )
    }
    await respond('correction', { draftId: 'V105', start: '14:45' })
    expect(action).toHaveBeenCalledExactlyOnceWith('update_visit', {
      draftId: 'V105',
      start: '14:45',
    })
    fireEvent.click(screen.getByLabelText('Oprește microfonul'))
    expect(track.enabled).toBe(false)
    fireEvent.click(screen.getByLabelText('Închide'))
    expect(track.stop).toHaveBeenCalled()
    expect(action).toHaveBeenCalledTimes(1)
  } finally {
    if (original) Object.defineProperty(navigator, 'mediaDevices', original)
    else Reflect.deleteProperty(navigator, 'mediaDevices')
  }
})
