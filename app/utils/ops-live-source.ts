export type OpsLiveEvent = { type: 'signout' } | { type: 'reset' } | { type: 'invalidate', data: string }

export function openOpsLiveSource(session: string | undefined, receive: (event: OpsLiveEvent) => void, disconnected?: () => void) {
  const url = session ? `/api/v1/events?session=${encodeURIComponent(session)}` : '/api/v1/events'
  let source: EventSource | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = 2_000

  function connect() {
    const stream = new EventSource(url)
    source = stream
    stream.addEventListener('open', () => { retryDelay = 2_000 })
    stream.addEventListener('error', () => {
      disconnected?.()
      // EventSource retries interrupted streams itself, but a rejected HTTP handshake is terminal.
      if (stream.readyState !== EventSource.CLOSED) return
      retryTimer = setTimeout(connect, retryDelay)
      retryDelay = Math.min(30_000, retryDelay * 2)
    })
    stream.addEventListener('signout', () => {
      stream.close()
      receive({ type: 'signout' })
    })
    stream.addEventListener('reset', () => receive({ type: 'reset' }))
    stream.addEventListener('invalidate', (event: MessageEvent<string>) => receive({ type: 'invalidate', data: event.data }))
  }

  connect()
  return () => {
    clearTimeout(retryTimer)
    source?.close()
  }
}
