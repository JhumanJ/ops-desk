import { createError, defineEventHandler, getMethod, getQuery, setResponseHeaders } from 'h3'
import { requireActor } from '../../utils/auth'
import { subscribeToLiveEvents } from '../../utils/live-events'

const maxStreams = 100
const maxPending = 100
const heartbeatMs = 15_000
const batchMs = 120
let streamCount = 0

export default defineEventHandler(async event => {
  if (getMethod(event) !== 'GET') throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
  const actor = await requireActor(event)
  const expiresAt = actor.expires_at.getTime()
  const expectedSession = getQuery(event).session
  if (expectedSession !== undefined && expectedSession !== actor.session_id) {
    throw createError({ statusCode: 401, statusMessage: 'Session changed' })
  }
  if (streamCount >= maxStreams) {
    throw createError({ statusCode: 503, statusMessage: 'Too many active streams' })
  }

  const response = event.node.res
  if (response.destroyed) return

  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'private, no-store, no-transform',
    'X-Accel-Buffering': 'no',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })

  streamCount++
  let closed = false
  let flushing = false
  let reset = false
  let reauthorize = false
  let pending = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined

  function endAccess() {
    response.end(actor.session_id ? 'event: signout\ndata: {}\n\n' : '')
  }

  async function flush() {
    timer = undefined
    flushing = true
    try {
      do {
        reauthorize = false
        await requireActor(event)
      } while (!closed && reauthorize)
      if (closed) return

      let output = ''
      if (reset) {
        output = 'event: reset\ndata: {}\n\n'
      } else {
        for (const json of pending) {
          output += `event: invalidate\ndata: ${json}\n\n`
        }
      }
      pending.clear()
      reset = false

      // Let slow consumers reconnect and perform a reset instead of buffering indefinitely.
      if (output && !response.write(output)) response.end()
    } catch (error) {
      if (closed) return
      if ((error as { statusCode?: number }).statusCode === 401) endAccess()
      else response.end()
    } finally {
      flushing = false
    }
  }

  function schedule() {
    if (!closed && !flushing && !timer) timer = setTimeout(() => { void flush() }, batchMs)
  }

  const unsubscribe = subscribeToLiveEvents(message => {
    if (message.type === 'shutdown') {
      response.end()
      return
    }
    if (message.type === 'reset') {
      pending.clear()
      reset = true
    } else if (message.type === 'reauthorize') {
      if (message.owner !== actor.id) return
      reauthorize = true
      // Only this member's console should refresh personal token metadata.
      if (actor.session_id) reset = true
    } else if (!reset && message.type === 'invalidate') {
      const change = message.change
      pending.add(JSON.stringify(change))
      if (pending.size > maxPending) {
        pending.clear()
        reset = true
      }
    }
    schedule()
  })

  const interval = setInterval(() => {
    // Keep idle proxies connected without querying PostgreSQL until an actual event arrives.
    if (Date.now() >= expiresAt) return endAccess()
    if (!response.write(': heartbeat\n\n')) response.end()
  }, heartbeatMs)
  interval.unref()

  response.once('close', () => {
    closed = true
    streamCount--
    unsubscribe()
    clearInterval(interval)
    clearTimeout(timer)
  })

  response.write(': connected\nretry: 2000\n\n')
})
