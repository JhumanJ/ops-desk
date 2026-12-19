import pg from 'pg'
import { invalidation, type LiveInvalidation } from '../../shared/live-events'

const channel = 'ops_live'
type Message =
  | { type: 'reset' | 'shutdown' }
  | { type: 'reauthorize', owner: string }
  | { type: 'invalidate', change: LiveInvalidation }
type Subscriber = (message: Message) => void

// One dedicated connection per Nitro process keeps LISTEN outside of the request pool.
const subscribers = new Set<Subscriber>()
let client: pg.Client | undefined
let retry: ReturnType<typeof setTimeout> | undefined
let retryDelay = 500
let listening = false

function publish(message: Message) {
  for (const subscriber of subscribers) subscriber(message)
}

async function startListener() {
  const connection = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5_000,
    application_name: 'ops-desk-live',
    keepAlive: true,
    keepAliveInitialDelayMillis: 15_000,
  })
  client = connection

  function reconnect() {
    if (client !== connection) return
    client = undefined
    listening = false
    void connection.end().catch(() => {})
    if (!subscribers.size) return
    retry = setTimeout(() => {
      retry = undefined
      if (subscribers.size) void startListener()
    }, retryDelay)
    retry.unref()
    retryDelay = Math.min(retryDelay * 2, 15_000)
  }

  connection.once('end', reconnect)
  connection.on('error', reconnect)
  connection.on('notification', ({ channel: name, payload }) => {
    if (client !== connection || name !== channel || !payload) return
    if (payload.startsWith('reauthorize:')) {
      publish({ type: 'reauthorize', owner: payload.slice('reauthorize:'.length) })
      return
    }
    try {
      const message: unknown = JSON.parse(payload)
      const result = invalidation.safeParse(message)
      if (result.success) {
        publish({ type: 'invalidate', change: result.data })
        return
      }
    } catch {
      // Ignore messages that do not match the broadcast protocol.
    }
  })

  try {
    await connection.connect()
    await connection.query(`LISTEN ${channel}`)
    if (client !== connection) return
    listening = true
    retryDelay = 500
    publish({ type: 'reset' })
  } catch {
    reconnect()
  }
}

export function subscribeToLiveEvents(subscriber: Subscriber) {
  subscribers.add(subscriber)
  if (listening) subscriber({ type: 'reset' })
  else if (!client && !retry) void startListener()
  return () => { subscribers.delete(subscriber) }
}

export async function stopLiveEvents() {
  publish({ type: 'shutdown' })
  clearTimeout(retry)
  retry = undefined
  const connection = client
  client = undefined
  listening = false
  if (connection) await connection.end().catch(() => {})
}
